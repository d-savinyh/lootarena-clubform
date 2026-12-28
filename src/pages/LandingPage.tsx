import React, { useState, useEffect, useRef, Suspense } from 'react';
import ClubHeader from '../components/ClubHeader';
import ClubPicker from '../components/ClubPicker';
import OfferCard from '../components/OfferCard';
import LeadForm from '../components/LeadForm';
import SuccessScreen from '../components/SuccessScreen';
import PageSkeleton from '../components/PageSkeleton';
import { lazyRetry } from '../utils/recovery';
import { dropLandingCache, readClubPageCache, readLandingCache, writeClubPageCache, writeLandingCache } from '../utils/landingCache';
// Вид страницы (Лид-формы 2.0) — отдельным чанком: формам без темы он не нужен. Повтор и перезагрузка при
// пропавшем после релиза чанке — lazyRetry. Загрузку чанка начинаем ВМЕСТЕ с запросом данных (см. эффект загрузки):
// иначе цепочка «бандл → данные → чанк → фото» добавляла к первому показу ещё один круг по сети.
const importPageLanding = () => import('../components/page/PageLanding');
const importClubSelect = () => import('../components/page/ClubSelectScreen');
const PageLanding = lazyRetry(importPageLanding);
const ClubSelectScreen = lazyRetry(importClubSelect);
// Вопрос о возрасте — только у форм с энергетиком или безалкогольным пивом, остальным на старте не нужен.
const AgeGateScreen = lazyRetry(() => import('../components/AgeGateScreen'));
import CookieBanner from '../components/CookieBanner';

/** Плашку cookie закрыли крестиком — не показываем до конца визита (sessionStorage, v0.27.0). */
const COOKIE_CLOSED_KEY = 'la_cookie_closed';
import { readCookieChoice, readCookieWebvisorSeen, writeCookieChoice, resetCookieChoice, type CookieChoice } from '../utils/cookieConsent';
import type { LandingPageDesign } from '../utils/page';
import { onAccent as onAccentColor } from '../utils/onAccent';
import { getLandingData, loadLandingResilient, submitLead, trackView, trackEvent, injectPixels, injectWithLeadConsent, fireLeadConversion, type ClubLanding, type GiftReason, type GiftStatus, type SubmitResult, type LandingClub, type LinkUtm, type LandingFailure } from '../utils/api';
import { solveCaptcha } from '../utils/captcha';
import { readClickIds, metrikaClientId } from '../utils/clickIds';
import { setGoalClub } from '../utils/goals';
import { CONSENT_VERSION } from '../utils/consent';
import { readConfirmedAge, writeConfirmedAge } from '../utils/ageGate';
import GiftPoster from '../components/GiftPoster';
import { giftTimingHint } from '../utils/giftTiming';
import { clubSocialLinks } from '../utils/socialLinks';
import { readPhoneDraft } from '../utils/phoneDraft';
// Превью ЕРП — отдельным чанком: гостю модуль не нужен.
const IS_PREVIEW = typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/__preview';

interface LandingPageProps {
    slug: string;
    /** Код короткой ссылки канала из адреса /<форма>/<код> (App.tsx). */
    link?: string;
}

type PageUtm = { source?: string; medium?: string; campaign?: string; content?: string; term?: string };
/** Что форма отдаёт на отправку (LeadForm). */
type SubmitForm = { name: string; phone: string; telegram?: string; hp?: string; formMs?: number; marketing?: boolean };

/** Метки страницы: свои utm_* из адреса, иначе — метки короткой ссылки канала. */
const withLinkUtm = (fromUrl: PageUtm, link: LinkUtm | null): PageUtm =>
    fromUrl.source || !link?.source ? fromUrl : {
        source: link.source.trim().toLowerCase(),
        medium: link.medium || undefined,
        campaign: link.campaign || undefined,
        content: link.content || undefined,
        term: link.term || undefined,
    };

/** Запустить в простое браузера (не позже timeoutMs) — счётчики рекламы не мешают первому показу. */
const runWhenIdle = (run: () => void, timeoutMs = 2500) => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(run, { timeout: timeoutMs });
    else window.setTimeout(run, 800);
};

/** Номер в форме переживает перезагрузку вкладки и обрыв (sessionStorage, только эта вкладка). */
const phoneDraftKey = (slug: string) => `cf_phone_${slug}`;

/** Хук для определения десктопного экрана */
const useIsDesktop = (breakpoint = 1024) => {
    const [isDesktop, setIsDesktop] = useState(
        typeof window !== 'undefined' ? window.innerWidth >= breakpoint : false
    );

    useEffect(() => {
        const mq = window.matchMedia(`(min-width: ${breakpoint}px)`);
        const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
        mq.addEventListener('change', handler);
        setIsDesktop(mq.matches);
        return () => mq.removeEventListener('change', handler);
    }, [breakpoint]);

    return isDesktop;
};

