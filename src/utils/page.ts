// Лид-формы 2.0: «Вид страницы» — тема и блоки (offer_config.page формы → ключ `page` ответа get_landing).
// Сервер (public.clubform_page_public в репо ЕРП) уже отфильтровал тему, типы блоков и ссылки, но ответ
// всё равно разбираем строго: лендинг не должен падать от неожиданной формы, а старая форма без `page`
// рисуется прежним видом.

export type PageTheme = 'night' | 'photo' | 'light';
export type PageBlockType = 'free' | 'prices' | 'promos' | 'gallery' | 'video' | 'map' | 'social' | 'clubs';
/** Где форма телефона: наверху (по умолчанию) или внизу страницы — гость сначала читает о клубе. */
export type FormAt = 'top' | 'bottom';
/** Карточка блока «Акции»: только факты клуба простым текстом, картинка — наш S3. */
export interface PagePromo {
    id: string; title: string; text: string; image: string | null;
    /** 18.12.2026 «Сектор»: ещё до 4 картинок — в истории акции идут кадрами после первой (наш S3). */
    images: string[];
    /** 07.12.2026 профиль клуба: видео акции (наш S3, загружено клубом сети) и до двух кнопок «подпись + ссылка». */
    video: string | null;
    buttons: { label: string; url: string }[];
}
/** Видео профиля клуба: до 8, первое — то же, что `video`. */
export interface PageVideo { url: string; poster: string | null; title: string | null }
/** Соцсети профиля клуба (https); пусто — страница берёт соцсети карточки клуба. */
export interface PageSocials { vk?: string; telegram?: string; instagram?: string; youtube?: string; tiktok?: string; website?: string }
/** Контакты клуба (12.12.2026, «Сектор» п.6): только заполненные способы; телефон — ссылка tel: и номер для показа. */
export interface PageContacts { phone?: { url: string; text: string }; whatsapp?: { url: string }; telegram?: { url: string }; max?: { url: string } }
/**
 * Кнопка «Забронировать» / «Связаться»: подпись фиксированная, ссылка проверена сервером и ещё раз здесь.
 * Есть `contacts` — вместо «Связаться» кнопка «Контакты» (старая ссылка не показывается).
 */
export interface PageActions { book: { url: string } | null; contact: { url: string } | null; contacts?: PageContacts | null }
/** Значок подарка над заголовком оффера: крупный (как было) / маленький на плашке-бейдже / без значка. */
export type GiftIconMode = 'big' | 'badge' | 'none';
/** «Преимущества» под шапкой: значок из нашего набора + короткий текст (до 24 знаков). Позже переедут в профиль клуба. */
// Список ключей общий с профилем клуба (perks: [{icon, text}]); сервер пропускает любой `^[a-z0-9_-]{1,32}$`, неизвестный значок страница не рисует.
export const PERK_ICONS = ['pc', 'gamepad', 'food', 'clock', 'wifi', 'trophy', 'parking', 'vip', 'gift', 'headset', 'monitor', 'sofa'] as const;
export type PerkIconId = typeof PERK_ICONS[number];
export interface PagePerk { icon: string; text: string }
export type OfferTextSize = 'm' | 'l';
export type OfferTextAlign = 'left' | 'center';

/** Железо зоны — та же сводка, что «Характеристики зон» ТВ-карты (widget_zone_specs). */
export interface PageZoneSpecs { cpu?: string; gpu?: string; ram?: string; monitor?: string; note?: string }
export interface PageFreeZone { name: string; total: number; available: number; specs?: PageZoneSpecs | null }
/** Схема зала в «Свободно сейчас» (07.12.2026): план клуба в метрах + статус каждого места. Статусов три: сервер сводит
 *  busy/booked → busy, tech/off/нет данных → unknown. Ни uuid ПК, ни служебных полей кассы здесь нет. */
export type HallSeatStatus = 'free' | 'busy' | 'unknown';
export type HallPoint = [number, number];
export interface HallSeat { n: string; label: string | null; x: number; y: number; rot: number; kind: 'pc' | 'console' | 'sim'; s: HallSeatStatus; z: number | null }
export interface HallRoom { name: string; type: string; poly: HallPoint[]; zone: number | null; open: boolean; label: boolean | null }
export interface HallObject { type: string; x: number; y: number; rot: number; w: number | null; d: number | null; label: string | null }
export interface HallPlan {
    w: number; h: number;
    outline: HallPoint[];
    rooms: HallRoom[];
    doors: { at: HallPoint; w: number }[];
    seats: HallSeat[];
    objects: HallObject[];
    labels: { text: string; x: number; y: number; size: number | null; a: number }[];
    walls: { a: HallPoint; b: HallPoint }[];
    blocks: HallPoint[][];
}
export interface PageHall { updatedAt: string | null; plan: HallPlan; zones: { zone: number; name: string; total: number; free: number }[] }

