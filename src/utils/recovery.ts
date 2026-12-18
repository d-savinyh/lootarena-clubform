// Спасение страницы от сбоев загрузки: пропавший после релиза или недокачанный файл сборки, обрыв сети.
//
// Зачем. Гость приходит по ссылке из СМС или рекламы и уходит, если видит белый экран. Сбой — это не только
// «сервер упал»: после релиза у открытой вкладки пропадают старые чанки (`PageLanding-<хеш>.js` → 404),
// на мобильном интернете ленивый файл обрывается на середине. `React.lazy` кэширует отказ навсегда — без
// повтора блок не встанет до перезагрузки, а ошибка рендера без границы роняет всю страницу.
//
// Перезагрузка — одна на минуту (метка в sessionStorage): если файл пропал по-настоящему, петли нет,
// ошибку покажет граница (`ErrorBoundary`). Общий счётчик с инлайн-спасателем в index.html
// (`window.__cfReloadOnce`) — механизмов два, петля одна. Идея — из ЕРП (utils/lazyRetry.ts, staleBundleGuard.ts).
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RELOAD_KEY = 'cf_reload_at';
const RELOAD_COOLDOWN_MS = 60_000;

/** Ошибка похожа на «файл сборки не доехал» (формулировки Chrome / Safari / Firefox и SPA-фоллбэка). */
export function isChunkError(error: unknown): boolean {
    const text = String((error as Error)?.message ?? error ?? '');
    return /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|is not a valid javascript mime type|expected a javascript module script|failed to load module script|unable to preload css|пустой модуль/i.test(text);
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Дождаться возврата сети (событие `online`); при живой сети — сразу. */
export function waitOnline(): Promise<void> {
    if (!offline()) return Promise.resolve();
    return new Promise((resolve) => window.addEventListener('online', () => resolve(), { once: true }));
}

/**
 * Перезагрузить страницу, если за последнюю минуту этого ещё не делали. Без сети не перезагружаем:
 * браузер показал бы свою страницу «нет подключения» вместо нашей. true — страница уходит на перезагрузку.
 */
export function reloadOnce(reason: string): boolean {
    if (offline()) return false;
    const inline = typeof window !== 'undefined' ? (window as unknown as { __cfReloadOnce?: (r: string) => boolean }).__cfReloadOnce : undefined;
    if (typeof inline === 'function') {
        try { return inline(reason) === true; } catch { /* ниже — свой путь */ }
    }
    try {
        const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
        if (Date.now() - last < RELOAD_COOLDOWN_MS) return false;
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    } catch {
        return false; // приватный режим: без защиты от петли не перезагружаемся
    }
    window.location.reload();
    return true;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * `React.lazy`, переживающий мигнувшую сеть и релиз: вторая попытка через паузу (без сети — когда сеть вернётся),
 * дальше — перезагрузка страницы раз в минуту; не вышло — ошибка уходит в ErrorBoundary с кнопкой «Обновить».
 * Пустой модуль (Vite при погашенном `vite:preloadError`) считаем отказом: иначе React закэширует пустышку как успех.
 */
export function lazyRetry<T extends ComponentType<any>>( // eslint-disable-line @typescript-eslint/no-explicit-any -- тот же тип, что у React.lazy: компонент с любыми пропсами
    factory: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
    const load = async () => {
        const m = await factory();
        if (!m || typeof m.default === 'undefined') throw new Error('Failed to fetch dynamically imported module (пустой модуль)');
        return m;
    };
    return lazy(async () => {
        try {
            return await load();
        } catch {
            await sleep(600);
            await waitOnline();
            try {
                return await load();
            } catch (second) {
                // Страница уходит на перезагрузку — держим экран загрузки, ошибку не показываем.
                if (isChunkError(second) && reloadOnce('lazy')) return new Promise<never>(() => { /* навигация */ });
                throw second;
            }
        }
    });
}