const LandingPage: React.FC<LandingPageProps> = ({ slug, link }) => {
    const [landing, setLanding] = useState<ClubLanding | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [showSuccess, setShowSuccess] = useState(false);
    // Плашка cookie: выбор гостя (la_cookie_v1, 180 дней); null — не отвечал, счётчики в этот визит не грузим.
    const [cookieChoice, setCookieChoice] = useState<CookieChoice | null>(() => readCookieChoice());
    const [cookieClosed, setCookieClosed] = useState<boolean>(() => { try { return sessionStorage.getItem(COOKIE_CLOSED_KEY) === '1'; } catch { return false; } });
    const [submitted, setSubmitted] = useState(false);
    const [giftStatus, setGiftStatus] = useState<GiftStatus>();
    const [giftReason, setGiftReason] = useState<GiftReason>();
    // Признаки, объясняющие экран успеха: повтор в пределах 30 минут, незабранный подарок
    // прошлой заявки, правило формы, под которое гость не подошёл, и миссии клуба в приложении.
    const [submitMeta, setSubmitMeta] = useState<{
        duplicate?: boolean;
        prevGiftState?: SubmitResult['prevGiftState'];
        ineligibleBy?: SubmitResult['ineligibleBy'];
        ineligibleReasons?: SubmitResult['ineligibleReasons'];
        clubPromoCount?: number;
    }>();
    // Ошибка ОТПРАВКИ (лимит, отказ капчи) — в отличие от `error` не подменяет собой весь лендинг,
    // а показывается под полем телефона: страница жива, гость может повторить.
    const [submitError, setSubmitError] = useState<string>();
    const [submittedPhone, setSubmittedPhone] = useState<string>();
    const [variant, setVariant] = useState<string>();
    const [error, setError] = useState<string>();
    // Почему страница не загрузилась (экран ошибки до лендинга) и счётчик «Повторить» — перезапуск загрузки.
    const [loadFailure, setLoadFailure] = useState<LandingFailure>();
    const [loadAttempt, setLoadAttempt] = useState(0);
    // Повтор загрузки идёт (кнопка «Повторить» или авто-повтор по возврату сети): экран ошибки остаётся, кнопка крутится.
    const [retrying, setRetrying] = useState(false);
    // Загрузка дольше обычного: под скелетоном — «Медленный интернет…», чтобы гость не закрыл страницу.
    const [slowNet, setSlowNet] = useState(false);
    // Страница нарисована из кэша прошлого визита, а свежий ответ не пришёл — тихо повторим, когда вернётся сеть.
    const [refreshPending, setRefreshPending] = useState(false);
    // Просмотр и пиксели — один раз за загрузку страницы, хоть данные пришли из кэша, хоть из сети.
    const viewSentRef = useRef(false);
    // Запрос страницы идёт: авто-повтор (раз в 20 с, по сети, по возврату на вкладку) его не перебивает —
    // иначе вторая попытка (до 16 с) обрывалась бы следующим тиком таймера и не доходила никогда.
    const loadInFlightRef = useRef(false);
    // Последние данные — для решения «страница уже на экране?» в асинхронной загрузке.
    const landingRef = useRef<ClubLanding | null>(null);
    landingRef.current = landing;
    // Заявка, не ушедшая из-за отсутствия интернета: отправим сами, когда сеть вернётся (гость уже нажал кнопку).
    const pendingResendRef = useRef<SubmitForm | null>(null);
    const submittingRef = useRef(false);
    const handleSubmitLatest = useRef<(d: SubmitForm) => Promise<void>>(async () => { /* до первого рендера */ });
    // Сетевая форма: филиал выбирает ГОСТЬ, и до выбора мы не знаем ни адреса, ни маски
    // телефона (валюта филиала), ни номинала подарка — поэтому выбор стоит ПЕРЕД контактами.
    const [selectedClub, setSelectedClub] = useState<LandingClub | null>(null);
    // 07.12.2026 профиль клуба: страница сетевой формы по выбранному клубу (get_landing с club) — по id клуба.
    // undefined — ещё грузится, null — не пришла (страница остаётся сетевой, без живых блоков).
    const [clubPages, setClubPages] = useState<Record<string, LandingPageDesign | null>>({});
    // Подсветка блока выбора, когда гость жмёт «Забрать», не выбрав филиал.
    const [clubHighlight, setClubHighlight] = useState(false);
    // Форма с энергетиком или безалкогольным пивом: до ответа «Да» показываем только вопрос о возрасте.
    // Подтверждённый возраст живёт до закрытия вкладки (src/utils/ageGate.ts).
    const [confirmedAge, setConfirmedAge] = useState(() => readConfirmedAge());
    const [ageDeclined, setAgeDeclined] = useState(false);
    const ageGateShownRef = useRef(false);
    // Для события ухода: эффект ниже не перезапускается на отправке заявки, иначе счётчик времени обнулился бы.
    const submittedRef = useRef(false);
    submittedRef.current = submitted;
    const isDesktop = useIsDesktop();

    // UTM параметры из URL. Источник нормализуем к нижнему регистру, чтобы 2gis/2GIS не двоились в аналитике.
    const params = new URLSearchParams(window.location.search);
    const urlUtm = {
        source: (params.get('utm_source') || '').trim().toLowerCase() || undefined,
        medium: params.get('utm_medium') || undefined,
        campaign: params.get('utm_campaign') || undefined,
        content: params.get('utm_content') || undefined,   // VK Реклама: ID объявления (banner_id)
        term: params.get('utm_term') || undefined,
    };
    // Короткая ссылка канала (/<форма>/<код>): метки сохранённой ссылки клуба приходят с формой. Свои utm_* в адресе
    // главнее — рекламная система могла дописать их поверх короткой ссылки.
    const [linkUtm, setLinkUtm] = useState<LinkUtm | null>(null);
    const utm = withLinkUtm(urlUtm, linkUtm);

    // Сырые метки: сохраняем ВСЕ query-параметры страницы (в т.ч. VK/Яндекс-специфичные),
    // чтобы никогда не потерять детализацию, даже если она не в стандартных utm_*.
    const rawUtm: Record<string, string> = (() => {
        const o: Record<string, string> = {};
        params.forEach((v, k) => { if (v && k.length <= 64 && v.length <= 512) o[k] = v; });
        if (link) o.la_link = link;
        return o;
    })();

    // Click ID рекламных систем (для офлайн-конверсий VK/Яндекс): из адреса или последний сохранённый клик.
    // Читаем один раз: функция пишет в localStorage, а тело компонента выполняется на каждый рендер.
    const [clickIds] = useState(() => readClickIds(slug, params));

    useEffect(() => {
        // Превью в ЕРП: черновик приходит сообщением и обновляется на каждую правку — без просмотров и событий.
        if (IS_PREVIEW) {
            let stop = () => { /* модуль превью ещё не загружен */ };
            let cancelled = false;
            void import('../utils/preview').then(({ startPreview, subscribePreview }) => {
                if (cancelled) return;
                const stopListen = startPreview((liveSlug) => getLandingData(liveSlug));
                const stopSub = subscribePreview((l) => { if (l) { setLanding(l); setIsLoading(false); } });
                stop = () => { stopSub(); stopListen(); };
            });
            return () => { cancelled = true; stop(); };
        }
        let cancelled = false;
        // Данные страницы: из кэша (сразу) или из сети. Вызывается и второй раз — свежий ответ поверх кэша.
        const apply = (data: ClubLanding, fromCache = false) => {
            setLanding(data);
            setLinkUtm(data.form.linkUtm || null);
            const v = data.form.variant;
            if (v) {
                setVariant(v);
                // Вариант запоминаем только из свежего ответа: старый кэш другой короткой ссылки не перетирает
                // более свежий выбор сервера (ревью 18.12.2026).
                if (!fromCache) try { localStorage.setItem(`cf_variant_${slug}`, v); } catch { /* игнор */ }
            }
            // Набор из одного филиала выбирать не заставляем; выбор гостя переживает
            // перезагрузку страницы (иначе возврат «назад» стирает шаг и путает).
            const nc = data.form.clubs || null;
            if (data.form.isNetwork && nc && nc.length) {
                // Ссылка с клубом (?club=<id>) пропускает экран выбора; чужой id просто не найдётся.
                const fromUrl = params.get('club');
                let restored: LandingClub | null = fromUrl ? nc.find(c => c.id === fromUrl.toLowerCase()) || null : null;
                if (!restored) try {
                    const saved = sessionStorage.getItem(`cf_club_${slug}`);
                    restored = saved ? nc.find(c => c.id === saved) || null : null;
                } catch { /* нет sessionStorage */ }
                // Свежий ответ поверх кэша: выбранный гостем филиал остаётся, но берётся из нового списка (подарок, свободно).
                setSelectedClub((prev) => (prev ? nc.find(c => c.id === prev.id) ?? null : null) || restored || (nc.length === 1 ? nc[0] : null));
                // Сетевая форма начинается с выбора клуба, а вид страницы понадобится после выбора — догружаем в простое,
                // пока гость смотрит список (выбор клуба → страница без ожидания чанка).
                if (data.form.page) runWhenIdle(() => { void importPageLanding().catch(() => { /* повторит lazyRetry */ }); });
            }
        };
        // Просмотр, событие page_view и пиксели — по подтверждённой форме: по свежему ответу, а по кэшу — только если
        // свежий не пришёл (иначе снятой форме засчитывался бы просмотр до «Страница не найдена»). Один раз за загрузку.
        const sendView = (data: ClubLanding) => {
            if (viewSentRef.current) return;
            viewSentRef.current = true;
            const v = data.form.variant;
            // Первый просмотр уходит в этом же тике — метки ссылки берём из ответа, а не из состояния.
            const viewUtm = withLinkUtm(urlUtm, data.form.linkUtm || null);
            trackView(data.form.id, viewUtm, v, rawUtm);
            // Пиксели рекламных систем (по ID) + поведенческое событие просмотра
            // Рекламные пиксели — только с согласия: «Принять» сохранено раньше или нажато на плашке ниже.
            // Скрипты счётчиков (Метрика, VK, gtag) — в простое, после первого показа: они не делят канал с фото оффера.
            // Метрика и пиксели — только после «Принять» (решение владельца 21.12.2026 вечером, после разбора практики РКН:
            // за Метрику до согласия уже штрафуют). Наша статистика (trackView/trackEvent) — сразу: без сторонних
            // счётчиков и без постоянного идентификатора гостя (номер сессии живёт до закрытия вкладки).
            if (readCookieChoice() === 'accept') runWhenIdle(() => injectPixels(data.form.tracking, data.form.id, readCookieWebvisorSeen()));
            trackEvent(data.form.id, 'page_view', {}, { variant: v, utm: viewUtm });
            // Заголовок вкладки ставит эффект ниже: до ответа о возрасте в нём нет текста акции.
        };

        // Повторный вход: страница прошлого визита — сразу, без скелетона. Только на первой загрузке:
        // «Повторить» и авто-повтор идут в сеть.
        const cached = loadAttempt === 0 ? readLandingCache(slug, link) : null;

        // Чанк выбора клуба (2 КБ) — параллельно с данными, пока сервер готовит ответ (канал в эти 0,3–0,7 с простаивает):
        // цепочка «бандл → данные → чанк» добавляла круг по сети к первому экрану сетевой формы (Slow 3G: 4,2 → 3,6 с).
        // Чанк вида страницы (12 КБ) так же рано — только если из кэша известно, что он нужен первым экраном: вслепую
        // он отнимал канал у ответа формы без темы и у сетевой (замер 18.12.2026: +0,1 с к первому экрану).
        void importClubSelect().catch(() => { /* повторит lazyRetry при показе */ });
        if (cached?.form.page) void importPageLanding().catch(() => { /* повторит lazyRetry при показе */ });

        if (cached) {
            apply(cached, true);
            setIsLoading(false);
        }
        const slowTimer = window.setTimeout(() => { if (!cancelled) setSlowNet(true); }, 6000);

        loadInFlightRef.current = true;
        void (async () => {
            try {
                let stored: string | undefined;
                try { stored = localStorage.getItem(`cf_variant_${slug}`) || undefined; } catch { /* нет localStorage */ }
                // Нет связи или сбой сервера — ещё попытки со всё бо́льшим сроком, «формы нет» — сразу (api.ts).
                // Повтор с экрана ошибки — две попытки: экран уже открыт, гость ждёт кнопку.
                const res = await loadLandingResilient(slug, stored, link, undefined, loadAttempt === 0 ? undefined : [10000, 16000], () => cancelled);
                if (cancelled) return;
                if (res.data) {
                    writeLandingCache(slug, link, res.raw);
                    setLoadFailure(undefined);
                    setError(undefined);
                    setRefreshPending(false);
                    apply(res.data);
                    sendView(res.data);
                } else if (res.failure === 'not_found') {
                    // Форму сняли или удалили: кэш прошлого визита больше не показываем.
                    dropLandingCache(slug);
                    setLanding(null);
                    setLoadFailure('not_found');
                    setError('Страница не найдена');
                } else if (cached || landingRef.current) {
                    // Страница уже на экране (из кэша) — оставляем её, свежий ответ возьмём, когда вернётся сеть.
                    setRefreshPending(true);
                    const shown = landingRef.current || cached;
                    if (shown) sendView(shown);
                } else {
                    setLoadFailure(res.failure || 'network');
                    setError('Страница не найдена');
                }
            } catch (e) {
                // Сбой разбора/отрисовки данных не должен оставлять вечный скелетон: экран ошибки с авто-повтором.
                console.error('[clubform] load failed:', e);
                if (!cancelled && !landingRef.current) { setLoadFailure('server'); setError('Страница не найдена'); }
            } finally {
                window.clearTimeout(slowTimer);
                if (!cancelled) {
                    loadInFlightRef.current = false;
                    setSlowNet(false);
                    setRetrying(false);
                    setIsLoading(false);
                }
            }
        })();
        return () => { cancelled = true; window.clearTimeout(slowTimer); };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- перезапуск только по slug и «Повторить»; метки и параметры адреса не меняются
    }, [slug, loadAttempt]);

    // Нет связи / сбой сервера: повторяем сами — по возврату сети, по возврату на вкладку и по таймеру, пока экран
    // ошибки открыт (или страница из кэша ждёт свежий ответ) и вкладка видна. Гость, открывший ссылку в метро,
    // увидит форму без нажатий. Таймер растёт 20 → 40 → 80 с (у кэша — от 30 с) с разбросом ±30 %: после сбоя
    // n8n тысячи вкладок не приходят залпом (ревью 18.12.2026); на «белых списках» online не срабатывает —
    // поэтому таймер нужен и странице из кэша.
    const needAutoRetry = (!landing && (loadFailure === 'network' || loadFailure === 'server')) || refreshPending;
    // Сколько раз сработал таймер авто-повтора: от него растёт пауза. Сбрасывается, когда повторять больше не нужно.
    const autoRetriesRef = useRef(0);
    useEffect(() => { if (!needAutoRetry) autoRetriesRef.current = 0; }, [needAutoRetry]);
    useEffect(() => {
        if (!needAutoRetry || IS_PREVIEW) return;
        const retry = () => {
            if (document.visibilityState !== 'visible' || navigator.onLine === false || loadInFlightRef.current) return;
            setRetrying(true);
            setLoadAttempt((n) => n + 1);
        };
        const onVisible = () => { if (document.visibilityState === 'visible') retry(); };
        window.addEventListener('online', retry);
        document.addEventListener('visibilitychange', onVisible);
        const base = landing ? 30000 : 20000;
        const delay = Math.min(base * 2 ** Math.min(autoRetriesRef.current, 3), 160000) * (0.7 + Math.random() * 0.6);
        const timer = window.setTimeout(() => { autoRetriesRef.current += 1; retry(); }, delay);
        return () => {
            window.removeEventListener('online', retry);
            document.removeEventListener('visibilitychange', onVisible);
            window.clearTimeout(timer);
        };
    }, [needAutoRetry, landing, loadAttempt]);

    // Сетевая форма с новым видом: выбран клуб, а его страницы ещё нет — берём get_landing с этим клубом
    // (сервер проверит, что клуб есть в списке формы). Вариант A/B — тот же, что у первого ответа.
    const netPageClubId = landing?.form.isNetwork && landing.form.page && selectedClub ? selectedClub.id : null;
    useEffect(() => {
        if (!netPageClubId || netPageClubId in clubPages) return;
        let cancelled = false;
        // Страница этого филиала из прошлого визита — сразу; свежая подменит её, когда придёт.
        const cachedPage = readClubPageCache(slug, netPageClubId);
        if (cachedPage) setClubPages((m) => ({ ...m, [netPageClubId]: cachedPage }));
        void loadLandingResilient(slug, landing?.form.variant, link, netPageClubId, [8000, 14000], () => cancelled).then((res) => {
            if (cancelled) return;
            if (res.data) writeClubPageCache(slug, netPageClubId, (res.raw as { form?: { page?: unknown } } | undefined)?.form?.page);
            // Не пришла — остаётся кэш, а без кэша страница остаётся сетевой (без живых блоков), как раньше.
            if (res.data || !cachedPage) setClubPages((m) => ({ ...m, [netPageClubId]: res.data?.form.page ?? null }));
        });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- грузим один раз на клуб; landing/link не меняются после загрузки
    }, [netPageClubId]);

    // Вопрос о возрасте открыт, пока подтверждённый возраст меньше нужного форме.
    const ageGate = landing?.form.ageGate || null;
    const ageLocked = !!ageGate && confirmedAge < ageGate.minAge;

    // Заголовок вкладки: до ответа «Да» — только клуб (в названии акции может быть энергетик).
    useEffect(() => {
        if (!landing) return;
        document.title = ageLocked ? landing.club.name : `${landing.club.name} — ${landing.form.offerTitle}`;
    }, [landing, ageLocked]);

    // Воронка вопроса о возрасте: показ — один раз за загрузку страницы.
    useEffect(() => {
        if (!landing || !ageLocked || ageGateShownRef.current) return;
        ageGateShownRef.current = true;
        trackEvent(landing.form.id, 'age_gate_shown', { min_age: landing.form.ageGate?.minAge ?? 18 }, { variant, utm });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [landing, ageLocked]);

    // Поведенческие события: глубина скролла (25/50/75/100) + уход со страницы (abandon через sendBeacon).
    useEffect(() => {
        if (!landing) return;
        const fid = landing.form.id;
        const ctx = { variant, utm };
        let maxDepth = 0;
        const sent = new Set<number>();
        const onScroll = () => {
            const h = document.documentElement;
            const denom = (h.scrollHeight - h.clientHeight) || 1;
            const pct = Math.min(100, Math.max(0, Math.round((h.scrollTop / denom) * 100)));
            if (pct > maxDepth) maxDepth = pct;
            [25, 50, 75, 100].forEach(d => { if (pct >= d && !sent.has(d)) { sent.add(d); trackEvent(fid, 'scroll_depth', { pct: d }, ctx); } });
        };
        // Уход со страницы. На телефоне гость сворачивает браузер или смахивает вкладку — приходит только
        // visibilitychange (hidden), pagehide там почти не бывает; pagehide ловит закрытие на десктопе.
        // Время считаем только видимое. Шлём при КАЖДОМ скрытии накопленные значения: вернулся и ушёл
        // снова — придёт ещё одно событие, отчёт берёт последнее по сессии.
        const startedAt = performance.now();
        let activeMs = 0;
        let visibleSince: number | null = document.visibilityState === 'visible' ? startedAt : null;
        let hides = 0;
        const sendLeave = () => {
            const now = performance.now();
            if (visibleSince !== null) { activeMs += now - visibleSince; visibleSince = null; }
            hides += 1;
            trackEvent(fid, 'abandon', {
                max_scroll: maxDepth,
                converted: submittedRef.current,
                active_ms: Math.round(activeMs),
                total_ms: Math.round(now - startedAt),
                hides,
            }, ctx, true);
        };
        const onVisibility = () => {
            if (document.visibilityState === 'hidden') sendLeave();
            else visibleSince = performance.now();
        };
        // Если страница уже скрыта, уход отправлен в onVisibility — второй раз не шлём.
        const onPageHide = () => { if (visibleSince !== null) sendLeave(); };
        window.addEventListener('scroll', onScroll, { passive: true });
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('pagehide', onPageHide);
        return () => {
            window.removeEventListener('scroll', onScroll);
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('pagehide', onPageHide);
        };
        // Свежий ответ поверх кэша — тот же визит: счётчики времени и глубины не сбрасываем (ревью 18.12.2026).
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [landing?.form.id, variant]);

    // Возврат к невыполненному требованию: подсветить блок и подскроллить к нему.
    // Требование живёт выше по странице и на телефоне не видно.
    const focusClubPicker = () => {
        setClubHighlight(true);
        try { document.getElementById('club-picker')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch { /* старый браузер */ }
        window.setTimeout(() => setClubHighlight(false), 2200);
    };

    const handleSubmit = async (formData: SubmitForm) => {
        // Синхронная защита: двойной тап и повтор по online в одном кадре не дают двух отправок (состояние
        // isSubmitting обновится только к следующему рендеру).
        if (!landing || isSubmitting || submittingRef.current) return;
        if (landing.form.isNetwork && !selectedClub) { focusClubPicker(); return; }
        // Блок повторной отправки: заявка уже принята — просто показываем экран успеха, новую заявку не шлём
        if (submitted) {
            setShowSuccess(true);
            return;
        }
        submittingRef.current = true;
        setIsSubmitting(true);
        setError(undefined);
        setSubmitError(undefined);
        setSubmittedPhone(formData.phone);

        try {
            const payload = {
                form_id: landing.form.id,
                club_id: '',
                // Филиал сетевой формы — отдельным ключом: club_id остаётся служебным полем
                // обёртки, доменное значение туда класть нельзя.
                target_club_id: selectedClub?.id,
                name: formData.name,
                phone: formData.phone,
                telegram: formData.telegram,
                hp: formData.hp,
                form_ms: formData.formMs,
                utm_source: utm.source,
                utm_medium: utm.medium,
                utm_campaign: utm.campaign,
                utm_content: utm.content,
                utm_term: utm.term,
                raw_utm: Object.keys(rawUtm).length ? rawUtm : undefined,
                variant,
                // ClientID берём в момент отправки: счётчик к этому времени уже загрузился и поставил cookie.
                click_ids: (() => {
                    // ClientID Метрики уходит с заявкой только после «Принять»: старая cookie отказавшегося на наш сервер не едет.
                    const cid = landing.form.tracking?.metrika && cookieChoice === 'accept' ? metrikaClientId() : undefined;
                    const ids = cid ? { ...clickIds, _ym_cid: cid } : clickIds;
                    return Object.keys(ids).length ? ids : undefined;
                })(),
                consent_version: CONSENT_VERSION,
                // Галочка «Хочу получать акции и новости клуба» (21.12.2026) — согласие на рекламные сообщения клуба.
                marketing_consent: formData.marketing === true,
                // Форма 18+: сюда доходят только после ответа «Да» на вопрос о возрасте.
                age_confirmed: landing.form.ageGate ? true : undefined,
            };

            let result = await submitLead(payload);
            pendingResendRef.current = null;

            // Сервер счёл отправку подозрительной (скорость заполнения / всплеск с одного IP)
            // и просит капчу. Прогоняем невидимую проверку и отправляем ту же заявку с токеном.
            if (!result.ok && result.requireCaptcha && result.captchaKey) {
                trackEvent(landing.form.id, 'submit_error', { error: 'captcha_required' }, { variant, utm });
                const token = await solveCaptcha(result.captchaKey);
                if (!token) {
                    setSubmitError('Не удалось подтвердить, что вы не робот. Попробуйте ещё раз.');
                    return;
                }
                result = await submitLead({ ...payload, captcha_token: token });
            }

            // Отказы сетевой формы объясняем словами и возвращаем к блоку выбора: «ошибка»
            // без причины заставляет гостя жать кнопку снова.
            if (!result.ok && (result.error === 'club_required' || result.error === 'club_not_in_form')) {
                setSubmitError(result.error === 'club_required'
                    ? 'Выберите клуб, в который придёте.'
                    : 'Этот клуб больше не участвует в акции — выберите другой.');
                if (result.error === 'club_not_in_form') setSelectedClub(null);
                focusClubPicker();
                trackEvent(landing.form.id, 'submit_error', { error: result.error }, { variant, utm });
                return;
            }

            // Заявка не дошла или ответ потерялся (submitLead уже сделал тихий повтор). Номер остаётся в поле;
            // повтор не создаст вторую заявку — сервер склеивает один номер в одну форму за 30 минут.
            if (!result.ok && result.failure) {
                const offline = navigator.onLine === false;
                if (offline) pendingResendRef.current = formData;
                setSubmitError(offline
                    ? 'Нет интернета. Заявка уйдёт сама, как только связь вернётся, — не закрывайте страницу.'
                    : result.failure === 'network'
                        ? 'Не удалось связаться с сервером. Проверьте интернет и нажмите ещё раз — вторая заявка не создастся.'
                        : 'Сервер не ответил. Нажмите ещё раз через минуту — вторая заявка не создастся.');
                trackEvent(landing.form.id, 'submit_error', { error: offline ? 'offline' : result.failure }, { variant, utm });
                return;
            }

            if (!result.ok && result.error === 'too_many_requests') {
                setSubmitError('Слишком много заявок с этого устройства. Попробуйте через 10 минут или позвоните в клуб.');
                trackEvent(landing.form.id, 'submit_error', { error: 'too_many_requests' }, { variant, utm });
                return;
            }

            if (result.ok) {
                setGiftStatus(result.giftStatus ?? (landing.form.gift ? 'reserved' : 'none'));
                setGiftReason(result.giftReason);
                setSubmitMeta({ duplicate: result.duplicate, prevGiftState: result.prevGiftState, ineligibleBy: result.ineligibleBy, ineligibleReasons: result.ineligibleReasons, clubPromoCount: result.clubPromoCount });
                setSubmitted(true);
                setShowSuccess(true);
                try { sessionStorage.removeItem(phoneDraftKey(slug)); } catch { /* нет sessionStorage */ }
                // Конверсия «лид» во все подключённые пиксели + поведенческое событие
                const paidGift = selectedClub?.gift ?? landing.form.gift;
                fireLeadConversion(landing.form.tracking, Number(paidGift?.reward_meta?.bonus_amount) || undefined);
                trackEvent(landing.form.id, 'submit_success', { giftStatus: result.giftStatus || 'none', giftReason: result.giftReason || '', duplicate: !!result.duplicate }, { variant, utm });
            } else {
                setError(result.error || 'Произошла ошибка. Попробуйте ещё раз.');
                trackEvent(landing.form.id, 'submit_error', { error: result.error || '' }, { variant, utm });
            }
        } catch {
            setSubmitError('Произошла ошибка. Нажмите ещё раз — вторая заявка не создастся.');
        } finally {
            submittingRef.current = false;
            setIsSubmitting(false);
        }
    };
    handleSubmitLatest.current = handleSubmit;

    // Клуб для целей и параметров Метрики: клуб формы, у сетевой — выбранный гостем (до выбора — без клуба).
    const goalClubName = landing ? (landing.form.isNetwork && landing.form.clubs?.length ? selectedClub?.name : landing.club.name) : null;
    useEffect(() => { setGoalClub(goalClubName); }, [goalClubName]);

    // Связь вернулась, а гость уже нажимал «Забрать» без интернета — отправляем ту заявку сами.
    useEffect(() => {
        const onOnline = () => {
            const pending = pendingResendRef.current;
            if (!pending || submittedRef.current) return;
            pendingResendRef.current = null;
            // Пока сети не было, гость поправил номер — сами не шлём старый: подарок закрепился бы за чужим номером
            // (ревью 18.12.2026). Просим нажать ещё раз с тем, что сейчас в поле.
            const digits = (x: string) => x.replace(/\D/g, '');
            const now = readPhoneDraft(phoneDraftKey(slug));
            if (now && digits(now) !== digits(pending.phone)) {
                setSubmitError('Связь вернулась — проверьте номер и нажмите ещё раз.');
                return;
            }
            setSubmitError(undefined);
            void handleSubmitLatest.current(pending);
        };
        window.addEventListener('online', onOnline);
        return () => window.removeEventListener('online', onOnline);
    }, [slug]);

    // ── Загрузка: скелетон страницы (тот же, что в index.html до старта бандла — подмена без мигания) ──
    // key: React не должен переиспользовать узлы скелетона под страницу — иначе Chrome засчитывает «прыжок»
    // всей страницы в CLS (крутилка «Загрузка» в старом виде давала CLS 0,46, Lighthouse 18.12.2026).
    if (isLoading) return <PageSkeleton key="skeleton" slow={slowNet} />;

    // ── Ошибка ──
    if (error && !landing) {
        return (
            <div key="load-error" className="min-h-screen flex items-center justify-center px-6">
                <div className="text-center">
                    <div className="w-20 h-20 rounded-[22px] bg-white/3 flex items-center justify-center mx-auto mb-5">
                        <svg className="w-9 h-9 text-white/15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                        </svg>
                    </div>
                    {loadFailure === 'network' || loadFailure === 'server' ? (
                        <>
                            <h2 className="text-xl font-black text-white mb-2">
                                {loadFailure === 'network' ? 'Нет связи' : 'Не удалось загрузить'}
                            </h2>
                            <p className="text-sm text-white/35 max-w-[300px] mx-auto">
                                {loadFailure === 'network'
                                    ? 'Страница не дозагрузилась. Если мобильный интернет работает с ограничениями, подключитесь к Wi‑Fi и попробуйте ещё раз'
                                    : 'Попробуйте ещё раз через минуту'}
                            </p>
                            <button
                                type="button"
                                className="lf-retry"
                                disabled={retrying}
                                aria-busy={retrying || undefined}
                                onClick={() => { setRetrying(true); setLoadAttempt((n) => n + 1); }}
                            >
                                {retrying ? 'Подключаемся…' : 'Повторить'}
                            </button>
                            <p className="text-xs text-white/25 max-w-[300px] mx-auto mt-3">
                                Страница откроется сама, когда связь вернётся
                            </p>
                        </>
                    ) : (
                        <>
                            <h2 className="text-xl font-black text-white mb-2">Страница не найдена</h2>
                            <p className="text-sm text-white/35">Проверьте ссылку и попробуйте ещё раз</p>
                        </>
                    )}
                </div>
            </div>
        );
    }

    if (!landing) return null;

    // Сетевая форма: до выбора филиала в шапке стоит сеть (адрес/часы клуба-держателя
    // гостю ничего не обещают), после выбора — данные ВЫБРАННОГО клуба, включая валюту
    // (от неё зависит маска телефона) и его собственный номинал подарка.
    const netClubs: LandingClub[] | null =
        landing.form.isNetwork && landing.form.clubs && landing.form.clubs.length ? landing.form.clubs : null;
    const club = netClubs && selectedClub
        ? {
            ...landing.club,
            name: selectedClub.name,
            address: selectedClub.address || landing.club.address,
            workingHours: selectedClub.workingHours || landing.club.workingHours,
            currency: selectedClub.currency || landing.club.currency,
            // Оператор данных — юрлицо ВЫБРАННОГО филиала, а не сети.
            operator: selectedClub.operator ?? null,
            // Соцсети карточки выбранного клуба (07.12.2026); профиль клуба страница возьмёт из page.socials.
            socialLinks: selectedClub.socialLinks ?? undefined,
        }
        : landing.club;
    // Зарубежные счётчики называем в тексте согласия (российским клубам сервер их не отдаёт).
    const foreignTrackers = (['meta', 'gtag'] as const).filter(k => !!landing.form.tracking?.[k]);
    const needClub = !!netClubs && !selectedClub;

    const brandColor = landing.form.brandColor || '#30D158';
    const clean = (v?: string) => v && v !== 'none' ? v : undefined;
    const track = (type: string, meta: Record<string, any> = {}) => {
        trackEvent(landing.form.id, type, meta, { variant, utm });
        // Галочка согласия на обработку данных: если гость не отказался от cookie — включаем Метрику (без вебвизора)
        // и пиксель VK, названные в тексте согласия (см. injectWithLeadConsent). Цель «заявка» после отправки тогда доходит.
        if (type === 'consent_check' && meta.on === true && readCookieChoice() !== 'decline' && !IS_PREVIEW) {
            injectWithLeadConsent(landing.form.tracking, landing.form.id);
        }
    };

    // Плашка cookie (ТЗ «Сектора» п.7): все формы, первый визит и спустя 180 дней. Страницу не блокирует.
    // Плашку показываем, только если на форме есть что включать (Метрика или пиксели): без них «Принять» ничего не меняет.
    const tr = landing.form.tracking;
    const hasTrackers = !!(tr?.metrika || tr?.vk_pixel || tr?.top_mail || tr?.meta || tr?.gtag);
    const cookieBanner = hasTrackers && !ageLocked && !showSuccess && !IS_PREVIEW && cookieChoice === null && !cookieClosed ? (
        <CookieBanner
            metrika={!!landing.form.tracking?.metrika}
            trackers={[(landing.form.tracking?.vk_pixel || landing.form.tracking?.top_mail) && 'VK Пиксель', landing.form.tracking?.meta && 'Meta', landing.form.tracking?.gtag && 'Google'].filter(Boolean) as string[]}
            webvisor={landing.form.tracking?.webvisor === true}
            look={import.meta.env.DEV && params.get('cookie_look') === 'compact' ? 'compact' : 'prominent'}
            onShown={() => track('cookie_shown')}
            onAccept={() => {
                writeCookieChoice('accept', landing.form.tracking?.webvisor === true);
                setCookieChoice('accept');
                track('cookie_accept');
                injectPixels(landing.form.tracking, landing.form.id);
            }}
            onDecline={() => { writeCookieChoice('decline'); setCookieChoice('decline'); track('cookie_decline'); }}
            onClose={() => {
                // Крестик — не согласие и не отказ: плашка прячется до конца визита (вкладки), выбор не записывается.
                // Галочка согласия в форме тогда по-прежнему включает Метрику и пиксель VK (readCookieChoice() !== 'decline').
                try { sessionStorage.setItem(COOKIE_CLOSED_KEY, '1'); } catch { /* приватный режим */ }
                setCookieClosed(true);
                track('cookie_close');
            }}
        />
    ) : null;

    // ── Вопрос о возрасте (форма с энергетиком или безалкогольным пивом) ──
    // Предложение, подарок и форма до ответа «Да» не рендерятся вовсе. «Нет» — текст без формы.
    if (ageGate && ageLocked) {
        return (
            <Suspense fallback={<PageSkeleton />}>
                <AgeGateScreen
                    clubName={landing.club.name}
                    clubLogo={landing.club.avatarUrl}
                    gate={ageGate}
                    brandColor={brandColor}
                    declined={ageDeclined}
                    onConfirm={() => {
                        writeConfirmedAge(ageGate.minAge);
                        setConfirmedAge(Math.max(confirmedAge, ageGate.minAge));
                        track('age_gate_confirm', { min_age: ageGate.minAge });
                    }}
                    onDecline={() => {
                        setAgeDeclined(true);
                        track('age_gate_decline', { min_age: ageGate.minAge });
                    }}
                />
            </Suspense>
        );
    }
    const handleSelectClub = (c: LandingClub) => {
        setSelectedClub(c);
        setClubHighlight(false);
        setSubmitError(undefined);
        try { sessionStorage.setItem(`cf_club_${slug}`, c.id); } catch { /* нет sessionStorage */ }
        // Событие даёт воронку «показ → выбор филиала → заявка»: показы у сетевой формы
        // общие, и распределение спроса по филиалам видно только отсюда.
        track('club_selected', { club_id: c.id });
    };
    const clubPicker = netClubs && netClubs.length > 1 ? (
        <ClubPicker
            clubs={netClubs}
            selectedId={selectedClub?.id ?? null}
            onSelect={handleSelectClub}
            brandColor={brandColor}
            highlight={clubHighlight}
            isDesktop={isDesktop}
            onEvent={track}
        />
    ) : null;
    const ctaText = clean(landing.form.ctaText || undefined);
    const socialRow = (() => {
        const items = clubSocialLinks(club.socialLinks);
        if (!items.length) return null;
        return (
            <div className="flex items-center justify-center gap-4 mb-3">
                {items.map(it => (
                    <a key={it.label} href={it.url} target="_blank" rel="noopener noreferrer"
                        onClick={() => track('app_redirect_click', { social: it.label })}
                        className="text-[12px] font-semibold text-white/30 hover:text-white/60 transition-colors">{it.label}</a>
                ))}
            </div>
        );
    })();

    const gift = (selectedClub ? (selectedClub.gift ?? landing.form.gift) : landing.form.gift) || null;
    const coverUrl = landing.form.coverImage || club.coverUrl;
    const buildAppUrl = (phone?: string) => {
        const p = new URLSearchParams();
        if (phone) p.set('phone', phone);
        p.set('ref', 'clubform');
        p.set('club', landing.form.slug);
        if (utm.source) p.set('utm_source', utm.source);
        if (utm.medium) p.set('utm_medium', utm.medium);
        if (utm.campaign) p.set('utm_campaign', utm.campaign);
        return `https://app.lootarena.ru/?${p.toString()}`;
    };

    // Номинал подарка у филиалов бывает РАЗНЫЙ (410/520/560 ₽ у Убежища 78). До выбора
    // филиала конкретную сумму не показываем: это обещание, которое может не сбыться.
    const giftVaries = !!netClubs && new Set(netClubs.map(c => c.gift?.reward_text || '')).size > 1;
    const giftUnknown = giftVaries && !selectedClub;
    // Меняется подарок (выбрали филиал) — меняется площадь рекламы: надпись о вреде подгоняется заново.
    const warningFitKey = `${selectedClub?.id || ''}|${giftUnknown ? '' : gift?.reward_text || ''}`;
    // Подарок — постер 2.0, как в инвентаре приложения (куда гость попадёт после заявки).
    const giftCard = gift ? (
        <GiftPoster
            gift={gift}
            clubName={selectedClub?.name || landing.club.name}
            clubLogo={landing.club.avatarUrl || null}
            accent={landing.form.page?.accent || brandColor}
            currency={selectedClub?.currency || landing.club.currency}
            unknown={giftUnknown}
            // Когда подарок можно забрать (после визита от N минут / «Позже») — до заявки, а не только на экране успеха.
            hint={giftUnknown ? 'Выберите клуб — покажем ваш подарок' : giftTimingHint(gift)}
        />
    ) : null;

    // ══════════════════════════════════════════════
    // ██  ЛИД-ФОРМЫ 2.0 — тема и блоки страницы    ██
    // ══════════════════════════════════════════════
    // Клуб выбрал вид страницы в ЕРП (offer_config.page). Заявка, возраст, сетевая форма и экран успеха —
    // те же, что ниже; меняется только раскладка и оформление. Без page — прежний вид.
    // Сетевая форма: после выбора клуба — страница этого клуба (профиль, свободно, схема зала, цены, карта); не пришла —
    // сетевая страница формы. До выбора — экран выбора клуба (в превью ЕРП его нет: там смотрят вид страницы).
    const netPageLoading = !!netPageClubId && !(netPageClubId in clubPages);
    const page = (netPageClubId ? clubPages[netPageClubId] : null) || landing.form.page || null;
    if (page && netClubs && netClubs.length > 1 && !IS_PREVIEW && (!selectedClub || netPageLoading)) {
        const accentSel = page.accent || brandColor;
        return (
            <>
                <Suspense fallback={<PageSkeleton key="skeleton-chunk" light={page.theme === 'light'} />}>
                    <ClubSelectScreen
                        clubs={netClubs}
                        networkName={landing.club.name}
                        logoUrl={landing.club.avatarUrl}
                        theme={page.theme}
                        accent={accentSel}
                        onAccent={onAccentColor(accentSel)}
                        isDesktop={isDesktop}
                        loadingId={netPageLoading ? selectedClub?.id ?? null : null}
                        onSelect={handleSelectClub}
                        onEvent={track}
                    />
                </Suspense>
                {cookieBanner}
            </>
        );
    }
    if (page) {
        const accent = page.accent || brandColor;
        return (
            <>
                <Suspense fallback={<PageSkeleton key="skeleton-chunk" light={page.theme === 'light'} />}>
                <PageLanding
                    page={page}
                    club={club}
                    accent={accent}
                    coverUrl={coverUrl}
                    isDesktop={isDesktop}
                    hideClubDetails={needClub}
                    onChangeClub={netClubs && netClubs.length > 1 && selectedClub && !IS_PREVIEW ? () => {
                        setSelectedClub(null);
                        try { sessionStorage.removeItem(`cf_club_${slug}`); } catch { /* нет sessionStorage */ }
                        window.scrollTo({ top: 0 });
                    } : null}
                    onEvent={track}
                    hasGift={!!gift}
                    successOpen={showSuccess}
                    offer={
                        <OfferCard
                            title={landing.form.offerTitle}
                            description={clean(landing.form.offerDescription) || ''}
                            terms={clean(landing.form.offerTerms)}
                            badge={clean(landing.form.offerBadge)}
                            brandColor={accent}
                            isDesktop={isDesktop}
                            healthWarning={!!ageGate?.healthWarning}
                            warningFitKey={warningFitKey}
                            giftIcon={page.giftIcon}
                            textSize={page.textSize}
                            textAlign={page.textAlign}
                            pageMode
                        />
                    }
                    clubPicker={netClubs && netClubs.length > 1 && !IS_PREVIEW ? null : clubPicker}
                    giftCard={giftCard}
                    form={
                        <LeadForm
                            brandColor={accent}
                            clubAddress={club.address}
                            currency={club.currency}
                            onSubmit={handleSubmit}
                            draftKey={phoneDraftKey(slug)}
                            isLoading={isSubmitting}
                            ctaText={ctaText}
                            onEvent={track}
                            submitError={submitError}
                            blocked={needClub}
                            blockReason={needClub ? 'Сначала выберите клуб' : undefined}
                            onBlocked={focusClubPicker}
                            clubName={club.name}
                            isDesktop={isDesktop}
                            autoFocus={!(page.actions && !isDesktop) && page.formAt !== 'bottom'}
                        />
                    }
                    error={error ? (
                        <div className="glass rounded-2xl p-4 text-center animate-fade-in">
                            <p className="text-sm text-red-400">{error}</p>
                        </div>
                    ) : null}
                />
                </Suspense>
                {cookieBanner}
                {showSuccess && (
                    <SuccessScreen
                        clubName={club.name}
                        clubLogo={club.avatarUrl || null}
                        currency={selectedClub?.currency || club.currency}
                        giftStatus={giftStatus}
                        giftReason={giftReason}
                        duplicate={submitMeta?.duplicate}
                        prevGiftState={submitMeta?.prevGiftState}
                        ineligibleBy={submitMeta?.ineligibleBy}
                        clubPromoCount={submitMeta?.clubPromoCount}
                        gift={gift}
                        appUrl={buildAppUrl(submittedPhone)}
                        brandColor={accent}
                        address={club.address}
                        healthWarning={!!ageGate?.healthWarning}
                        onClose={() => setShowSuccess(false)}
                        onEvent={track}
                    />
                )}
            </>
        );
    }

    // ══════════════════════════════════════════════
    // ██  ДЕСКТОПНЫЙ LAYOUT — двухколоночный       ██
    // ══════════════════════════════════════════════
    if (isDesktop) {
        return (
            <>
                <div className="desktop-grid">
                    {/* ── Левая колонка: Hero + обложка ── */}
                    <div className="desktop-left">
                        <ClubHeader
                            clubName={club.name}
                            clubLogo={club.avatarUrl}
                            coverUrl={coverUrl}
                            address={club.address}
                            workingHours={club.workingHours}
                            brandColor={brandColor}
                            isDesktopHero
                        />
                    </div>

                    {/* ── Правая колонка: Оффер + Форма ── */}
                    <div className="desktop-right">
                        <div className="w-full max-w-lg space-y-8">

                            {/* Оффер */}
                            <OfferCard
                                title={landing.form.offerTitle}
                                description={clean(landing.form.offerDescription) || ''}
                                terms={clean(landing.form.offerTerms)}
                                badge={clean(landing.form.offerBadge)}
                                brandColor={brandColor}
                                isDesktop
                                healthWarning={!!ageGate?.healthWarning}
                                warningFitKey={warningFitKey}
                            />

                            {/* Выбор филиала — ДО контактов: от него зависят адрес, маска
                                телефона и номинал подарка */}
                            {clubPicker}

                            {giftCard}

                            {/* Форма */}
                            <LeadForm
                                brandColor={brandColor}
                                clubAddress={club.address}
                                currency={club.currency}
                                onSubmit={handleSubmit}
                                draftKey={phoneDraftKey(slug)}
                                isLoading={isSubmitting}
                                ctaText={ctaText}
                                onEvent={track}
                                submitError={submitError}
                                blocked={needClub}
                                blockReason={needClub ? 'Сначала выберите клуб' : undefined}
                                onBlocked={focusClubPicker}
                            clubName={club.name}
                                operator={club.operator}
                                foreignTrackers={foreignTrackers}
                                isDesktop
                            />

                            {/* Ошибка */}
                            {error && (
                                <div className="glass rounded-2xl p-4 text-center animate-fade-in">
                                    <p className="text-sm text-red-400">{error}</p>
                                </div>
                            )}

                            {/* Футер */}
                            <footer className="pt-4 text-center">
                                {socialRow}
                                <button type="button" onClick={resetCookieChoice} className="mb-1 text-[11px] text-white/25 underline">Настроить cookie</button>
                                <div className="flex items-center justify-center gap-1.5 text-[11px] text-white/10">
                                    <span>Powered by</span>
                                    <span className="font-bold text-white/20">Loot Arena</span>
                                </div>
                            </footer>
                        </div>
                    </div>
                </div>

                {cookieBanner}
                {/* Экран успеха */}
                {showSuccess && (
                    <SuccessScreen
                        clubName={club.name}
                        clubLogo={club.avatarUrl || null}
                        currency={selectedClub?.currency || club.currency}
                        giftStatus={giftStatus}
                        giftReason={giftReason}
                        duplicate={submitMeta?.duplicate}
                        prevGiftState={submitMeta?.prevGiftState}
                        ineligibleBy={submitMeta?.ineligibleBy}
                        ineligibleReasons={submitMeta?.ineligibleReasons}
                        clubPromoCount={submitMeta?.clubPromoCount}
                        gift={gift}
                        appUrl={buildAppUrl(submittedPhone)}
                        brandColor={brandColor}
                        address={club.address}
                        healthWarning={!!ageGate?.healthWarning}
                        onClose={() => setShowSuccess(false)}
                        onEvent={track}
                    />
                )}
            </>
        );
    }

    // ══════════════════════════════════════════════
    // ██  МОБИЛЬНЫЙ LAYOUT — вертикальный          ██
    // ══════════════════════════════════════════════
    return (
        <>

            {/* Основной контент */}
            <div className="relative min-h-screen flex flex-col">
                <div className="flex-1 flex items-center justify-center px-5 py-10">
                    <div className="w-full max-w-md space-y-6">
                        {/* Шапка клуба */}
                        <ClubHeader
                            clubName={club.name}
                            clubLogo={club.avatarUrl}
                            coverUrl={coverUrl}
                            address={club.address}
                            workingHours={club.workingHours}
                            brandColor={brandColor}
                        />

                        {/* Оффер */}
                        <OfferCard
                            title={landing.form.offerTitle}
                            description={clean(landing.form.offerDescription) || ''}
                            terms={clean(landing.form.offerTerms)}
                            badge={clean(landing.form.offerBadge)}
                            brandColor={brandColor}
                            healthWarning={!!ageGate?.healthWarning}
                            warningFitKey={warningFitKey}
                        />

                        {/* Выбор филиала — ДО контактов */}
                        {clubPicker}

                        {giftCard}

                        {/* Форма */}
                        <LeadForm
                            brandColor={brandColor}
                            clubAddress={club.address}
                            currency={club.currency}
                            onSubmit={handleSubmit}
                            draftKey={phoneDraftKey(slug)}
                            isLoading={isSubmitting}
                            ctaText={ctaText}
                            onEvent={track}
                            submitError={submitError}
                            blocked={needClub}
                            blockReason={needClub ? 'Сначала выберите клуб' : undefined}
                            onBlocked={focusClubPicker}
                            clubName={club.name}
                            operator={club.operator}
                            foreignTrackers={foreignTrackers}
                        />

                        {/* Ошибка */}
                        {error && (
                            <div className="glass rounded-2xl p-3 text-center">
                                <p className="text-sm text-red-400">{error}</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Футер */}
                <footer className="py-6 text-center">
                    {socialRow}
                    <button type="button" onClick={resetCookieChoice} className="mb-1 text-[11px] text-white/25 underline">Настроить cookie</button>
                    <div className="flex items-center justify-center gap-1.5 text-[11px] text-white/10">
                        <span>Powered by</span>
                        <span className="font-bold text-white/20">Loot Arena</span>
                    </div>
                </footer>
            </div>

            {cookieBanner}
            {/* Экран успеха */}
            {showSuccess && (
                <SuccessScreen
                    clubName={club.name}
                    clubLogo={club.avatarUrl || null}
                    currency={selectedClub?.currency || club.currency}
                    giftStatus={giftStatus}
                    giftReason={giftReason}
                    duplicate={submitMeta?.duplicate}
                    prevGiftState={submitMeta?.prevGiftState}
                    ineligibleBy={submitMeta?.ineligibleBy}
                    ineligibleReasons={submitMeta?.ineligibleReasons}
                    clubPromoCount={submitMeta?.clubPromoCount}
                    gift={gift}
                    appUrl={buildAppUrl(submittedPhone)}
                    brandColor={brandColor}
                    address={club.address}
                    healthWarning={!!ageGate?.healthWarning}
                    onClose={() => setShowSuccess(false)}
                    onEvent={track}
                />
            )}
        </>
    );
};

export default LandingPage;
