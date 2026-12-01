import React from 'react';
import { createPortal } from 'react-dom';
import type { LeadGift, GiftStatus, GiftReason, IneligibleBy, IneligibleReason, PrevGiftState } from '../utils/api';
import { HEALTH_WARNING_TEXT } from '../utils/ageGate';
import GiftIcon from './GiftIcon';
import GiftPoster from './GiftPoster';

interface SuccessScreenProps {
    clubName: string;
    brandColor: string;
    /** Логотип и валюта клуба — для постера подарка (тот же вид, что в инвентаре приложения). */
    clubLogo?: string | null;
    currency?: string;
    address: string;
    onClose?: () => void;
    gift?: LeadGift | null;
    appUrl?: string;
    giftStatus?: GiftStatus;
    giftReason?: GiftReason;
    /** Заявка уже была отправлена только что (дедуп 30 минут) — новой строки не создалось. */
    duplicate?: boolean;
    /** Подарок прошлой заявки этой формы ещё не забран (лежит в инвентаре или ждёт регистрации). */
    prevGiftState?: PrevGiftState;
    /** Правило формы, под которое гость не подошёл: «новым для клуба» / «новым в приложении» / «новым для сети». */
    ineligibleBy?: IneligibleBy;
    /** Каких условий клуба не хватило (при ineligibleBy = rule) — без цифр и фактов о номере. */
    ineligibleReasons?: IneligibleReason[];
    /** Сколько миссий клуба открыто в Loot Arena прямо сейчас (0 — не знаем или нет). */
    clubPromoCount?: number;
    /** Форма с энергетиком: под карточкой подарка — надпись о вреде (ageGate.healthWarning). */
    healthWarning?: boolean;
    onEvent?: (type: string, meta?: Record<string, any>) => void;
}

/** Причина «без подарка» гостю — какого условия клуба не хватило, без цифр и фактов о номере (ЕРП 26.10.2026). */
const REASON_TEXT: Record<IneligibleReason, string> = {
    unavailable: 'подарок по этой форме сейчас недоступен',
    base_in: 'подарок — для тех, кто ещё не был в клубе',
    base_out: 'подарок — для гостей, которые уже бывали в клубе',
    base_visited: 'подарок — для тех, кто ещё ни разу не был в клубе',
    visits_min: 'не хватает визитов в клуб',
    visits_max: 'подарок — для тех, кто бывал в клубе реже',
    recent_visit: 'подарок — для тех, кто давно не был в клубе',
    topups_min: 'не хватает пополнений',
    topups_max: 'подарок — для тех, кто пополнял реже',
    topup_sum_min: 'не хватает суммы пополнений',
    topup_sum_max: 'подарок — для тех, кто пополнял на меньшую сумму',
    app_has: 'подарок — для новых пользователей Loot Arena',
    app_none: 'подарок — для тех, у кого уже есть аккаунт Loot Arena',
};
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Устойчивое открытие внешней ссылки.
 *
 * В клубном игровом шелле (встроенный WebView2, UA Chrome/119 + Edg/119.0.0.0)
 * голый `<a target="_blank">` мёртв: default action уходит хосту как запрос нового
 * окна (NewWindowRequested), хост его молча отклоняет — ни перехода, ни ошибки.
 * При этом обычные React-onClick там работают (в телеметрии 294 cta_click).
 *
 * Поэтому открываем окно из JS: результат различим (null = хост отказал), и только
 * при явном отказе уходим в текущую вкладку. Безусловный same-tab делать нельзя:
 * если шелл режет и навигацию, мы снесём экран успеха (это state, не роут) и гость
 * останется без пути назад при уже выданном подарке.
 */
