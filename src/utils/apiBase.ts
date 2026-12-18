// Куда страница ходит за данными.
//
// Сначала — на СВОЙ адрес: `form.lootarena.ru/api/public/...` (Caddy пересылает в n8n, см. Caddyfile).
// Запрос к своему адресу браузер не считает чужим: нет CORS-предзапроса и второго домена.
// 18.12.2026 «Сектор»: на айфоне (iOS 27, Safari) страница висела на «Загрузка» — сервер получил
// предзапрос OPTIONS к n8n.lootarena.ru, а сам POST телефон так и не отправил, и так при каждом повторе.
//
// Запасной путь — прежний прямой адрес n8n: если свой адрес не ответил (старый сервер страницы без
// пересылки, сбой Caddy), страница не ломается. Удачный путь запоминаем до конца визита.
const N8N_WEBHOOK = 'https://n8n.lootarena.ru/webhook';
const ENV_BASE = import.meta.env.VITE_API_BASE_URL as string | undefined;

/** Базы по порядку попытки. В dev и при явной переменной — одна база, как раньше. */
const BASES: string[] = ENV_BASE ? [ENV_BASE] : import.meta.env.PROD ? ['/api', N8N_WEBHOOK] : [N8N_WEBHOOK];

let preferred = 0;

/** База, через которую сейчас ходим (для событий-маячков без повтора). */
export function apiBase(): string {
    return BASES[preferred] ?? BASES[0];
}

/** Порядок баз для запроса с повтором: сначала та, что уже сработала. */
export function apiBases(): string[] {
    return [BASES[preferred], ...BASES.filter((_, i) => i !== preferred)];
}

/** Запомнить базу, которая ответила. */
export function markApiBaseOk(base: string): void {
    const i = BASES.indexOf(base);
    if (i >= 0) preferred = i;
}

/**
 * fetch с перебором баз: следующая база — только если запрос не дошёл (fetch бросил исключение, не по
 * нашему сроку). Ответ сервера с любым кодом — это ответ, второй раз не шлём.
 */
/** Счётчик для вызывающего: сколько попыток оборвались без ответа (запрос мог дойти до сервера). */
export interface FetchApiInfo { lost: number }

export async function fetchApi(path: string, init: RequestInit, signal?: AbortSignal, info?: FetchApiInfo): Promise<Response> {
    let lastErr: unknown;
    for (const base of apiBases()) {
        if (signal?.aborted) break;
        try {
            const res = await fetch(`${base}${path}`, { ...init, ...(signal ? { signal } : {}) });
            // Свой адрес без пересылки (старый сервер страницы) отдаст index.html или 404, а упавшая
            // пересылка — 502/503/504: это не ответ n8n, пробуем прямой адрес.
            const ct = res.headers.get('content-type') || '';
            if (base === '/api' && (ct.includes('text/html') || [404, 502, 503, 504].includes(res.status))) {
                lastErr = new Error(`same-origin api ${res.status}`);
                continue;
            }
            markApiBaseOk(base);
            return res;
        } catch (e) {
            lastErr = e;
            if (info) info.lost += 1;
        }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