/** Клуб того же владельца для блока «Наши клубы». */
export interface PageClub { name: string; city: string | null; address: string | null; lat: number | null; lng: number | null; current: boolean }
export interface PagePrice {
    zone: string;
    title: string;
    price: number;
    schedule?: string | null;
    /** Длительность пакета в минутах; null — почасовой тариф. */
    minutes?: number | null;
    currency?: string | null;
}

export interface LandingPageDesign {
    theme: PageTheme;
    accent: string | null;
    blocks: PageBlockType[];
    gallery: string[];
    video: { url: string; poster: string | null } | null;
    free: { updatedAt: string | null; zones: PageFreeZone[] } | null;
    /** Схема зала с местами; null — у клуба схемы нет (или касса молчит), блок рисуется списком зон. */
    hall: PageHall | null;
    prices: PagePrice[] | null;
    map: { lat: number; lng: number } | null;
    clubs: PageClub[] | null;
    promos: PagePromo[] | null;
    actions: PageActions | null;
    /** Меню-«бургер» в липкой верхней полосе. */
    menu: boolean;
    formAt: FormAt;
    giftIcon: GiftIconMode;
    /** null — нейтральные кнопки соцсетей; 'accent' — цвет кнопки страницы; '#RRGGBB' — свой цвет. */
    socialColor: string | null;
    /** Показывать железо зон в «Свободно сейчас». */
    freeSpecs: boolean;
    /** Текст оффера: размер и выравнивание (23.11.2026). */
    textSize: OfferTextSize;
    textAlign: OfferTextAlign;
    /** 2–4 преимущества под шапкой (07.12.2026). */
    perks: PagePerk[];
    /** Профиль клуба (07.12.2026): все видео, соцсети профиля, признак «данные из профиля». */
    videos: PageVideo[];
    socials: PageSocials | null;
    profile: boolean;
    /** Видео профиля с пометкой «Показывать у подарка» — кнопки под формой (12.12.2026, «Сектор», п.8). */
    giftVideos: PageVideo[];
}