const openExternal = (
    e: React.MouseEvent<HTMLAnchorElement>,
    url: string,
    where: string,
    onEvent?: (type: string, meta?: Record<string, any>) => void,
) => {
    // Ctrl/Cmd/Shift-клик — отдаём браузеру, не угоняем.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    onEvent?.('app_redirect_click', { where });

    // Гасим нативный _blank всегда — иначе при удачном window.open откроется два окна.
    e.preventDefault();

    let w: Window | null = null;
    try {
        // Без 'noopener': с этим флагом window.open по спеке возвращает null даже
        // при успехе — детект отказа сломался бы. Chromium и так рвёт opener для _blank.
        w = window.open(url, '_blank');
    } catch {
        w = null;
    }

    if (w) return;

    // Хост отказал в новом окне — единственный оставшийся путь.
    window.location.assign(url);
};

const APP_STORE_URL = 'https://apps.apple.com/app/id6778439237';
const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=ru.lootarena.app';

/**
 * Магазин приложений по устройству гостя — сразу, без промежуточной страницы.
 *
 * Страницу lootarena.ru/links целиком не даём: там же вход через Telegram и MAX, а такие
 * аккаунты создаются БЕЗ телефона (за 60 дней до 29.09.2026 — 674 штуки, номер у 0).
 * Подарок лид-формы и инвентарь привязаны к номеру, так что в таком аккаунте гость не
 * найдёт ни того, ни другого и решит, что его обманули. Приложения iOS/Android входят по
 * номеру. На компьютере и в клубном шелле (WebView2 на Windows) магазина нет — только веб.
 */
const detectStore = (): { url: string; label: string; where: string } | null => {
    if (typeof navigator === 'undefined') return null;
    const ua = navigator.userAgent || '';
    // iPadOS 13+ представляется маком — выдаёт его только тач.
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    if (isIOS) return { url: APP_STORE_URL, label: 'App Store', where: 'success_store_ios' };
    if (/Android/i.test(ua)) return { url: GOOGLE_PLAY_URL, label: 'Google Play', where: 'success_store_android' };
    return null;
};

const plural = (n: number, one: string, few: string, many: string): string => {
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
};


/**
 * Отложенная активация (ЕРП, 05.10.2026): клуб может открыть подарок лид-формы не сразу, а через
 * N часов после заявки — ключ `activate_after_hours` в `gift.reward_meta`. Подарок при этом
 * ложится в инвентарь сразу (с замком), и экран обязан сказать, когда его можно будет забрать.
 */
const giftDelayHours = (gift: LeadGift | null | undefined): number => {
    const h = Number(gift?.reward_meta?.activate_after_hours);
    return Number.isFinite(h) && h > 0 ? Math.round(h) : 0;
};

/** «3 дня» · «12 часов» · «1 день 6 часов». */
const formatDelay = (hours: number): string => {
    const days = Math.floor(hours / 24);
    const rest = hours % 24;
    return [
        days > 0 ? `${days} ${plural(days, 'день', 'дня', 'дней')}` : '',
        rest > 0 ? `${rest} ${plural(rest, 'час', 'часа', 'часов')}` : '',
    ].filter(Boolean).join(' ');
};

/**
 * Условие «после первого визита» (ЕРП, 30.11.2026): `reward_meta.claim_condition`. Важнее
 * `activate_after_hours`. Возвращает текст обещания или null, если условия нет.
 */
const claimConditionText = (gift: LeadGift | null | undefined): string | null => {
    const cc = gift?.reward_meta?.claim_condition;
    if (!cc || typeof cc !== 'object') return null;
    // Этап 2 (01.12.2026): сервер присылает готовое обещание для любого условия (визит, пополнение, покупка, игра)
    // и свежий порог «Анти-фрода». Старый сервер текста не шлёт — тогда собираем «после визита», как раньше.
    if (typeof cc.text === 'string' && cc.text.trim()) return cc.text.trim();
    const xRaw = Number(cc.min_minutes ?? cc.min_minutes_hint ?? 30);
    const x = Number.isFinite(xRaw) && xRaw > 0 ? Math.round(xRaw) : 30;
    const nRaw = Number(gift?.expires_in_days);
    const n = Number.isFinite(nRaw) && nRaw > 0 ? Math.round(nRaw) : 0;
    const visit = `первого визита не меньше ${x} ${plural(x, 'минуты', 'минут', 'минут')}`;
    const tail = n > 0 ? ` и будет действовать ${n} ${plural(n, 'день', 'дня', 'дней')}` : '';
    const mode = cc.open?.mode;
    if (mode === 'on_check') return `Подарок откроется сразу после ${visit}${tail}`;
    if (mode === 'after_hours') {
        const h = Math.round(Number(cc.open?.hours));
        if (Number.isFinite(h) && h > 0) return `Подарок откроется через ${h} ч после ${visit}${tail}`;
    }
    return `Подарок откроется на следующий день после ${visit}${tail}`;
};

