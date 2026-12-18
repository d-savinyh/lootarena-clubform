import React from 'react';
import type { LeadGift } from '../utils/api';
import { giftOpensLater } from '../utils/giftTiming';
import './GiftPoster.css';

/**
 * Подарок формы — постер 2.0 (тот же вид, что подарок в приложении Loot Arena: App2GiftPoster). Гость оставляет заявку
 * и потом находит этот подарок в инвентаре приложения — карточка должна выглядеть одинаково.
 *
 * Чего у формы нет по сравнению с приложением: «Стиля клуба» (цвет света, узор) — свет берётся из цвета формы;
 * фото товара-подарка — вместо фото предмет из набора наград и название товара в плитке.
 */
type Kind = 'amount' | 'name';

const CURRENCY_SIGN: Record<string, string> = { RUB: '₽', KZT: '₸', BYN: 'Br', UZS: 'сум', KGS: 'сом' };

/** «500 бонусов» → { 500, бонусов }; «1 500 ₽» → { 1 500, ₽ }. Не сумма — null. */
const splitAmount = (title: string): { value: string; unit: string } | null => {
    const m = /^\+?\s*([\d\s  ]*\d)\s*(\S.*)$/.exec(title.trim());
    return m ? { value: m[1].replace(/[  ]/g, ' ').trim(), unit: m[2] } : null;
};

/** Мини-игра бонусами или деньгами: наибольший приз из пула — в плитке «до 500 Б» (сама подпись — `reward_text`:
 *  «от 50 до 500 бонусов», «до 500 бонусов» или своё название клуба). 12.12.2026, «Сектор», п.5 запроса №1160. */
const randomTopOf = (gift: LeadGift, currency?: string): { value: string; unit: string; prefix?: string } | null => {
    const pool = (gift.reward_meta?.random as { pool?: Array<{ amount?: unknown; reward_type?: unknown }> } | undefined)?.pool;
    if (!Array.isArray(pool) || !pool.length) return null;
    const type = pool[0]?.reward_type;
    if (type !== 'BONUSES' && type !== 'MONEY') return null;
    const amounts = pool.map((x) => (x?.reward_type === type ? Number(x?.amount) : NaN));
    if (amounts.some((a) => !Number.isFinite(a) || a <= 0)) return null;
    const max = Math.max(...amounts);
    const unit = type === 'MONEY' ? (CURRENCY_SIGN[currency || 'RUB'] || '₽') : 'Б';
    return { value: max.toLocaleString('ru-RU'), unit, ...(Math.min(...amounts) < max ? { prefix: 'до' } : {}) };
};

export const giftAmountOf = (gift: LeadGift, currency?: string): { value: string; unit: string; prefix?: string } | null => {
    const type = String(gift.reward_type || '').toUpperCase();
    if (type === 'RANDOM') return randomTopOf(gift, currency);
    if (type !== 'BONUSES' && type !== 'MONEY') return null;
    const bonus = Number(gift.reward_meta?.bonus_amount);
    // Бонусы в приложении — «Б» (как на постере подарка в инвентаре).
    if (type === 'BONUSES' && Number.isFinite(bonus) && bonus > 0) return { value: bonus.toLocaleString('ru-RU'), unit: 'Б' };
    const parsed = gift.reward_text ? splitAmount(gift.reward_text) : null;
    if (!parsed) return null;
    if (type === 'BONUSES' && /^бонус/i.test(parsed.unit)) return { value: parsed.value, unit: 'Б' };
    if (type === 'MONEY' && /^(руб|₽)/i.test(parsed.unit)) return { value: parsed.value, unit: CURRENCY_SIGN[currency || 'RUB'] || '₽' };
    return parsed;
};

/**
 * Предмет награды — вырезанный 3D-арт из набора наград приложения (lootarena-app public/brand/series/cut, те же
 * файлы, что на постерах подарков): бонусы — капсула, деньги — свой арт, кейс — сундук, остальное — подарочный бокс.
 */
