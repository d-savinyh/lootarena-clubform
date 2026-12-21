// API для ClubForm — вызовы к публичному webhook n8n
import { normalizeAgeGate, type LeadAgeGate } from './ageGate';
import { rememberMetrikaClientId } from './clickIds';
import { clubGoalParams, enableGoals, goalFor, reachGoal } from './goals';
export type { LeadAgeGate } from './ageGate';
import { normalizePage, type LandingPageDesign } from './page';

// Адрес API — свой (`/api`, без CORS) с запасным прямым n8n: см. apiBase.ts.
import { apiBase, fetchApi, type FetchApiInfo } from './apiBase';

export interface ClubLanding {
    club: {
        name: string;
        address: string;
        workingHours?: string;
        avatarUrl?: string;
        coverUrl?: string;
        socialLinks?: {
            vk?: string;
            telegram?: string;
            instagram?: string;
            youtube?: string;
            tiktok?: string;
            website?: string;
        };
        /** Валюта клуба — по ней выбирается формат телефона (RUB → +7, BYN → +375, UZS → +998). */
        currency?: string;
        /** Юрлицо клуба — оператор ПДн в тексте согласия. У сетевой формы — null, оператор у филиала. */
        operator?: LandingOperator | null;
    };
    form: {
        id: string;
        slug: string;
        offerType: 'free_hour' | 'bring_friend' | 'night_pack' | 'custom';
        offerTitle: string;
        offerDescription?: string;
        offerTerms?: string;
        offerBadge?: string;
        brandColor: string;
        gift?: LeadGift | null;
        variant?: 'A' | 'B';
        coverImage?: string | null;
        ctaText?: string | null;
        tracking?: { metrika?: string; vk_pixel?: string; top_mail?: string; meta?: string; gtag?: string; webvisor?: boolean } | null;
        /** Сетевая форма: одна ссылка на несколько филиалов, филиал выбирает гость. */
        isNetwork?: boolean;
        clubs?: LandingClub[] | null;
        /** Форма с энергетиком или безалкогольным пивом (18+): до показа предложения спрашиваем возраст,
         *  рисуем надпись о вреде энергетиков. null — обычная форма. Ключ приходит только в ответ
         *  на `with_adult: true`: без него сервер форму 18+ не отдаёт вовсе (старый клиент её не покажет). */
        ageGate?: LeadAgeGate | null;
        /** Лид-формы 2.0: тема и блоки страницы (offer_config.page). null — прежний вид страницы. */
        page?: LandingPageDesign | null;
        /** Короткая ссылка канала /<форма>/<код>: метки сохранённой UTM-ссылки клуба. null — кода нет или он неизвестен. */
        linkUtm?: LinkUtm | null;
    };
}

/** Метки короткой ссылки канала (сервер: `clubform_link_utm_public`, только эти пять полей). */
export interface LinkUtm {
    source?: string;
    medium?: string;
    campaign?: string;
    content?: string;
    term?: string;
}

/** Оператор персональных данных — юрлицо клуба (сервер: `clubform_operator_public`). Адрес — только
 *  у организаций: у ИП в реквизитах лежит адрес прописки, его не публикуем. */
export interface LandingOperator {
    name: string;
    /** «ИНН», в Беларуси — «УНП». */
    taxLabel: string;
    taxId: string;
    address?: string | null;
}

/** Филиал сетевой формы: гость выбирает, КУДА придёт, до ввода контактов. */
export interface LandingClub {
    id: string;
    name: string;
    city?: string;
    address?: string;
    workingHours?: string;
    lat?: number | null;
    lng?: number | null;
    /** Валюта филиала — от неё зависит маска телефона (сеть может быть в двух странах). */
    currency?: string;
    /** Подарок ИМЕННО этого филиала: номинал у филиалов разный (410/520/560 ₽ у Убежища 78). */
    gift?: LeadGift | null;
    /** Юрлицо филиала — оператор ПДн, если гость оставляет заявку в этот филиал. */
    operator?: LandingOperator | null;
    /** Соцсети филиала из его карточки (07.12.2026, только ответ page_v 2). */
    socialLinks?: ClubLanding['club']['socialLinks'] | null;
    /** «Свободно сейчас» одной цифрой для экрана выбора клуба; null — касса молчит или клуб выключил блок. */
    free?: { total: number; available: number } | null;
}

