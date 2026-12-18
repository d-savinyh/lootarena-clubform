// Черновик номера в форме (sessionStorage): переживает обрыв, перезагрузку вкладки и спасение после сбоя.
// Живёт 10 минут: на общем планшете клуба следующий гость не должен увидеть чужой номер в поле (ревью 18.12.2026).

const DRAFT_MAX_AGE_MS = 10 * 60 * 1000;

/** Номер из черновика или '' (нет, старше 10 минут, хранилище недоступно). */
export function readPhoneDraft(key: string): string {
    try {
        const raw = sessionStorage.getItem(key);
        if (!raw) return '';
        const d = JSON.parse(raw) as { p?: unknown; at?: unknown };
        if (typeof d?.p !== 'string' || typeof d?.at !== 'number' || Date.now() - d.at > DRAFT_MAX_AGE_MS) {
            sessionStorage.removeItem(key);
            return '';
        }
        return d.p;
    } catch {
        return '';
    }
}

export function writePhoneDraft(key: string, phone: string | null): void {
    try {
        if (phone) sessionStorage.setItem(key, JSON.stringify({ p: phone, at: Date.now() }));
        else sessionStorage.removeItem(key);
    } catch { /* нет sessionStorage — номер живёт до перезагрузки */ }
}