const CASE_RE = /(кейс|case|сундук|контейнер|loot\s*box|pack|пак\b)/i;
/** Своя картинка подарка (ЕРП, место `leadform_gift`) — только файл нашего S3. */
const GIFT_IMG_RE = /^https:\/\/s3\.lootarena\.ru\/[A-Za-z0-9/_.%-]+\.(webp|jpe?g|png)$/i;
export const giftArtOf = (gift: LeadGift): string => {
    const type = String(gift.reward_type || '').toUpperCase();
    const k = type === 'BONUSES' ? 'bonus' : type === 'MONEY' ? 'money'
        : type === 'ROLL' || type === 'RANDOM' || CASE_RE.test(gift.reward_text || '') ? 'case-closed' : 'product';
    return `/brand/series/cut/reward-${k}.webp`;
};

/** Значок подарка в плитке: клуб выбирает его в ЕРП из набора, в данных — эмодзи (его же показывает приложение).
 *  На странице рисуем линией в цвет плитки, а не эмодзи: эмодзи на цветной плитке выглядел чужим (п.5). */
const GIFT_GLYPHS: Record<string, string> = {
    '🎁': 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0',
    '💰': 'M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6',
    '💵': 'M3 6h18v12H3zM12 9a3 3 0 100 6 3 3 0 000-6zM6 9v.01M18 15v.01',
    '⭐': 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
    '💎': 'M6 3h12l3 6-9 12L3 9zM3 9h18M9 3l3 18M15 3l-3 18',
    '🔥': 'M12 3c1 3 5 5 5 10a5 5 0 01-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z',
    '🎮': 'M7 8h10a4 4 0 014 4v2a3 3 0 01-5.4 1.8L14.5 14h-5l-1.1 1.8A3 3 0 013 14v-2a4 4 0 014-4zM8 10.5v3M6.5 12h3M15.5 11v.01M17.5 13v.01',
    '☕': 'M4 8h13v5a6 6 0 01-6 6h-1a6 6 0 01-6-6zM17 9h1.5a2.5 2.5 0 010 5H17M8 3v2M12 3v2',
    '⏰': 'M12 7v5l3 2M12 21a8 8 0 100-16 8 8 0 000 16zM4 4l3 2M20 4l-3 2',
    '🖥️': 'M3 4h18v12H3zM8 20h8M12 16v4',
    '🍕': 'M12 3l9 16a20 20 0 01-18 0zM9 12v.01M13 15v.01M12 9v.01',
    '🛍️': 'M5 8h14l-1 12H6zM9 8V6a3 3 0 016 0v2',
    '🎲': 'M4 4h16v16H4zM8.5 8.5v.01M15.5 8.5v.01M12 12v.01M8.5 15.5v.01M15.5 15.5v.01',
    '🎟️': 'M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4zM14 7v10',
    '⚡': 'M13 3L5 13h6l-1 8 8-10h-6z',
};
const GiftGlyph: React.FC<{ icon: string }> = ({ icon }) => (
    <svg className="cf-gp-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={GIFT_GLYPHS[icon] || GIFT_GLYPHS['🎁']} />
    </svg>
);

/** Кегль суммы в плитке по длине числа: «500» — крупно, «10 000» — мельче, иначе цифры вылезали за плитку
 *  и знак «Б» уходил под предмет награды («Сектор», 18.12.2026: подарок «до 10 000 Б»). */
const fitClass = (shown: string): string => {
    const n = shown.length;
    return n <= 4 ? '' : n === 5 ? ' fit-m' : n <= 7 ? ' fit-l' : ' fit-xl';
};

export const giftTitleOf = (gift: LeadGift): string =>
    gift.reward_text || (gift.reward_meta?.bonus_amount ? `${gift.reward_meta.bonus_amount} бонусов` : 'Подарок');