export interface GiftClaimCondition {
    kind?: string;
    min_minutes?: number;
    min_minutes_hint?: number;
    wait_days?: number;
    open?: { mode?: 'next_club_day' | 'on_check' | 'after_hours'; hour?: number; hours?: number };
    /** Готовая фраза для гостя (сервер, `get_landing`): «Подарок откроется на следующий день после первого визита…». */
    text?: string;
}

export interface LeadGift {
    reward_type: 'BONUSES' | 'MONEY' | 'PRODUCT' | 'MANUAL';
    reward_text?: string;
    reward_icon?: string;
    reward_meta?: {
        bonus_amount?: number;
        /** Условие «после визита»: подарок откроется после первого визита в клуб (ЕРП, 30.11.2026). */
        claim_condition?: GiftClaimCondition;
        [k: string]: any;
    };
    expires_in_days?: string;
    /** 18.12.2026: своя картинка подарка из ЕРП; страница берёт только адрес нашего S3. */
    image?: string;
}

export interface LeadSubmission {
    form_id: string;
    club_id: string;
    /** Филиал, выбранный гостем в сетевой форме. Отдельный ключ: club_id — служебное поле
     *  обёртки, доменное значение в него класть нельзя (перетрёт скоуп). */
    target_club_id?: string;
    name: string;
    phone: string;
    telegram?: string;
    /** Honeypot: скрытое поле формы. Непустое = бот, сервер тихо отбрасывает заявку. */
    hp?: string;
    /** Сколько миллисекунд гость заполнял форму. Меньше 1.5 с — не человек. */
    form_ms?: number;
    /** Токен SmartCaptcha — только на повторной отправке, когда сервер её запросил. */
    captcha_token?: string;
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_content?: string;   // VK Реклама: ID объявления (banner_id); Яндекс: и т.п.
    utm_term?: string;      // ключевое слово / доп. метка
    raw_utm?: Record<string, string>;  // сырые метки: ВСЕ query-параметры страницы (чтобы ничего не терять)
    variant?: string;
    /** Метки клика (`yclid`, `rb_clickid`, …) и ClientID Метрики `_ym_cid` — для офлайн-конверсий. */
    click_ids?: Record<string, string>;
    /** Версия текста согласия, который гость видел под кнопкой (`src/utils/consent.ts`). */
    consent_version?: string;
    /** Гость ответил «Да» на вопрос о возрасте (только у форм с ageGate). Сервер пока не проверяет:
     *  возраст при выдаче подарка сверяет кассир по документу, ключ — на случай проверки при заявке. */
    age_confirmed?: boolean;
}

// inventory/reserved — старый ответ сервера: «уже в инвентаре» против «ждёт регистрации»
// выдавало, есть ли у номера аккаунт. Новый ответ сворачивает оба в granted, а экран
// успеха их и не различает — текст одинаково верен для обоих.
export type GiftStatus = 'granted' | 'inventory' | 'reserved' | 'none';

// Почему подарка нет: granted — выдан/забронирован; already_gifted — по этому номеру
// подарок с этой формы уже получали; not_eligible — гость не подходит под условие формы
// (новым в Loot Arena / новым для клуба); no_gift — в форме подарок не настроен.
export type GiftReason = 'granted' | 'already_gifted' | 'not_eligible' | 'no_gift' | 'duplicate';

/** Правило ФОРМЫ, под которое гость не подошёл. Свойство формы, а не гостя. */
// rule — гибкое условие клуба (визиты, давность, пополнения; ЕРП 26.10.2026): какое именно — не раскрываем.
export type IneligibleBy = 'new_app' | 'new_club' | 'new_network' | 'rule' | '';

/**
 * Обезличенная причина «без подарка» по гибкому условию клуба (ЕРП 26.10.2026): какого условия не хватило —
 * без цифр, дат и фактов о номере. Сервер отдаёт только коды из этого списка (нода Format Submit).
 */
export type IneligibleReason = 'unavailable' | 'base_in' | 'base_out' | 'base_visited' | 'visits_min' | 'visits_max'
    | 'recent_visit' | 'topups_min' | 'topups_max' | 'topup_sum_min' | 'topup_sum_max' | 'app_has' | 'app_none';