const THEMES: PageTheme[] = ['night', 'photo', 'light'];
const BLOCKS: PageBlockType[] = ['free', 'prices', 'promos', 'gallery', 'video', 'map', 'social', 'clubs'];
// Ссылка кнопки: https без пробелов и служебных символов или tel:+7… (всё остальное — кнопки нет).
const ACTION_URL_RE = /^https:\/\/[^\s<>"']{4,500}$/;
const ACTION_TEL_RE = /^tel:\+?[0-9]{10,15}$/;
const GIFT_ICONS: GiftIconMode[] = ['big', 'badge', 'none'];
const HEX_RE = /^#[0-9A-Fa-f]{6}$/;
const SPEC_KEYS = ['cpu', 'gpu', 'ram', 'monitor', 'note'] as const;
const S3_RE = /^https:\/\/s3\.lootarena\.ru\/[A-Za-z0-9/_.%-]+$/;

const num = (v: unknown): number | null => {
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : null;
};
const str = (v: unknown, max = 120): string => (typeof v === 'string' ? v.slice(0, max) : '');

/** Разбор ключа `page`: что-то не так с темой — null, и страница рисуется прежним видом. */
export function normalizePage(raw: unknown): LandingPageDesign | null {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- разбор недоверенного JSON: каждое поле проверяется ниже
    let p: any = raw;
    if (typeof p === 'string') { try { p = JSON.parse(p); } catch { return null; } }
    if (!p || typeof p !== 'object') return null;
    if (!THEMES.includes(p.theme)) return null;

    const blocks = (Array.isArray(p.blocks) ? p.blocks : [])
        .filter((b: unknown): b is PageBlockType => BLOCKS.includes(b as PageBlockType));
    const gallery = (Array.isArray(p.gallery) ? p.gallery : [])
        .filter((u: unknown): u is string => typeof u === 'string' && S3_RE.test(u))
        .slice(0, 20);
    const video = p.video && typeof p.video.url === 'string' && S3_RE.test(p.video.url)
        ? { url: p.video.url, poster: typeof p.video.poster === 'string' && S3_RE.test(p.video.poster) ? p.video.poster : null }
        : null;
    const freeZones: PageFreeZone[] = (Array.isArray(p.free?.zones) ? p.free.zones : [])
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- элементы недоверенного массива
        .map((z: any) => ({ name: str(z?.name, 60), total: num(z?.total) ?? 0, available: num(z?.available) ?? 0, specs: readSpecs(z?.specs) }))
        .filter((z: PageFreeZone) => z.name && z.total > 0);
    const prices: PagePrice[] = (Array.isArray(p.prices) ? p.prices : [])
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- элементы недоверенного массива
        .map((x: any) => ({
            zone: str(x?.zone, 60),
            title: str(x?.title, 80),
            price: num(x?.price) ?? -1,
            schedule: str(x?.schedule, 80) || null,
            minutes: num(x?.minutes),
            currency: str(x?.currency, 3) || null,
        }))
        .filter((x: PagePrice) => x.zone && x.price >= 0);
    const clubs: PageClub[] = (Array.isArray(p.clubs) ? p.clubs : [])
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- элементы недоверенного массива
        .map((c: any) => {
            const cLat = num(c?.lat), cLng = num(c?.lng);
            const geo = cLat !== null && cLng !== null && Math.abs(cLat) <= 90 && Math.abs(cLng) <= 180;
            return { name: str(c?.name, 60), city: str(c?.city, 40) || null, address: str(c?.address, 120) || null,
                lat: geo ? cLat : null, lng: geo ? cLng : null, current: c?.current === true };
        })
        .filter((c: PageClub) => c.name)
        .slice(0, 40);
    const promos: PagePromo[] = (Array.isArray(p.promos) ? p.promos : [])
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- элементы недоверенного массива
        .map((x: any, i: number): PagePromo => ({
            id: `p${i + 1}`,
            title: str(x?.title, 60).trim(),
            text: str(x?.text, 600).trim(),
            image: typeof x?.image === 'string' && S3_RE.test(x.image) ? x.image : null,
            images: (Array.isArray(x?.images) ? x.images : [])
                .filter((u: unknown): u is string => typeof u === 'string' && S3_RE.test(u))
                .slice(0, 4),
            video: typeof x?.video === 'string' && S3_RE.test(x.video) ? x.video : null,
            buttons: (Array.isArray(x?.buttons) ? x.buttons : [])
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- элементы недоверенного массива
                .map((b: any) => ({ label: str(b?.label, 24).trim(), url: typeof b?.url === 'string' ? b.url.trim() : '' }))
                .filter((b: { label: string; url: string }) => b.label && (ACTION_URL_RE.test(b.url) || ACTION_TEL_RE.test(b.url)))
                .slice(0, 2),
        }))
        .filter((x: PagePromo) => x.title)
        .slice(0, 16);
    const readVideos = (arr: unknown, max: number): PageVideo[] => (Array.isArray(arr) ? arr : [])
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- элементы недоверенного массива
        .map((v: any): PageVideo => ({ url: typeof v?.url === 'string' ? v.url : '', poster: typeof v?.poster === 'string' && S3_RE.test(v.poster) ? v.poster : null, title: str(v?.title, 60).trim() || null }))
        .filter((v: PageVideo) => S3_RE.test(v.url))
        .slice(0, max);
    const videos = readVideos(p.videos, 8);
    const giftVideos = readVideos(p.giftVideos, 4);
    const socials: PageSocials = {};
    if (p.socials && typeof p.socials === 'object') {
        for (const k of ['vk', 'telegram', 'instagram', 'youtube', 'tiktok', 'website'] as const) {
            const u = p.socials[k];
            if (typeof u === 'string' && ACTION_URL_RE.test(u)) socials[k] = u;
        }
    }
    const actionUrl = (a: unknown): { url: string } | null => {
        const u = a && typeof a === 'object' ? (a as { url?: unknown }).url : null;
        return typeof u === 'string' && (ACTION_URL_RE.test(u) || ACTION_TEL_RE.test(u)) ? { url: u } : null;
    };
    const book = actionUrl(p.actions?.book), contact = actionUrl(p.actions?.contact);
    const contacts: PageContacts = {};
    if (p.contacts && typeof p.contacts === 'object') {
        const c = p.contacts;
        if (typeof c.phone?.url === 'string' && /^tel:\+[0-9]{10,15}$/.test(c.phone.url)) {
            contacts.phone = { url: c.phone.url, text: str(c.phone.text, 24).trim() || c.phone.url.slice(4) };
        }
        const msg: [keyof PageContacts, RegExp][] = [
            ['whatsapp', /^https:\/\/(wa\.me|api\.whatsapp\.com)\/[^\s<>"']+$/],
            ['telegram', /^https:\/\/(t\.me|telegram\.me)\/[^\s<>"']+$/],
            ['max', /^https:\/\/([a-z0-9-]+\.)?max\.ru\/[^\s<>"']+$/],
        ];
        for (const [k, re] of msg) {
            const u = c[k]?.url;
            if (typeof u === 'string' && u.length <= 500 && re.test(u)) (contacts as Record<string, { url: string }>)[k] = { url: u };
        }
    }
    const hasContacts = Object.keys(contacts).length > 0;
    const lat = num(p.map?.lat), lng = num(p.map?.lng);
    const map = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;

    const perks: PagePerk[] = (Array.isArray(p.perks) ? p.perks : [])
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- элементы недоверенного массива
        .map((x: any): PagePerk => ({ icon: x?.icon, text: str(x?.text, 24).trim() }))
        .filter((x: PagePerk) => /^[a-z0-9_-]{1,32}$/.test(x.icon) && x.text)
        .slice(0, 4);

    return {
        theme: p.theme,
        accent: typeof p.accent === 'string' && HEX_RE.test(p.accent) ? p.accent : null,
        blocks,
        gallery,
        video,
        free: freeZones.length ? { updatedAt: str(p.free?.updatedAt, 40) || null, zones: freeZones } : null,
        hall: freeZones.length ? readHall(p.hall) : null,
        prices: prices.length ? prices : null,
        map,
        clubs: clubs.length > 1 ? clubs : null,
        promos: promos.length ? promos : null,
        actions: book || contact || hasContacts ? { book, contact: hasContacts ? null : contact, contacts: hasContacts ? contacts : null } : null,
        menu: p.menu === true,
        formAt: p.formAt === 'bottom' ? 'bottom' : 'top',
        giftIcon: GIFT_ICONS.includes(p.giftIcon) ? p.giftIcon : 'big',
        socialColor: p.socialColor === 'accent' || (typeof p.socialColor === 'string' && HEX_RE.test(p.socialColor)) ? p.socialColor : null,
        freeSpecs: p.freeSpecs === true,
        textSize: p.textSize === 'l' ? 'l' : 'm',
        textAlign: p.textAlign === 'center' ? 'center' : 'left',
        perks,
        videos: videos.length ? videos : (video ? [{ url: video.url, poster: video.poster, title: null }] : []),
        socials: Object.keys(socials).length ? socials : null,
        profile: p.profile === true,
        giftVideos,
    };
}

const pt = (v: unknown): HallPoint | null => (Array.isArray(v) && v.length >= 2 && num(v[0]) !== null && num(v[1]) !== null ? [num(v[0]) as number, num(v[1]) as number] : null);
const poly = (v: unknown, max = 200): HallPoint[] => (Array.isArray(v) ? v.slice(0, max).map(pt).filter((q): q is HallPoint => q !== null) : []);
const SEAT_KINDS = ['pc', 'console', 'sim'];

/** Схема зала: строгий разбор (лимиты на число мест и точек — страница не должна падать от кривого ответа). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- разбор недоверенного JSON: каждое поле проверяется ниже
export function readHall(raw: any): PageHall | null {
    const pl = raw?.plan;
    if (!pl || typeof pl !== 'object') return null;
    const size = pl.size || {};
    const w = num(size.w), h = num(size.h);
    if (w === null || h === null || w < 2 || h < 2 || w > 200 || h > 200) return null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- элементы недоверенного массива
    const list = (v: unknown, max: number): any[] => (Array.isArray(v) ? v.slice(0, max) : []);
    const seats: HallSeat[] = list(pl.seats, 400)
        .map((s) => ({
            n: str(s?.n, 16), label: str(s?.label, 8) || null, x: num(s?.x) ?? NaN, y: num(s?.y) ?? NaN, rot: num(s?.rot) ?? 0,
            kind: (SEAT_KINDS.includes(s?.kind) ? s.kind : 'pc') as HallSeat['kind'],
            s: (s?.s === 'free' || s?.s === 'busy' ? s.s : 'unknown') as HallSeatStatus,
            z: num(s?.z),
        }))
        .filter((s) => s.n && Number.isFinite(s.x) && Number.isFinite(s.y) && s.x >= -5 && s.y >= -5 && s.x <= w + 5 && s.y <= h + 5);
    if (!seats.length) return null;
    const zones = list(raw.zones, 40)
        .map((z) => ({ zone: num(z?.zone) ?? -1, name: str(z?.name, 60), total: num(z?.total) ?? 0, free: num(z?.free) ?? 0 }))
        .filter((z) => z.zone >= 0 && z.name && z.total > 0);
    if (!zones.length) return null;
    const plan: HallPlan = {
        w, h,
        outline: poly(pl.outline),
        rooms: list(pl.rooms, 60).map((r) => ({ name: str(r?.name, 60), type: str(r?.type, 12) || 'room', poly: poly(r?.poly), zone: num(r?.zone),
            open: r?.open === true, label: typeof r?.label === 'boolean' ? r.label : null })).filter((r) => r.poly.length >= 3),
        doors: list(pl.doors, 60).map((d) => ({ at: pt(d?.at), w: num(d?.w) ?? 0.9 })).filter((d): d is { at: HallPoint; w: number } => d.at !== null),
        seats,
        objects: list(pl.objects, 60).map((o) => ({ type: str(o?.type, 12), x: num(o?.x) ?? NaN, y: num(o?.y) ?? NaN, rot: num(o?.rot) ?? 0,
            w: num(o?.w), d: num(o?.d), label: str(o?.label, 40) || null })).filter((o) => o.type && Number.isFinite(o.x) && Number.isFinite(o.y)),
        labels: list(pl.labels, 30).map((l) => ({ text: str(l?.text, 40), x: num(l?.x) ?? NaN, y: num(l?.y) ?? NaN, size: num(l?.size), a: num(l?.a) ?? 0 }))
            .filter((l) => l.text && Number.isFinite(l.x) && Number.isFinite(l.y)),
        walls: list(pl.walls, 100).map((q) => ({ a: pt(q?.a), b: pt(q?.b) })).filter((q): q is { a: HallPoint; b: HallPoint } => q.a !== null && q.b !== null),
        blocks: list(pl.blocks, 60).map((b) => poly(b?.poly)).filter((b) => b.length >= 3),
    };
    if (plan.outline.length < 3) return null;
    return { updatedAt: str(raw.updatedAt, 40) || null, plan, zones };
}

function readSpecs(raw: unknown): PageZoneSpecs | null {
    if (!raw || typeof raw !== 'object') return null;
    const out: PageZoneSpecs = {};
    for (const k of SPEC_KEYS) {
        const v = str((raw as Record<string, unknown>)[k], 60).trim();
        if (v) out[k] = v;
    }
    return Object.keys(out).length ? out : null;
}

/** «RTX 4070 Ti · i7-12700 · 32 ГБ · 300 Гц» — железо зоны одной строкой (видеокарта первой: её гость ищет). */
export const specsLine = (s?: PageZoneSpecs | null): string | null => {
    if (!s) return null;
    const parts = [s.gpu, s.cpu, s.ram, s.monitor].filter(Boolean);
    return parts.length ? parts.join(' · ') : null;
};

const CURRENCY_SYMBOL: Record<string, string> = { RUB: '₽', KZT: '₸', BYN: 'Br', UZS: 'сум', KGS: 'сом', USD: '$', EUR: '€' };
export const currencySymbol = (code?: string | null) => CURRENCY_SYMBOL[(code || 'RUB').toUpperCase()] || (code || '₽');

export const formatMoney = (value: number, code?: string | null) =>
    `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: value % 1 ? 2 : 0 }).format(value)} ${currencySymbol(code)}`;

export const formatMinutes = (m: number) => {
    if (m % 60 === 0) {
        const h = m / 60;
        return `${h} ч`;
    }
    return m > 60 ? `${Math.floor(m / 60)} ч ${m % 60} мин` : `${m} мин`;
};

export interface ZonePriceSummary {
    zone: string;
    /** Минимальная цена часа (тарифы без длительности). */
    hourFrom: number | null;
    /** Самый дешёвый пакет. */
    packetFrom: { price: number; minutes: number } | null;
    items: PagePrice[];
}

/** Цены по зонам: «от … за час» и самый дешёвый пакет. Порядок зон — как пришли с сервера. */
export function summarizePrices(prices: PagePrice[]): ZonePriceSummary[] {
    const byZone = new Map<string, ZonePriceSummary>();
    for (const p of prices) {
        let z = byZone.get(p.zone);
        if (!z) { z = { zone: p.zone, hourFrom: null, packetFrom: null, items: [] }; byZone.set(p.zone, z); }
        z.items.push(p);
        if (p.minutes && p.minutes > 0) {
            if (!z.packetFrom || p.price < z.packetFrom.price) z.packetFrom = { price: p.price, minutes: p.minutes };
        } else if (z.hourFrom === null || p.price < z.hourFrom) {
            z.hourFrom = p.price;
        }
    }
    return [...byZone.values()];
}

const WEEK = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

/** «Пн, Вт, Ср, Чт, Пт» → «Пн–Пт»; все семь — «Ежедневно»; пара подряд — через запятую. */
export function compressDays(days: string[]): string {
    const idx = [...new Set(days.map((d) => WEEK.indexOf(d)).filter((i) => i >= 0))].sort((a, b) => a - b);
    if (idx.length === 7) return 'Ежедневно';
    if (!idx.length) return days.join(', ');
    const parts: string[] = [];
    for (let i = 0; i < idx.length;) {
        let j = i;
        while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
        if (j - i >= 2) parts.push(`${WEEK[idx[i]]}–${WEEK[idx[j]]}`);
        else for (let k = i; k <= j; k++) parts.push(WEEK[idx[k]]);
        i = j + 1;
    }
    return parts.join(', ');
}

export interface CompactPrice { title: string; minutes: number | null; price: number; currency?: string | null; days: string; time: string; order: number }

/**
 * Строки цен одной зоны без повторов (21.12.2026, «Сектор»: «Все тарифы» — полотно из 80 строк). Касса отдаёт
 * отдельную строку на каждую группу дней («Пн, Вт, Ср, Чт · с 03:00 до 14:59», «Пт · с 03:00 до 14:59») —
 * одинаковые тариф, цену и время склеиваем, дни сжимаем («Пн–Пт · 03:00–14:59»).
 */
export function compactPrices(items: PagePrice[]): CompactPrice[] {
    const groups = new Map<string, { p: PagePrice; days: string[]; time: string; first: number }>();
    items.forEach((p, i) => {
        const [dayPart, timePart] = (p.schedule || '').includes(' · ') ? (p.schedule as string).split(' · ') : ['', p.schedule || ''];
        const m = /с\s*(\d{1,2}:\d{2})\s*до\s*(\d{1,2}:\d{2})/.exec(timePart);
        const time = m ? `${m[1]}–${m[2]}` : timePart.trim();
        const key = `${p.title}|${p.minutes || 0}|${p.price}|${time}`;
        const g = groups.get(key);
        const days = dayPart ? dayPart.split(',').map((d) => d.trim()).filter(Boolean) : [];
        if (g) g.days.push(...days); else groups.set(key, { p, days, time, first: i });
    });
    return [...groups.values()].map(({ p, days, time, first }) => {
        const dayIdx = days.length ? Math.min(...days.map((d) => { const k = WEEK.indexOf(d); return k < 0 ? 9 : k; })) : 0;
        const t = /^(\d{1,2}):(\d{2})/.exec(time);
        return {
            title: p.title, minutes: p.minutes && p.minutes > 0 ? p.minutes : null, price: p.price, currency: p.currency,
            days: days.length ? compressDays(days) : '', time,
            // Сначала будни, потом выходные; внутри — по времени начала.
            order: dayIdx * 10000 + (t ? Number(t[1]) * 60 + Number(t[2]) : first),
        };
    }).sort((a, b) => a.order - b.order);
}

/** «обновлено 3 мин назад» — без даты: данные «свободно» живут минутами. */
export function freshnessLabel(iso: string | null): string | null {
    if (!iso) return null;
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return null;
    const min = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (min < 1) return 'обновлено только что';
    if (min < 60) return `обновлено ${min} мин назад`;
    return null;
}
