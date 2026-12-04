// Плашка cookie (ТЗ «Сектора» 04.12.2026, п.7): выбор гостя помним в localStorage 180 дней.
// Выбор честный: счётчики рекламных систем (injectPixels, ClientID Метрики) грузятся только после «Принять».
// «Отказаться» и «без ответа» — не грузятся. Наша статистика (trackEvent/trackView, без cookie) работает всегда.
export type CookieChoice = 'accept' | 'decline';

const KEY = 'la_cookie_v1';
const TTL_MS = 180 * 24 * 60 * 60 * 1000;

/** Сохранённый выбор, если он не старше 180 дней; иначе null — гостя спрашиваем снова. */
export function readCookieChoice(): CookieChoice | null {
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return null;
        const v = JSON.parse(raw) as { choice?: unknown; at?: unknown; wv?: unknown };
        if ((v.choice === 'accept' || v.choice === 'decline') && typeof v.at === 'number' && Date.now() - v.at < TTL_MS) return v.choice;
    } catch { /* нет localStorage или мусор — спросим заново */ }
    return null;
}

/** Видел ли гость, соглашаясь, что визит записывается (вебвизор). Старая запись без флага — не видел. */
export function readCookieWebvisorSeen(): boolean {
    try { return (JSON.parse(localStorage.getItem(KEY) || '{}') as { wv?: unknown }).wv === true; } catch { return false; }
}

/** Отзыв согласия: забываем выбор и перезагружаем страницу — загруженные счётчики иначе не выгрузить. */
export function resetCookieChoice(): void {
    try { localStorage.removeItem(KEY); } catch { /* noop */ }
    try { window.location.reload(); } catch { /* noop */ }
}

export function writeCookieChoice(choice: CookieChoice, webvisorSeen = false): void {
    try { localStorage.setItem(KEY, JSON.stringify({ choice, at: Date.now(), wv: webvisorSeen })); } catch { /* нет localStorage — выбор живёт до перезагрузки */ }
}