const INELIGIBLE_REASONS: IneligibleReason[] = ['unavailable', 'base_in', 'base_out', 'base_visited', 'visits_min',
    'visits_max', 'recent_visit', 'topups_min', 'topups_max', 'topup_sum_min', 'topup_sum_max', 'app_has', 'app_none'];
const toIneligibleReasons = (raw: unknown): IneligibleReason[] =>
    Array.isArray(raw) ? raw.filter((x): x is IneligibleReason => INELIGIBLE_REASONS.includes(x as IneligibleReason)) : [];

/** Подарок прошлой заявки этой формы ещё не забран: лежит в инвентаре или ждёт регистрации. */
export type PrevGiftState = 'unclaimed' | '';

// Ответ формы публичный, а номер в ней никто не подтверждает — ввести можно и чужой.
// Поэтому о ЧЕЛОВЕКЕ наружу идёт только одно: «подарок по прошлой заявке не забран»
// (решение владельца 29.09.2026 — полезно, а суммы и содержимого не раскрывает).
// «Потратил», «сгорел», «уже играл в клубе», «есть аккаунт» — не показываем, даже если
// старый ответ сервера их ещё присылает. Подробности гость увидит в приложении после
// входа по SMS. → .agent/rules/public-data-exposure.md
const toPrevGiftState = (raw: unknown): PrevGiftState =>
    raw === 'unclaimed' || raw === 'active' || raw === 'awaiting_reg' ? 'unclaimed' : '';

const toIneligibleBy = (raw: unknown): IneligibleBy =>
    raw === 'new_app' || raw === 'new_club' || raw === 'new_network' || raw === 'rule' ? raw : '';

/** Отказы сетевой формы: филиал не выбран / выбранный филиал уже не в наборе формы. */
export type NetworkError = 'club_required' | 'club_not_in_form';

export interface SubmitResult {
    ok: boolean;
    /** Ответ пришёл на тихий повтор submitLead: «дубль» тогда — наша же первая попытка, а не второе нажатие гостя. */
    retried?: boolean;
    giftStatus?: GiftStatus;
    giftReason?: GiftReason;
    duplicate?: boolean;
    submissionId?: string;
    error?: string;
    /** Сервер просит пройти капчу и повторить отправку с токеном. */
    requireCaptcha?: boolean;
    /** Публичный ключ SmartCaptcha (приходит вместе с requireCaptcha). */
    captchaKey?: string;
    /** Сколько секунд ждать после жёсткого лимита по IP. */
    retryAfter?: number;
    /** Подарок прошлой заявки этой формы ещё не забран. */
    prevGiftState?: PrevGiftState;
    /** Под какое правило формы гость не подошёл (только при giftReason = not_eligible). */
    ineligibleBy?: IneligibleBy;
    /** Каких условий клуба не хватило (только при ineligibleBy = rule) — обезличенно. */
    ineligibleReasons?: IneligibleReason[];
    /** Сколько миссий клуба открыто в Loot Arena прямо сейчас — факт о клубе, не о госте. */
    clubPromoCount?: number;
    /** Заявка не дошла или ответ потерялся: `network` — нет связи / не дождались, `server` — сервер ответил ошибкой. */
    failure?: 'network' | 'server';
}

// Только разработка: `?dev_offline` — страница без сети (см. pageDevFixture.devOfflineAnswer).
const DEV_OFFLINE = import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('dev_offline');
// Превью в ЕРП (/__preview): страница ничего не пишет на сервер — заявка «принимается» без отправки, просмотров нет.
const IS_PREVIEW_PAGE = typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/__preview';

/** Почему страница не загрузилась: формы нет / нет связи (сеть, обрезанный мобильный интернет, тайм-аут) / сбой сервера. */
export type LandingFailure = 'not_found' | 'network' | 'server';