interface Props {
    gift: LeadGift;
    clubName: string;
    clubLogo?: string | null;
    /** Цвет клуба из настроек формы — свет за персонажем и плитка подарка. */
    accent: string;
    currency?: string;
    /** Сетевая форма до выбора филиала: номинал у филиалов разный — суммы не обещаем. */
    unknown?: boolean;
    /** Пояснение под названием («Выберите клуб — покажем ваш подарок», «откроется через …»). */
    hint?: string | null;
    className?: string;
}

const GiftPoster: React.FC<Props> = ({ gift, clubName, clubLogo, accent, currency, unknown = false, hint, className }) => {
    const amount = unknown ? null : giftAmountOf(gift, currency);
    const kind: Kind = amount ? 'amount' : 'name';
    const type = String(gift.reward_type || '').toUpperCase();
    const title = giftTitleOf(gift);
    const ownArt = typeof gift.image === 'string' && GIFT_IMG_RE.test(gift.image) ? gift.image : null;
    // Файл на S3 удалили или он не загрузился — предмет набора вместо пустого места.
    const [ownArtFailed, setOwnArtFailed] = React.useState(false);
    const artOk = !!ownArt && !ownArtFailed;
    // Название — что за подарок: у суммы «Бонусы клуба» / «Деньги на счёт клуба», у остального — сама награда.
    // Мини-игра — всегда подпись клуба («от 50 до 500 бонусов», «до 500 бонусов» или своё название).
    const name = unknown ? 'Зависит от клуба'
        : type === 'RANDOM' ? title
        : kind === 'amount' ? (type === 'MONEY' ? 'Деньги на счёт клуба' : 'Бонусы клуба') : title;
    const days = Number(gift.expires_in_days);
    // Подарок «после визита» / «Позже»: срок идёт с открытия, а не с заявки — наклейку не ставим, срок в подписи.
    const when = Number.isFinite(days) && days > 0 && !giftOpensLater(gift) ? `действует ${days} дн.` : null;
    return (
        // data-ad-area: карточка подарка — часть рекламы, по ней считается площадь надписи о вреде энергетиков.
        <div data-ad-area="gift" className={`cf-gp surface-always-dark animate-fade-in${className ? ` ${className}` : ''}`} style={{ '--club': accent } as React.CSSProperties}>
            <span className="cf-gp-glow" aria-hidden="true" />
            {/* 18.12.2026 «Сектор» п.5: своя картинка подарка из ЕРП (только наш S3) — вместо предмета набора. */}
            <img className={`cf-gp-art${artOk ? ' is-own' : ''}`} src={artOk ? ownArt! : giftArtOf(gift)} alt="" draggable={false}
                {...(artOk ? { decoding: 'async' as const, onError: () => setOwnArtFailed(true) } : {})} />
            <span className="cf-gp-plate" aria-hidden="true">
                <span className="cf-gp-tile" />
                {amount ? (
                    amount.prefix ? (
                        <b className={`cf-gp-count is-upto${fitClass(amount.value)}`}><em>{amount.prefix}</em><span>{amount.value}</span><small>{amount.unit}</small></b>
                    ) : (
                        <b className={`cf-gp-count${amount.unit.length > 3 ? ' is-long' : ''}${fitClass(`+${amount.value}`)}`}><span>+{amount.value}</span><small>{amount.unit}</small></b>
                    )
                ) : unknown ? (
                    <b className="cf-gp-word">?</b>
                ) : gift.reward_icon ? (
                    <GiftGlyph icon={gift.reward_icon} />
                ) : (
                    <b className="cf-gp-word is-name">{title}</b>
                )}
            </span>
            {when && !unknown && <span className="cf-gp-when">{when}</span>}
            <span className="cf-gp-body">
                <span className="cf-gp-club">
                    <span className="cf-gp-logo">{clubLogo ? <img src={clubLogo} alt="" /> : clubName.slice(0, 1)}</span>
                    <span>Подарок за заявку · {clubName}</span>
                </span>
                <b className="cf-gp-title">{name}</b>
                {hint && <span className="cf-gp-hint">{hint}</span>}
            </span>
        </div>
    );
};

export default GiftPoster;
