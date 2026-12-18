// Последний ответ формы на устройстве гостя (localStorage): повторный вход — по той же ссылке из СМС,
// «назад» из приложения, вторая вкладка — рисует страницу сразу, без экрана загрузки, а свежий ответ
// тихо её подменяет. На обрезанном мобильном интернете это разница между «открылось» и «висит».
//
// Что живое — не показываем старым: «Свободно сейчас» (свободные места зала и филиалов) из ответа старше
// LIVE_MAX_AGE_MS убираем, блок появится со свежим ответом. Подарок, цены, акции меняются редко и
// подменяются свежим ответом через доли секунды. Ответ публичный (его отдаёт ручка любому), личных данных
// гостя в нём нет. Идея — кэш страницы клуба в lootarena-app (utils/clubPageCache.ts).
// Храним СЫРОЙ ответ сервера и при чтении прогоняем ту же нормализацию, что у свежего ответа: кэш прошлой
// версии страницы не уронит новую, если поля поменялись.
import { landingFromRaw, type ClubLanding } from './api';
import { normalizePage, type LandingPageDesign } from './page';

const STORAGE_KEY = 'cf_landing_v1';
/** Сколько держим ответ: ссылка из рассылки открывается и через пару дней. */
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
/** Старше этого «Свободно сейчас» из кэша не показываем — цифры живут минутами. */
const LIVE_MAX_AGE_MS = 10 * 60 * 1000;
const MAX_ITEMS = 12;
const MAX_CHARS = 700_000;

type Entry = { at: number; data: unknown };
type Stored = Record<string, Entry>;

const read = (): Stored => {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed && typeof parsed === 'object' ? parsed as Stored : {};
    } catch {
        return {};
    }
};

const write = (items: Stored) => {
    try {
        const entries = Object.entries(items)
            .filter(([, v]) => v && Date.now() - v.at < MAX_AGE_MS)
            .sort((a, b) => b[1].at - a[1].at)
            .slice(0, MAX_ITEMS);
        let raw = JSON.stringify(Object.fromEntries(entries));
        // Не влезает — выбрасываем самые старые, пока не влезет.
        while (raw.length > MAX_CHARS && entries.length > 1) {
            entries.pop();
            raw = JSON.stringify(Object.fromEntries(entries));
        }
        if (raw.length <= MAX_CHARS) window.localStorage.setItem(STORAGE_KEY, raw);
    } catch { /* хранилище недоступно или полно — страница просто идёт в сеть */ }
};

const landingKey = (slug: string, link?: string) => `L|${slug}|${link || ''}`;
const clubPageKey = (slug: string, clubId: string) => `P|${slug}|${clubId}`;

/** Живые цифры зала из старого ответа — прочь: показали бы «свободно 10» по данным часовой давности. */
const dropLivePage = (page: LandingPageDesign | null | undefined): LandingPageDesign | null =>
    page ? { ...page, free: null, hall: null, blocks: page.blocks.filter((b) => b !== 'free') } : null;

function getEntry(key: string): Entry | null {
    const e = read()[key];
    return e && Date.now() - e.at < MAX_AGE_MS ? e : null;
}

/** Прошлый ответ формы или null. Живые цифры старого ответа убраны. */
export function readLandingCache(slug: string, link?: string): ClubLanding | null {
    const e = getEntry(landingKey(slug, link));
    let d: ClubLanding | null = null;
    try { d = e ? landingFromRaw(e.data) : null; } catch { d = null; }
    if (!e || !d?.form?.id || !d.club) return null;
    if (Date.now() - e.at < LIVE_MAX_AGE_MS) return d;
    return {
        ...d,
        form: {
            ...d.form,
            page: d.form.page ? dropLivePage(d.form.page) : d.form.page,
            clubs: Array.isArray(d.form.clubs) ? d.form.clubs.map((c) => ({ ...c, free: null })) : d.form.clubs,
        },
    };
}

/** raw — ответ сервера как пришёл (до нормализации). */
export function writeLandingCache(slug: string, link: string | undefined, raw: unknown): void {
    if (!raw) return;
    const items = read();
    items[landingKey(slug, link)] = { at: Date.now(), data: raw };
    write(items);
}

/** Весь кэш страниц — прочь (страница упала на данных: AppErrorBoundary). */
export function clearLandingCache(): void {
    try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* хранилище недоступно */ }
}

/** Форму сняли или удалили: старый ответ больше не показываем — ни по одной её короткой ссылке, ни по филиалам. */
export function dropLandingCache(slug: string): void {
    const items = read();
    let changed = false;
    for (const k of Object.keys(items)) {
        if (k.startsWith(`L|${slug}|`) || k.startsWith(`P|${slug}|`)) { delete items[k]; changed = true; }
    }
    if (changed) write(items);
}

/** Страница выбранного филиала сетевой формы (get_landing с club) из прошлого визита или null. */
export function readClubPageCache(slug: string, clubId: string): LandingPageDesign | null {
    const e = getEntry(clubPageKey(slug, clubId));
    let page: LandingPageDesign | null = null;
    try { page = e?.data ? normalizePage(e.data) : null; } catch { page = null; }
    if (!e || !page) return null;
    return Date.now() - e.at < LIVE_MAX_AGE_MS ? page : dropLivePage(page);
}

/** rawPage — `form.page` из ответа сервера как пришёл (до нормализации). */
export function writeClubPageCache(slug: string, clubId: string, rawPage: unknown): void {
    if (!rawPage) return;
    const items = read();
    items[clubPageKey(slug, clubId)] = { at: Date.now(), data: rawPage };
    write(items);
}