/** Ошибка вызова ручки с причиной: `network` — запрос не дошёл или не вернулся вовремя, `server` — ответ не 2xx. */
class PublicApiError extends Error {
    readonly kind: Exclude<LandingFailure, 'not_found'>;
    readonly status?: number;
    constructor(kind: Exclude<LandingFailure, 'not_found'>, message: string, status?: number) {
        super(message);
        this.kind = kind;
        this.status = status;
    }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

// Вызов публичного n8n webhook. timeoutMs — свой срок запроса: при «белых списках» мобильного интернета пакеты
// молча теряются, и без своего срока fetch висит до минуты на крутилке (Сектор, 09.12.2026). Без срока — только
// маячок просмотра (track_view), ему висеть не страшно.
async function callPublicAPI(action: string, data: Record<string, any> = {}, timeoutMs?: number, info?: FetchApiInfo): Promise<any> {
    if (DEV_OFFLINE) return (await import('./pageDevFixture')).devOfflineAnswer(action);
    if (IS_PREVIEW_PAGE && action !== 'get_landing') return action === 'submit_lead' ? { ok: true, giftStatus: 'inventory' } : { ok: true };
    const ctrl = timeoutMs && typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    let response: Response;
    try {
        response = await fetchApi('/public/clubform', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, ...data }),
        }, ctrl?.signal, info);
    } catch (e) {
        if (timer) clearTimeout(timer);
        throw new PublicApiError('network', e instanceof Error ? e.message : String(e));
    }

    try {
        if (!response.ok) throw new PublicApiError('server', `API error: ${response.status}`, response.status);
        // Срок держим и на чтение тела: на обрезанном интернете заголовки приходят, а тело зависает — без этого крутилка вечная.
        return await response.json();
    } catch (e) {
        if (e instanceof PublicApiError) throw e;
        // Ответ оборвался на середине / не JSON / тело не дочитали за срок.
        throw new PublicApiError(ctrl?.signal.aborted ? 'network' : 'server', e instanceof Error ? e.message : String(e));
    } finally {
        if (timer) clearTimeout(timer);
    }
}

// Получить данные лендинга по slug (variant — сохранённый выбор A/B для консистентности при перезагрузке).
// with_adult: этот клиент умеет спросить возраст и показать надпись о вреде энергетиков, поэтому сервер
// отдаёт ему и формы 18+ (с ageGate). Старый клиент такую форму не получает — для него её нет.
/** Метки короткой ссылки: только строки, обрезанные по длине поля; пусто — null. */
function normalizeLinkUtm(v: unknown): LinkUtm | null {
    if (!v || typeof v !== 'object') return null;
    const o = v as Record<string, unknown>;
    const out: LinkUtm = {};
    (['source', 'medium', 'campaign', 'content', 'term'] as const).forEach(k => {
        const x = typeof o[k] === 'string' ? (o[k] as string).trim().slice(0, 256) : '';
        if (x) out[k] = x;
    });
    return out.source ? out : null;
}

/** Свободно у филиала: только целые числа в разумных пределах, иначе цифры на экране выбора нет. */
function normalizeClubExtra(c: LandingClub): LandingClub {
    const f = c?.free as { total?: unknown; available?: unknown } | null | undefined;
    const t = Number(f?.total), a = Number(f?.available);
    const free = Number.isInteger(t) && Number.isInteger(a) && t > 0 && t < 10000 && a >= 0 && a <= t ? { total: t, available: a } : null;
    return { ...c, free, socialLinks: c?.socialLinks && typeof c.socialLinks === 'object' ? c.socialLinks : null };
}

// page_v 2 (07.12.2026): страница собирается из профиля клуба; у сетевой формы с `club` — по выбранному гостем клубу
// (живые блоки, схема зала, карта этого клуба). Клуб сервер берёт только из списка клубов формы.
export async function getLandingData(slug: string, variant?: string, link?: string, club?: string): Promise<ClubLanding | null> {
    return (await loadLanding(slug, variant, link, club)).data;
}

/** Срок одного запроса страницы: обычный ответ — 0,3–0,7 с (страница филиала ~30 КБ), на плохом мобильном — секунды. */
const LANDING_TIMEOUT_MS = 12000;

