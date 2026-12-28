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
//   из текста ошибки и стека вырезаются query-строки, телефоны, почта и длинные ключи. Сервер чистит только текст,
//   стек он кладёт как есть, поэтому чистить обязан этот файл;
// - не больше MAX_PER_PAGE событий за жизнь страницы и одна отправка одной ошибки в минуту — ТВ работает сутками,
//   а падающая анимация иначе забьёт приёмник;
// - отправка только fetch (sendBeacon с application/json на чужой домен молча теряется — проверено в гостевом
//   приложении 11.08.2026); keepalive — лишь при уходе со страницы: Chrome до 81 (телевизоры LG) такой запрос
//   на чужой домен отклоняет сразу, и отчёты со старых ТВ не приходили бы вовсе;
// - сбой отправки глотается: телеметрия не должна ломать экран.

const ENDPOINT = 'https://n8n.lootarena.ru/webhook/app/guest-track';
const MAX_PER_PAGE = 30;
const MAX_SAME = 5; // одна и та же ошибка за жизнь страницы: иначе она съела бы запас, и настоящее падение не ушло бы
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
let allowed: () => boolean = () => true;
let installed = false;
let sent = 0;
const queue: ClientEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
const lastSent = new Map<string, { at: number; n: number }>();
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

// Вон из текста: query-строки и фрагменты адресов (токен экрана, метки), почта, длинные ключи, телефоны.
const scrub = (s: unknown, max: number): string =>
    String(s ?? '')
        .replace(/([?#][^\s)'"<>]*)/g, '')
        .replace(/[^\s@"'<>(),:;]+@[^\s@"'<>(),:;]+\.[a-zа-яё]{2,}/gi, '<почта>')
        .replace(/\b[0-9a-f]{24,}\b/gi, '<ключ>')
        .replace(/\+?\d(?:[\s().-]{0,2}\d){9,14}/g, '<номер>')
        .slice(0, max);

// Сервер выбрасывает значение длиннее 500 знаков в виде JSON, а переносы строк там удваиваются
const fit = (v: string): string => {
    let out = v;
    while (JSON.stringify(out).length > 490) out = out.slice(0, out.length - 20);
    return out;
};

// Не наши поломки: отменённый запрос, пустой отказ, чужой скрипт без подробностей
const NOISE = /ResizeObserver loop|^Script error\.?$|^Promise rejected: (undefined|null|объект \{\})?$|Non-Error promise rejection captured with value: undefined/i;
const EXTENSION = /(chrome|moz|safari|safari-web)-extension:/i;

const flush = (leaving = false): void => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!queue.length) return;
    const events = queue.splice(0, BATCH);
    try {
        void fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ client, events }),
            ...(leaving ? { keepalive: true } : {}),
            mode: 'cors',
            credentials: 'omit',
        }).catch(() => { /* телеметрия не ломает экран */ });
    } catch { /* старый браузер ТВ без fetch/keepalive */ }
    if (queue.length) timer = setTimeout(() => flush(), FLUSH_MS);
};

const push = (kind: Kind, message: string, extra: Record<string, unknown> = {}, source?: string): void => {
    const msg = scrub(message, 500).trim();
    if (!msg || NOISE.test(msg) || EXTENSION.test(`${extra.file ?? ''} ${extra.stack ?? ''}`)) return;
    if (!allowed()) return;
    if (sent >= MAX_PER_PAGE) return;
    const key = `${kind}|${msg}`;
    const now = Date.now();
    const same = lastSent.get(key);
    if (same && (same.at > now - REPEAT_MS || same.n >= MAX_SAME)) return;
    lastSent.set(key, { at: now, n: (same?.n ?? 0) + 1 });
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
        context[k] = typeof v === 'number' || typeof v === 'boolean' ? v : fit(scrub(v, 480));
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
    else if (!timer) timer = setTimeout(() => flush(), FLUSH_MS);
};

const ownAsset = (url: string): boolean => {
    try { return new URL(url, location.href).origin === location.origin; } catch { return false; }
};

/** Подключить один раз при старте приложения. */
export function installClientErrors(opts: { client: ClientLabel; version?: string; screen?: () => string | undefined; allowed?: () => boolean }): void {
    if (installed || typeof window === 'undefined') return;
    // С компьютера разработчика не шлём: горячая перезагрузка читалась бы в реестре как шквал ошибок у людей
    // (то же правило у приложения гостя, utils/errorReporter.ts).
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname)) return;
    installed = true;
    client = opts.client;
    version = (opts.version || 'dev').slice(0, 32);
    if (opts.screen) screenOf = opts.screen;
    if (opts.allowed) allowed = opts.allowed;

    window.addEventListener('error', (e: ErrorEvent | Event) => {
        // Сбой загрузки файла прилетает сюда же (перехват). Сообщаем только о своих скриптах и стилях: битая картинка или
        // видео на ТВ — не падение кода, предзагрузка — не отказ (образец — приложение гостя, utils/errorReporter.ts).
        const t = (e as Event).target as (HTMLElement & { src?: string; href?: string; rel?: string }) | null;
        if (t && t !== (window as unknown as HTMLElement)) {
            const url = t.src || t.href || '';
            const preload = t.tagName === 'LINK' && !/stylesheet/i.test(t.rel || '');
            if ((t.tagName !== 'SCRIPT' && t.tagName !== 'LINK') || preload || !ownAsset(url) || !/\.(js|css)([?#]|$)/i.test(url)) return;
            push('boot_js_failed', `Не загрузился файл: ${scrub(url, 200)}`, { file: url, tag: t.tagName.toLowerCase() }, 'resource');
            return;
        }
        const ee = e as ErrorEvent;
        push('js_error', ee.message || String(ee.error ?? 'Ошибка'), {
            file: ee.filename, line: ee.lineno, stack: ee.error?.stack,
        }, 'window');
    }, true);

    window.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => {
        const r = e.reason as { name?: string; message?: string; stack?: string } | string | undefined;
        if (r && typeof r === 'object' && r.name === 'AbortError') return;
        // Объект без текста — только имена полей: в значениях бывают телефон и почта
        const message = typeof r === 'string' ? r : r?.message
            || (r && typeof r === 'object' ? `объект {${Object.keys(r).slice(0, 8).join(', ')}}` : String(r));
        push('js_error', `Promise rejected: ${message}`, { stack: typeof r === 'object' ? r?.stack : undefined }, 'promise');
    });

    window.addEventListener('pagehide', () => flush(true));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });
}

/** Экран упал целиком (React: createRoot onUncaughtError / ErrorBoundary). */
export function reportBoundaryError(error: unknown, componentStack?: string, source = 'ErrorBoundary'): void {
    if (!installed) return;
    const err = error as { message?: string; stack?: string } | undefined;
    push('boundary_error', err?.message || String(error ?? 'Ошибка'), { stack: err?.stack, component_stack: componentStack }, source);
    flush();
}
