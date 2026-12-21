// Цели Яндекс Метрики страницы лид-формы (ТЗ «Сектора» 04.12.2026, п.5). Каждое наше поведенческое событие
// (trackEvent) заодно уходит целью `ym(счётчик, 'reachGoal', id, {form})` — но только если счётчик подключён:
// он грузится после «Принять» на плашке cookie (injectPixels → enableGoals). Нет согласия — целей нет.
// Идентификаторы целей совпадают с public.ads_la_page_goals() в БД (автосоздание в счётчике).

type Meta = Record<string, unknown>;

let counter: number | null = null;
let goalForm = '';
// Клуб визита (21.12.2026, «Сектор»): один счётчик стоит на формах всех клубов сети, а сетевая форма — одна на все
// клубы. Без клуба в параметрах Метрика сводит заявки и цели всех клубов в одну кучу. Клуб формы, у сетевой —
// выбранный гостем; до выбора — пусто (клуб не угадываем).
let goalClub: string | null = null;
let sentClub: string | null = null;
const fired = new Set<string>();

const ymFn = () => (window as unknown as { ym?: (...a: unknown[]) => void }).ym;

/** Параметр визита «клуб» — в отчёт Метрики «Параметры визитов»; шлём один раз на каждый новый клуб. */
function sendClubParam(): void {
    if (!counter || !goalClub || sentClub === goalClub) return;
    const ym = ymFn();
    if (typeof ym !== 'function') return;
    sentClub = goalClub;
    try { ym(counter, 'params', { club: goalClub }); } catch { /* параметр не критичен */ }
}

export function enableGoals(metrika: number, formId: string): void {
    if (Number.isFinite(metrika) && metrika > 0) { counter = metrika; goalForm = formId; sendClubParam(); }
}

/** Клуб, к которому относятся цели страницы; null — клуб ещё не выбран (сетевая форма). */
export function setGoalClub(name: string | null | undefined): void {
    goalClub = (name || '').trim().slice(0, 80) || null;
    sendClubParam();
}

/** Параметры цели «заявка» и прочих целей: клуб, если известен. */
export function clubGoalParams(): Meta {
    return goalClub ? { club: goalClub } : {};
}

const BLOCK_GOALS = new Set(['free', 'prices', 'promos', 'gallery', 'video', 'map', 'social', 'clubs', 'form']);

export interface GoalHit { id: string; once: boolean; params?: Meta }

/** Какая цель соответствует событию страницы; null — события без цели. */
export function goalFor(type: string, meta: Meta = {}): GoalHit | null {
    switch (type) {
        case 'page_prices_open': return { id: 'la_prices_open', once: false };
        case 'page_gallery_open': return { id: 'la_gallery_open', once: true };
        case 'page_video_play': return { id: 'la_video_play', once: true };
        case 'page_route_click':
        case 'page_club_route': return { id: 'la_route', once: false };
        case 'page_promo_open': return { id: 'la_promo_open', once: false };
        case 'page_book_click': return { id: 'la_book', once: false };
        case 'page_contact_click': return { id: 'la_contact', once: false };
        case 'page_social_click': return { id: 'la_social', once: false, params: typeof meta.net === 'string' ? { net: meta.net.slice(0, 40) } : undefined };
        case 'field_input': return meta.field === 'phone' ? { id: 'la_phone_start', once: true } : null;
        case 'phone_valid': return { id: 'la_phone_valid', once: true };
        case 'cta_click': return { id: 'la_cta', once: false };
        // «в приложение» — только переход после заявки (у него есть `where`), не клик по соцсети старого вида
        case 'app_redirect_click': return typeof meta.where === 'string' ? { id: 'la_app', once: false } : null;
        case 'scroll_depth': return meta.pct === 50 ? { id: 'la_scroll_50', once: true } : meta.pct === 100 ? { id: 'la_scroll_100', once: true } : null;
        case 'block_view': return typeof meta.block === 'string' && BLOCK_GOALS.has(meta.block) ? { id: `la_block_${meta.block}`, once: true } : null;
        default: return null;
    }
}

export function reachGoal(id: string, once: boolean, params?: Meta): void {
    if (!counter || once && fired.has(id)) return;
    const ym = ymFn();
    if (typeof ym !== 'function') return;
    if (once) fired.add(id);
    try { ym(counter, 'reachGoal', id, { form: goalForm, ...clubGoalParams(), ...params }); } catch { /* цель не критична */ }
}