/**
 * Ответ get_landing → данные страницы: нормализация полей НОВЫМИ объектами (сырой ответ кладётся в кэш
 * как есть, `landingCache.ts`). null — формы нет (снята, удалена, чужой slug).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- разбор недоверенного JSON: поля проверяют нормализаторы
export function landingFromRaw(res: any): ClubLanding | null {
    const data = Array.isArray(res) ? res[0] : res;
    // club обязателен: без него страница падала бы на `landing.club.name` — честнее «формы нет» (ручка отдаёт club всегда).
    if (!data || typeof data !== 'object' || data.error || !data.form || !data.club) return null;
    return {
        ...data,
        form: {
            ...data.form,
            ageGate: normalizeAgeGate(data.form.ageGate),
            page: normalizePage(data.form.page),
            linkUtm: normalizeLinkUtm(data.form.linkUtm),
            clubs: Array.isArray(data.form.clubs) ? data.form.clubs.map(normalizeClubExtra) : data.form.clubs,
        },
    };
}

/** Как getLandingData, но с причиной отказа (экран ошибки различает «формы нет» и «нет связи») и сырым ответом для кэша. */
export async function loadLanding(slug: string, variant?: string, link?: string, club?: string, timeoutMs = LANDING_TIMEOUT_MS): Promise<{ data: ClubLanding | null; raw?: unknown; failure?: LandingFailure }> {
    try {
        const res = await callPublicAPI('get_landing', { slug, variant, with_adult: true, page_v: 2, ...(link ? { link } : {}), ...(club ? { club } : {}) }, timeoutMs);
        // n8n может вернуть массив или объект
        const raw = Array.isArray(res) ? res[0] : res;
        const data = landingFromRaw(raw);
        if (!data) return { data: null, failure: 'not_found' };
        if (import.meta.env.DEV) {
            const t = new URLSearchParams(window.location.search).get('dev_page');
            if (t) data.form.page = normalizePage((await import('./pageDevFixture')).pageDevFixture(t));
        }
        return { data, raw };
    } catch (e) {
        console.error('getLandingData error:', e);
        return { data: null, failure: e instanceof PublicApiError ? e.kind : 'server' };
    }
}

/**
 * Загрузка страницы с повторами. Срок попытки растёт: на обрезанном мобильном интернете первый запрос
 * часто теряется (короткий срок — быстрее повтор), а медленный ответ дотягивается со второй-третьей.
 * «Формы нет» — сразу, без повторов. Без сети попытки не жжём: ответ — «нет связи», повтор — по событию online.
 */
export async function loadLandingResilient(
    slug: string, variant: string | undefined, link: string | undefined, club: string | undefined,
    attemptsMs: number[] = [7000, 11000, 16000], isCancelled: () => boolean = () => false,
): Promise<{ data: ClubLanding | null; raw?: unknown; failure?: LandingFailure }> {
    let res: Awaited<ReturnType<typeof loadLanding>> = { data: null, failure: 'network' };
    for (let i = 0; i < attemptsMs.length; i++) {
        if (i > 0) {
            if (isOffline()) break;
            await sleep(i === 1 ? 800 : 2000);
        }
        if (isCancelled()) break;
        res = await loadLanding(slug, variant, link, club, attemptsMs[i]);
        if (res.data || res.failure === 'not_found') break;
    }
    return res;
}

/** Сроки отправки заявки: первая попытка — обычно 1–2 с, под нагрузкой (рассылка на 10 000 номеров) дольше;
 *  тихий повтор короче, чтобы кнопка не крутилась больше ~35 с. */
const SUBMIT_TIMEOUTS_MS = [20000, 12000];

