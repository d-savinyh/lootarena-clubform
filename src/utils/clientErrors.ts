// Ошибки у клиента → реестр инцидентов Loot Arena (Дежурство).
//
// Тот же приёмник и формат, что у гостевого приложения (lootarena-app, utils/errorReporter.ts):
// POST https://n8n.lootarena.ru/webhook/app/guest-track → guest_client_errors_ingest (ЕРП, БД).
// Площадка — поле `client` (widget / clubform / desk / site): по нему сервер раскладывает ошибки по продуктам,
// сторож раз в 15 мин поднимает тревогу по новой или растущей группе и пишет её отдельным инцидентом в реестр.
// Контракт — erp-lootarena/specs/ops/client-errors-contract.md. Решение владельца 19.12.2026.
//
// Правила, которые этот файл держит:
// - ничего из адреса страницы не уходит: в адресе ТВ лежит токен экрана (?screen=), у форм — метки и телефоны;
//   из текста ошибки и стека вырезаются query-строки; сервер дополнительно чистит текст;
// - не больше MAX_PER_PAGE событий за жизнь страницы и одна отправка одной ошибки в минуту — ТВ работает сутками,
//   а падающая анимация иначе забьёт приёмник;
// - отправка только fetch с keepalive (sendBeacon с application/json на чужой домен молча теряется — проверено
//   в гостевом приложении 11.08.2026);
// - сбой отправки глотается: телеметрия не должна ломать экран.

const ENDPOINT = 'https://n8n.lootarena.ru/webhook/app/guest-track';
const MAX_PER_PAGE = 30;
const REPEAT_MS = 60_000;
const FLUSH_MS = 5_000;
const BATCH = 20;

export type ClientLabel = 'widget' | 'clubform' | 'desk' | 'site';
type Kind = 'js_error' | 'boundary_error' | 'boot_js_failed';

type ClientEvent = {
    event_type: Kind;
    occurred_at: string;
    session_id: string;
    payload: {
        message: string;
        screen?: string;
        source?: string;
        app_version?: string;
        context: Record<string, string | number | boolean>;
    };
};

let client: ClientLabel = 'widget';
let version = 'dev';
let screenOf: () => string | undefined = () => undefined;
let installed = false;
let sent = 0;
let queue: ClientEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
const lastSent = new Map<string, number>();
const startedAt = Date.now();

const uuid = (): string => {
    try {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    } catch { /* ниже — запасной путь */ }
    const b = new Uint8Array(16);
    try { crypto.getRandomValues(b); } catch { for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256); }
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

const sessionId = uuid();

// Query-строки и фрагменты адресов — вон: токен экрана, метки, телефоны.
const scrub = (s: unknown, max: number): string =>
    String(s ?? '')
        .replace(/([?#][^\s)'"<>]*)/g, '')
        .slice(0, max);

const NOISE = /ResizeObserver loop|^Script error\.?$|Non-Error promise rejection captured with value: undefined/i;

const flush = (): void => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!queue.length) return;
    const events = queue.splice(0, BATCH);
    try {
        void fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ client, events }),
            keepalive: true,
            mode: 'cors',
            credentials: 'omit',
        }).catch(() => { /* телеметрия не ломает экран */ });
    } catch { /* старый браузер ТВ без fetch/keepalive */ }
    if (queue.length) timer = setTimeout(flush, FLUSH_MS);
};

const push = (kind: Kind, message: string, extra: Record<string, unknown> = {}, source?: string): void => {
    const msg = scrub(message, 500).trim();
    if (!msg || NOISE.test(msg)) return;
    if (sent >= MAX_PER_PAGE) return;
    const key = `${kind}|${msg}`;
    const now = Date.now();
    if ((lastSent.get(key) ?? 0) > now - REPEAT_MS) return;
    lastSent.set(key, now);
    sent += 1;

    const context: Record<string, string | number | boolean> = {
        platform: client,
        page_uptime_sec: Math.round((now - startedAt) / 1000),
        visible: typeof document !== 'undefined' ? document.visibilityState === 'visible' : true,
    };
    try { context.screen = `${window.screen.width}x${window.screen.height}`; } catch { /* нет screen */ }
    try {
        const c = (navigator as unknown as { connection?: { effectiveType?: string } }).connection;
        if (c?.effectiveType) context.net = c.effectiveType;
    } catch { /* нет connection */ }
    for (const [k, v] of Object.entries(extra)) {
        if (v === undefined || v === null || v === '') continue;
        context[k] = typeof v === 'number' || typeof v === 'boolean' ? v : scrub(v, 480);
    }

    queue.push({
        event_type: kind,
        occurred_at: new Date(now).toISOString(),
        session_id: sessionId,
        payload: {
            message: msg,
            screen: (() => { try { return scrub(screenOf() ?? '', 60) || undefined; } catch { return undefined; } })(),
            source,
            app_version: version,
            context,
        },
    });
    if (queue.length >= BATCH) flush();
    else if (!timer) timer = setTimeout(flush, FLUSH_MS);
};

const ownAsset = (url: string): boolean => {
    try { return new URL(url, location.href).origin === location.origin; } catch { return false; }
};

/** Подключить один раз при старте приложения. */
export function installClientErrors(opts: { client: ClientLabel; version?: string; screen?: () => string | undefined }): void {
    if (installed || typeof window === 'undefined') return;
    installed = true;
    client = opts.client;
    version = (opts.version || 'dev').slice(0, 32);
    if (opts.screen) screenOf = opts.screen;

    window.addEventListener('error', (e: ErrorEvent | Event) => {
        const t = (e as Event).target as (HTMLElement & { src?: string; href?: string }) | null;
        if (t && t !== (window as unknown as HTMLElement) && (t.tagName === 'SCRIPT' || t.tagName === 'LINK')) {
            const url = t.src || t.href || '';
            if (ownAsset(url)) push('boot_js_failed', `Не загрузился файл: ${scrub(url, 200)}`, { file: url, tag: t.tagName.toLowerCase() }, 'resource');
            return;
        }
        const ee = e as ErrorEvent;
        push('js_error', ee.message || String(ee.error ?? 'Ошибка'), {
            file: ee.filename, line: ee.lineno, stack: ee.error?.stack,
        }, 'window');
    }, true);

    window.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => {
        const r = e.reason as { message?: string; stack?: string } | string | undefined;
        const message = typeof r === 'string' ? r : r?.message || (() => { try { return JSON.stringify(r); } catch { return String(r); } })();
        push('js_error', `Promise rejected: ${message}`, { stack: typeof r === 'object' ? r?.stack : undefined }, 'promise');
    });

    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}

/** Экран упал целиком (React: createRoot onUncaughtError / ErrorBoundary). */
export function reportBoundaryError(error: unknown, componentStack?: string, source = 'ErrorBoundary'): void {
    const err = error as { message?: string; stack?: string } | undefined;
    push('boundary_error', err?.message || String(error ?? 'Ошибка'), { stack: err?.stack, component_stack: componentStack }, source);
    flush();
}
