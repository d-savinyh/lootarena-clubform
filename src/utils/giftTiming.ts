import type { LeadGift } from './api';

/**
 * Когда подарок лид-формы можно забрать — одна формулировка для страницы до заявки (карточка подарка)
 * и экрана «Заявка принята». До 03.12.2026 условие показывал только экран успеха: гость видел
 * «3 часа в подарок» без слова о визите и узнавал про него уже после заявки.
 */

export const plural = (n: number, one: string, few: string, many: string): string => {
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
export const giftDelayHours = (gift: LeadGift | null | undefined): number => {
    const h = Number(gift?.reward_meta?.activate_after_hours);
    return Number.isFinite(h) && h > 0 ? Math.round(h) : 0;
};

/** «3 дня» · «12 часов» · «1 день 6 часов». */
export const formatDelay = (hours: number): string => {
    const days = Math.floor(hours / 24);
    const rest = hours % 24;
    return [
        days > 0 ? `${days} ${plural(days, 'день', 'дня', 'дней')}` : '',
        rest > 0 ? `${rest} ${plural(rest, 'час', 'часа', 'часов')}` : '',
    ].filter(Boolean).join(' ');
};

const validDays = (gift: LeadGift | null | undefined): number => {
    const n = Number(gift?.expires_in_days);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

/**
 * Условие «после первого визита» (ЕРП, 30.11.2026): `reward_meta.claim_condition`. Важнее
 * `activate_after_hours`. Готовую фразу отдаёт сервер (`claim_condition.text`, `get_landing`) —
 * она считает порог «как в Анти-фроде» по клубу сейчас; своя сборка — запасная, если поля нет.
 * Возвращает текст обещания или null, если условия нет.
 */
export const claimConditionText = (gift: LeadGift | null | undefined): string | null => {
    const cc = gift?.reward_meta?.claim_condition;
    if (!cc || typeof cc !== 'object') return null;
    const server = typeof cc.text === 'string' ? cc.text.trim().replace(/\.$/, '') : '';
    if (server) return server;
    const xRaw = Number(cc.min_minutes ?? cc.min_minutes_hint ?? 30);
    const x = Number.isFinite(xRaw) && xRaw > 0 ? Math.round(xRaw) : 30;
    const n = validDays(gift);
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

/** «Откроется через 3 дня, потом действует 14 дн.» — подарок «Позже»; null, если задержки нет. */
export const giftDelayText = (gift: LeadGift | null | undefined): string | null => {
    const h = giftDelayHours(gift);
    if (h <= 0) return null;
    const n = validDays(gift);
    return `Откроется через ${formatDelay(h)}${n > 0 ? `, потом действует ${n} дн.` : ''}`;
};

/** Подарок нельзя забрать сразу (после визита или «Позже») — наклейка «действует N дн.» врёт: срок идёт с открытия. */
export const giftOpensLater = (gift: LeadGift | null | undefined): boolean =>
    !!claimConditionText(gift) || giftDelayHours(gift) > 0;

/** Подпись под карточкой подарка: условие визита, иначе задержка «Позже», иначе null. */
export const giftTimingHint = (gift: LeadGift | null | undefined): string | null =>
    claimConditionText(gift) ?? giftDelayText(gift);