// Отправить заявку. Обрыв посреди отправки неотличим от «не дошла»: запрос мог не уйти, а мог дойти и потерять
// ответ. Поэтому — один тихий повтор, и он безопасен: сервер (clubform_submit_lead) склеивает заявки одного номера
// в одну форму за 30 минут под advisory-lock по форме и номеру — второй запрос вернёт ту же заявку с duplicate,
// а не создаст новую и не выдаст второй подарок.
export async function submitLead(data: LeadSubmission): Promise<SubmitResult> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ответ n8n разбирается по полям ниже
    let res: any;
    let retried = false;
    // Попытки, оборвавшиеся без ответа, — и тихий повтор ниже, и переход fetchApi на запасной адрес: первая могла дойти.
    const info: FetchApiInfo = { lost: 0 };
    for (let attempt = 0; ; attempt++) {
        try {
            res = await callPublicAPI('submit_lead', data, SUBMIT_TIMEOUTS_MS[attempt], info);
            retried = attempt > 0 || info.lost > 0;
            break;
        } catch (e) {
            const kind = e instanceof PublicApiError ? e.kind : 'server';
            console.error('submitLead error:', e);
            // Повтор проходит антиспам сервера раньше проверки дубля: на общем IP оператора он может попросить капчу —
            // её LandingPage проходит так же, как на первой отправке.
            // Пауза с разбросом: в день рассылки тысячи повторов не должны прийти в одну секунду (ревью 18.12.2026).
            if (attempt === 0 && !isOffline()) { await sleep(1500 + Math.round(Math.random() * 1500)); continue; }
            return { ok: false, failure: kind, error: kind === 'network' ? 'network' : 'server' };
        }
    }
    try {
        const result = Array.isArray(res) ? res[0] : res;
        // Тихий повтор (первая попытка дошла, ответ потерялся) вернулся «дублем» своей же заявки — для гостя это
        // обычная новая заявка, а не «вы уже отправляли» (ревью 18.12.2026). Подарок и заявка от этого не двоятся.
        const selfDup = retried && result?.duplicate === true;
        const reason = (result?.giftReason || result?.gift_reason) as GiftReason | undefined;
        const status = (result?.giftStatus || result?.gift_status) as GiftStatus | undefined;
        return {
            retried,
            ok: result?.ok ?? true,
            giftStatus: status,
            giftReason: selfDup && (reason === 'duplicate' || reason === 'already_gifted') ? (status && status !== 'none' ? 'granted' : reason) : reason,
            duplicate: selfDup ? false : result?.duplicate,
            // Подарок первой попытки — не «подарок прошлой заявки».
            prevGiftState: selfDup ? undefined : toPrevGiftState(result?.prevGiftState ?? result?.prev_gift_state),
            ineligibleBy: toIneligibleBy(result?.ineligibleBy ?? result?.ineligible_by),
            ineligibleReasons: toIneligibleReasons(result?.ineligibleReasons ?? result?.ineligible_reasons),
            clubPromoCount: Math.max(0, Number(result?.clubPromoCount ?? result?.club_promo_count) || 0),
            submissionId: result?.submissionId || result?.id,
            error: result?.error,
            requireCaptcha: !!(result?.requireCaptcha ?? result?.require_captcha),
            captchaKey: result?.captchaKey || result?.captcha_key,
            retryAfter: Number(result?.retryAfter ?? result?.retry_after) || undefined,
        };
    } catch (e) {
        console.error('submitLead error:', e);
        return { ok: false, failure: 'server', error: 'server' };
    }
}

// Трекинг просмотра страницы
export async function trackView(formId: string, utm: {
    source?: string;
    medium?: string;
    campaign?: string;
    content?: string;
    term?: string;
}, variant?: string, rawUtm?: Record<string, string>): Promise<void> {
    try {
        await callPublicAPI('track_view', {
            form_id: formId,
            utm_source: utm.source || '',
            utm_medium: utm.medium || '',
            utm_campaign: utm.campaign || '',
            utm_content: utm.content || '',
            utm_term: utm.term || '',
            raw_utm: rawUtm && Object.keys(rawUtm).length ? rawUtm : undefined,
            variant: variant || 'A',
            user_agent: navigator.userAgent,
            ip_hash: '', // заполняет бэкенд при необходимости
        });
    } catch (e) {
        // Молча проглатываем ошибки трекинга — не критично
        console.warn('trackView error:', e);
    }
}

// ── Поведенческая аналитика «кто что тыкает» (lead-forms v2, Фаза 1) ──
const eventUrl = () => `${apiBase()}/public/clubform-event`;

export function getSessionId(): string {
    try {
        let s = sessionStorage.getItem('cf_sid');
        if (!s) {
            s = (typeof crypto !== 'undefined' && crypto.randomUUID)
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
            sessionStorage.setItem('cf_sid', s);
        }
        return s;
    } catch { return 'anon'; }
}

export interface EvtCtx {
    variant?: string;
    utm?: { source?: string; medium?: string; campaign?: string; content?: string; term?: string };
}