const secondaryBtn = 'flex items-center justify-center gap-2 w-full py-4 rounded-2xl glass-light text-white/60 hover:text-white hover:bg-white/8 active:bg-white/12 active:scale-[0.98] transition-all text-sm font-bold';

const SuccessScreen: React.FC<SuccessScreenProps> = ({ clubName, brandColor, clubLogo = null, currency, address, onClose, gift, appUrl, giftStatus, giftReason, duplicate, prevGiftState, ineligibleBy, ineligibleReasons = [], clubPromoCount, healthWarning, onEvent }) => {
    const mapsUrl = `https://yandex.ru/maps/?text=${encodeURIComponent(address)}`;
    const app = appUrl || 'https://app.lootarena.ru';
    const store = detectStore();

    // Подарок показываем, только если он реально положен этому гостю.
    // «Уже в инвентаре» и «ждёт регистрации» НЕ различаем: разница выдаёт, есть ли у номера
    // аккаунт, а номер в форме может быть чужим. «Зайдите по номеру» верно для обоих.
    const showGift = !!gift && giftStatus !== 'none';
    const claimText = claimConditionText(gift);
    // Промокод: сам код форма не знает и не показывает — он откроется в приложении (открыл = подарок забран).
    const isPromo = String(gift?.reward_type || '').toUpperCase() === 'PROMO_CODE';
    const delayHours = claimText ? 0 : giftDelayHours(gift);
    // Повторная отправка в пределах 30 минут: заявка одна, подарок за неё уже решён.
    const repeatedNow = !!duplicate;
    // Подарок ПРОШЛОЙ заявки этой формы ещё не забран. Бьёт любую причину отказа: гостю,
    // который с первой заявки успел поиграть в клубе, форма отвечала «вы у нас уже играли»,
    // хотя подарок лежал в его инвентаре (фидбек Cyber X 29.09; за 60 дней таких 616 из
    // 2 732 заявок без подарка). Говорим только «не забран» — без суммы и без содержимого.
    const unclaimed = !showGift && prevGiftState === 'unclaimed';
    // Подарок по номеру уже выдавался. Судьбу (потрачен / сгорел) не называем: это факт о
    // человеке, а не о заявке. Без объяснения гость решит, что заявка не прошла, и отправит снова.
    const alreadyGifted = !showGift && !unclaimed && giftReason === 'already_gifted';
    // Гость не подошёл под условие формы. Причину называем по ПРАВИЛУ формы.
    const notEligible = !showGift && !unclaimed && giftReason === 'not_eligible' && !!gift;

    const primary = showGift
        // Подарок с задержкой ещё нельзя забрать — кнопка ведёт посмотреть его, а не «забрать».
        ? { label: delayHours > 0 || claimText ? 'Открыть Loot Arena' : 'Забрать в Loot Arena', where: 'success_app' }
        : unclaimed
            ? { label: 'Забрать подарок', where: 'success_app_unclaimed' }
            : { label: 'Открыть Loot Arena', where: 'success_app_nogift' };

    // Без подарка гость всё равно получает дорогу в приложение (просьба клуба): миссии клуба
    // — факт о КЛУБЕ, называть можно; про его инвентарь — только «загляните».
    const promoCount = Math.max(0, clubPromoCount || 0);
    const promoCard = (
        <div className="glass rounded-[24px] p-5 mb-5 flex items-start gap-4 text-left">
            <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0"
                style={{ backgroundColor: `${brandColor}18` }}
            >
                🎮
            </div>
            <div className="min-w-0">
                <div className="text-base font-black text-white leading-snug">
                    {promoCount > 0
                        ? <>В Loot Arena у клуба {promoCount} {plural(promoCount, 'миссия', 'миссии', 'миссий')} с наградами</>
                        : <>Loot Arena — награды за игру в клубах</>}
                </div>
                {/* «Может, уже выполнены» — не выдумка: движок миссий засчитывает визиты в окне
                    миссии задним числом, как только гость войдёт по номеру и привяжется к клубу.
                    Про инвентарь при new_app молчим — основной текст уже зовёт туда. */}
                <div className="text-sm text-white/45 mt-1 leading-relaxed">
                    Зайдите в кабинет по номеру из заявки и проверьте — может, какие-то миссии у вас уже выполнены.
                    {ineligibleBy !== 'new_app' && <> Загляните в инвентарь — награды клубов лежат там.</>}
                </div>
            </div>
        </div>
    );

    const overlay = (
        // Прокручиваемый оверлей: на невысоких экранах контент выше вьюпорта —
        // overflow-y-auto + min-h-full позволяют доскроллить до нижних кнопок, иначе они уезжают за край.
        <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain animate-fade-in" style={{ backgroundColor: 'var(--brand-scrim-cut)' }}>
            <div className="min-h-full flex items-center justify-center p-6">

                <div className="relative max-w-md w-full animate-scale-in">
                {/* Иконка — когда подарка-постера нет (подарок показывает сам постер ниже). */}
                {!showGift && <div className="flex justify-center mb-8">
                    <div className="relative">
                        <div
                            className="w-28 h-28 rounded-full flex items-center justify-center animate-float text-5xl"
                            style={{ backgroundColor: `${brandColor}12` }}
                        >
                            {showGift ? (
                                <span>{gift!.reward_icon || <GiftIcon className="w-14 h-14" color={brandColor} />}</span>
                            ) : unclaimed ? (
                                <GiftIcon className="w-14 h-14" color={brandColor} />
                            ) : (
                                <svg className="w-14 h-14" style={{ color: brandColor }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            )}
                        </div>
                    </div>
                </div>}

                {showGift ? (
                    <>
                        {/* При повторной отправке в пределах 30 минут заявка НЕ создаётся заново —
                            говорим об этом прямо, иначе экран выглядит как второй подарок. */}
                        <div className="text-center mb-8">
                            <h2 className="text-3xl font-black text-white mb-4">
                                {repeatedNow ? 'Заявка уже принята!' : 'Подарок ваш!'}
                            </h2>
                            <p className="text-lg text-white/45 leading-relaxed">
                                {repeatedNow ? (
                                    <>Вы отправили её только что — второй раз подарок не выдаётся. Он уже закреплён за вашим номером в <span className="text-white font-bold">Loot Arena</span>.</>
                                ) : (
                                    claimText ? (
                                        <>{claimText}.<br />Проверить можно в приложении <span className="text-white font-bold">Loot Arena</span> — кнопка «Проверить» у подарка.</>
                                    ) : delayHours > 0 ? (
                                        <>Зайдите в <span className="text-white font-bold">Loot Arena</span> по номеру из заявки — подарок уже будет в инвентаре, а забрать его можно через <span className="text-white font-bold">{formatDelay(delayHours)}</span> после заявки.</>
                                    ) : isPromo ? (
                                        <>Зайдите в <span className="text-white font-bold">Loot Arena</span> по номеру из заявки — промокод будет ждать в инвентаре, там же откроете код.</>
                                    ) : (
                                        <>Зайдите в <span className="text-white font-bold">Loot Arena</span> по номеру из заявки — подарок будет ждать в инвентаре.</>
                                    )
                                )}
                            </p>
                        </div>

                        {/* Подарок — постер 2.0, как его увидит гость в инвентаре приложения. */}
                        <GiftPoster
                            className="mb-5"
                            gift={gift!}
                            clubName={clubName}
                            clubLogo={clubLogo}
                            accent={brandColor}
                            currency={currency}
                            hint={delayHours > 0
                                ? `Откроется через ${formatDelay(delayHours)}${gift!.expires_in_days ? `, потом действует ${gift!.expires_in_days} дн.` : ''}`
                                : null}
                        />
                        {/* Подробности уже показанной рекламы: надпись обычного размера, без подгонки под 7% —
                            по правилу 7% она стоит в карточке предложения (как окно миссии в приложении). */}
                        {healthWarning && (
                            <p lang="ru" className="text-[13px] leading-snug text-white/60 text-left -mt-2 mb-5 px-1" style={{ hyphens: 'auto', WebkitHyphens: 'auto' }}>
                                {HEALTH_WARNING_TEXT}
                            </p>
                        )}
                    </>
                ) : unclaimed ? (
                    <>
                        {/* Подарок прошлой заявки ждёт гостя: лежит в инвентаре или материализуется
                            при регистрации по номеру (у брони нет срока до регистрации). */}
                        <div className="text-center mb-8">
                            <h2 className="text-3xl font-black text-white mb-4">
                                {repeatedNow ? 'Заявка уже принята!' : 'Подарок уже ждёт вас!'}
                            </h2>
                            <p className="text-lg text-white/45 leading-relaxed">
                                Вы уже оставляли заявку по этой акции, и подарок за неё ещё не забран. Второй раз он не начисляется —
                                зайдите в <span className="text-white font-bold">Loot Arena</span> по номеру из заявки и заберите первый.
                            </p>
                        </div>
                    </>
                ) : alreadyGifted ? (
                    <>
                        <div className="text-center mb-6">
                            <h2 className="text-3xl font-black text-white mb-4">
                                {repeatedNow ? 'Заявка уже принята!' : 'Заявка принята!'}
                            </h2>
                            <p className="text-lg text-white/45 leading-relaxed">
                                Подарок по этой акции выдаётся один раз на номер, и на ваш номер он уже начислялся.
                                Ждём вас в <span className="text-white font-bold">{clubName}</span>!
                            </p>
                        </div>
                        {promoCard}
                    </>
                ) : notEligible ? (
                    <>
                        <div className="text-center mb-6">
                            <h2 className="text-3xl font-black text-white mb-4">
                                {repeatedNow ? 'Заявка уже принята!' : 'Заявка принята!'}
                            </h2>
                            <p className="text-lg text-white/45 leading-relaxed">
                                {ineligibleBy === 'new_club' ? (
                                    <>Этот подарок — для тех, кто ещё не был в <span className="text-white font-bold">{clubName}</span>, поэтому за эту заявку он не начисляется. Мы свяжемся с вами!</>
                                ) : ineligibleBy === 'new_network' ? (
                                    <>Этот подарок — для тех, кто ещё не был в клубах сети, поэтому за эту заявку он не начисляется.
                                        Мы свяжемся с вами, ждём в <span className="text-white font-bold">{clubName}</span>!</>
                                ) : ineligibleBy === 'rule' ? (
                                    // Своё условие клуба: какого условия не хватило — обезличенно, без цифр и дат
                                    // (решение владельца 26.10.2026). Старый сервер без причин — общий текст.
                                    ineligibleReasons.length > 0 ? (
                                        <>За эту заявку подарок не начисляется:
                                            <span className="block mt-2 text-white/70">
                                                {ineligibleReasons.map(r => <span key={r} className="block">· {capitalize(REASON_TEXT[r])}</span>)}
                                            </span>
                                            <span className="block mt-2">Мы свяжемся с вами, ждём в <span className="text-white font-bold">{clubName}</span>!</span></>
                                    ) : (
                                        <>Этот подарок клуб приготовил для другой группы гостей, поэтому за эту заявку он не начисляется.
                                            Мы свяжемся с вами, ждём в <span className="text-white font-bold">{clubName}</span>!</>
                                    )
                                ) : ineligibleBy === 'new_app' ? (
                                    // Аккаунт у гостя есть — это и так следует из отказа по правилу формы,
                                    // поэтому звать «в свой аккаунт» можно, ничего нового о номере не раскрывая.
                                    <>Этот подарок — для новых пользователей <span className="text-white font-bold">Loot Arena</span>, поэтому за эту заявку он не начисляется.
                                        Загляните в свой аккаунт Loot Arena и проверьте инвентарь!</>
                                ) : (
                                    <>Этот подарок положен только новым гостям, поэтому за эту заявку он не начисляется.
                                        Мы свяжемся с вами, ждём в <span className="text-white font-bold">{clubName}</span>!</>
                                )}
                            </p>
                        </div>
                        {promoCard}
                    </>
                ) : (
                    <>
                        {/* Записаны (форма без подарка) */}
                        <div className="text-center mb-6">
                            <h2 className="text-3xl font-black text-white mb-4">
                                {repeatedNow ? 'Заявка уже принята!' : 'Вы записаны!'}
                            </h2>
                            <p className="text-lg text-white/45 leading-relaxed">
                                {repeatedNow
                                    ? <>Вы отправили её только что — повторно ничего заполнять не нужно.<br /></>
                                    : <>Мы свяжемся с вами в ближайшее время.<br /></>}
                                Ждём вас в <span className="text-white font-bold">{clubName}</span>!
                            </p>
                        </div>
                        {promoCard}
                    </>
                )}

                {/* В приложение — веб-версия с уже подставленным номером: до 21.08.2026, пока номер
                    не подставлялся, треть гостей с забронированным подарком отваливалась до SMS.
                    href оставлен для семантики и ПКМ «копировать адрес», открытие — через openExternal. */}
                <a
                    href={app}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternal(e, app, primary.where, onEvent)}
                    className="flex items-center justify-center gap-2.5 w-full py-4 rounded-2xl text-black font-black text-base mb-3 transition-transform hover:scale-[1.02] active:scale-[0.97]"
                    style={{ backgroundColor: brandColor }}
                >
                    {primary.label}
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                    </svg>
                </a>

                {/* Магазин приложений (только на телефоне) + маршрут */}
                <div className={store ? 'grid grid-cols-2 gap-3 mb-3' : 'mb-3'}>
                    {store && (
                        <a
                            href={store.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternal(e, store.url, store.where, onEvent)}
                            className={secondaryBtn}
                        >
                            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                            </svg>
                            {store.label}
                        </a>
                    )}
                    <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternal(e, mapsUrl, 'success_maps', onEvent)}
                        className={secondaryBtn}
                    >
                        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        {store ? 'Маршрут' : 'Построить маршрут'}
                    </a>
                </div>
                {store && (
                    // Подарок и инвентарь привязаны к номеру: вход по другому номеру — пустой аккаунт.
                    <p className="text-xs text-white/30 text-center mb-2">
                        Приложение Loot Arena — входите по номеру из заявки
                    </p>
                )}

                    {/* Назад */}
                    {onClose && (
                        <button
                            onClick={onClose}
                            className="w-full py-3 text-sm text-white/25 hover:text-white/50 active:text-white/70 transition-colors"
                        >
                            Вернуться
                        </button>
                    )}
                </div>
            </div>
        </div>
    );

    // Рендерим в body через портал — так fixed-оверлей всегда привязан к вьюпорту
    // и не может оказаться «заперт» внутри трансформированного/позиционированного родителя.
    return typeof document !== 'undefined' ? createPortal(overlay, document.body) : overlay;
};

export default SuccessScreen;