// Отправка поведенческого события. useBeacon — для ухода со страницы (abandon), чтобы событие не
// потерялось. Иначе fetch keepalive. Трекинг не критичен — ошибки глотаем.
// Тело уходит как text/plain: это «простой» запрос без CORS-preflight. С application/json браузер
// сначала спрашивает OPTIONS, а при закрытии вкладки до самого события дело часто не доходит
// (24.10.2026: abandon был у 71 сессии за неделю из тысяч). Сервер разбирает JSON из строки сам
// (`clubform_track_event_raw`).
const EVENT_CONTENT_TYPE = 'text/plain;charset=UTF-8';
// ⚠️ Новый тип события — сначала в список разрешённых `public.clubform_track_event` (ЕРП, миграция): иначе сервер
// молча отвечает `unknown event_type`, и события нет нигде (21.12.2026: page_seat_open, page_map_full, галочки).
export function trackEvent(
    formId: string,
    eventType: string,
    meta: Record<string, any> = {},
    ctx: EvtCtx = {},
    useBeacon = false,
): void {
    if (!formId || DEV_OFFLINE || IS_PREVIEW_PAGE) return;
    // Цель Метрики на то же событие (если счётчик подключён с согласия гостя) — см. goals.ts.
    const goal = goalFor(eventType, meta);
    if (goal) reachGoal(goal.id, goal.once, goal.params);
    const body = JSON.stringify({
        form_id: formId,
        event_type: eventType,
        session_id: getSessionId(),
        variant: ctx.variant || 'A',
        meta,
        utm_source: ctx.utm?.source || '',
        utm_medium: ctx.utm?.medium || '',
        utm_campaign: ctx.utm?.campaign || '',
        utm_content: ctx.utm?.content || '',
        utm_term: ctx.utm?.term || '',
        user_agent: navigator.userAgent,
    });
    try {
        // sendBeacon возвращает false, если очередь браузера переполнена — тогда пробуем fetch.
        const queued = useBeacon && !!navigator.sendBeacon
            && navigator.sendBeacon(eventUrl(), new Blob([body], { type: EVENT_CONTENT_TYPE }));
        if (!queued) {
            fetch(eventUrl(), { method: 'POST', headers: { 'Content-Type': EVENT_CONTENT_TYPE }, body, keepalive: true }).catch(() => { });
        }
    } catch { /* трекинг не критичен */ }
}

// ── Пиксели рекламных систем: инжект по ID из стандартных шаблонов (не сырой скрипт клуба) ──
// ID счётчиков приходят с сервера: подставляем только значения ожидаемого вида (иначе — счётчика нет).
const okId = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : undefined);
const addScript = (src: string) => { const s = document.createElement('script'); s.async = true; s.src = src; document.head.appendChild(s); };

let metrikaInjected = false;
/**
 * Загрузка счётчика Метрики — вызывается только из injectPixels, то есть после «Принять» (v0.24.0, 21.12.2026:
 * v0.23.0 грузил Метрику без согласия, вернули после разбора практики РКН — штрафуют именно за это).
 * Вебвизор — только если гость, соглашаясь, видел про запись визита. На превью мастера ЕРП не грузим.
 */
function injectMetrika(t0?: ClubLanding['form']['tracking'], formId?: string, withWebvisor = false): void {
    if (!t0 || metrikaInjected || IS_PREVIEW_PAGE || DEV_OFFLINE || typeof document === 'undefined') return;
    const metrika = okId(t0.metrika, /^\d{4,12}$/);
    if (!metrika) return;
    metrikaInjected = true;
    type YmStub = ((...a: unknown[]) => void) & { a?: unknown[][]; l?: number };
    const w = window as unknown as { ym?: YmStub };
    if (!w.ym) { const stub: YmStub = (...a: unknown[]) => { (stub.a = stub.a || []).push(a); }; w.ym = stub; }
    w.ym.l = Date.now();
    addScript('https://mc.yandex.ru/metrika/tag.js');
    try { w.ym(Number(metrika), 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: withWebvisor && t0.webvisor === true }); } catch { /* noop */ }
    enableGoals(Number(metrika), formId || '');
}

let pixelsInjected = false;
// Вызывать только после согласия гостя (плашка cookie): без «Принять» не грузятся ни Метрика, ни пиксели. formId — для целей Метрики.
export function injectPixels(t0?: ClubLanding['form']['tracking'], formId?: string, allowWebvisor = true): void {
    if (!t0 || pixelsInjected || DEV_OFFLINE || typeof document === 'undefined') return;
    pixelsInjected = true;
    const t = {
        ...t0,
        metrika: okId(t0.metrika, /^\d{4,12}$/), top_mail: okId(t0.top_mail, /^\d{4,12}$/), vk_pixel: okId(t0.vk_pixel, /^[A-Za-z0-9_-]{3,40}$/),
        meta: okId(t0.meta, /^\d{8,20}$/), gtag: okId(t0.gtag, /^[A-Za-z0-9-]{4,30}$/),
    };
    const w = window as any;
    // Яндекс.Метрика
    if (t.metrika) {
        injectMetrika(t0, formId, allowWebvisor);
        // ClientID — только с согласием: по нему визит склеивается с телефоном для офлайн-конверсий.
        // Вызов встаёт в очередь заглушки ym и отработает, когда загрузится tag.js.
        rememberMetrikaClientId(Number(t.metrika));
    }
    // VK Пиксель / top.mail.ru (общий top-API _tmr)
    if (t.vk_pixel || t.top_mail) {
        w._tmr = w._tmr || [];
        addScript('https://top-fwz1.mail.ru/js/code.js');
        if (t.vk_pixel) w._tmr.push({ id: t.vk_pixel, type: 'pageView', start: Date.now() });
        if (t.top_mail) w._tmr.push({ id: t.top_mail, type: 'pageView', start: Date.now() });
    }
    // Meta Pixel
    if (t.meta) {
        if (!w.fbq) {
            const n: any = w.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
            if (!w._fbq) w._fbq = n;
            n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
            addScript('https://connect.facebook.net/en_US/fbevents.js');
        }
        try { w.fbq('init', t.meta); w.fbq('track', 'PageView'); } catch { /* noop */ }
    }
    // Google tag (GA4 / Google Ads)
    if (t.gtag) {
        addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(t.gtag)}`);
        w.dataLayer = w.dataLayer || [];
        w.gtag = function () { w.dataLayer.push(arguments); };
        try { w.gtag('js', new Date()); w.gtag('config', t.gtag); } catch { /* noop */ }
    }
}

/**
 * Счётчики по согласию на обработку данных (21.12.2026): гость отметил галочку «Даю согласие…», а «Отказаться» на
 * плашке cookie не нажимал. Текст согласия называет эту цель («оценить, какая реклама приводит гостей» — ООО «ЯНДЕКС»
 * и ООО «ВК»), поэтому включаем только российские счётчики, которые там названы: Метрику без вебвизора и пиксель VK /
 * top.mail.ru. Meta и Google — только по «Принять». Метрика, включённая до отправки, записывает визит с меткой
 * перехода из адреса страницы (yclid / UTM) и успевает отдать ClientID в заявку: иначе «пришёл и оплатил» Яндекс не
 * привяжет — без записанного визита он отвечает «визит не найден». Пиксели грузятся один раз за визит: после этого
 * «Принять» вебвизор включит со следующего открытия, Meta/Google — тоже.
 */
export function injectWithLeadConsent(t0?: ClubLanding['form']['tracking'], formId?: string): void {
    if (!t0) return;
    injectPixels({ metrika: t0.metrika, vk_pixel: t0.vk_pixel, top_mail: t0.top_mail }, formId, false);
}

// Конверсия «лид» во все подключённые пиксели — на успешном сабмите. value = стоимость подарка (опц.).
export function fireLeadConversion(t?: ClubLanding['form']['tracking'], value?: number): void {
    if (!t || typeof window === 'undefined') return;
    const w = window as any;
    try { if (t.metrika && w.ym) w.ym(Number(t.metrika), 'reachGoal', 'lead', clubGoalParams()); } catch { /* noop */ }
    try { if ((t.vk_pixel || t.top_mail) && w._tmr) w._tmr.push({ type: 'reachGoal', id: t.vk_pixel || t.top_mail, goal: 'lead', value: value || 0 }); } catch { /* noop */ }
    try { if (t.meta && w.fbq) w.fbq('track', 'Lead', value ? { value, currency: 'RUB' } : {}); } catch { /* noop */ }
    try { if (t.gtag && w.gtag) w.gtag('event', 'generate_lead', value ? { value, currency: 'RUB' } : {}); } catch { /* noop */ }
}
