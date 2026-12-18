import React from 'react';
import HealthWarning from './HealthWarning';
import GiftIcon from './GiftIcon';
import RichText from './RichText';
import type { GiftIconMode, OfferTextAlign, OfferTextSize } from '../utils/page';
import { keepNumbers, titleSizeFor } from '../utils/typo';
import { onAccent } from '../utils/onAccent';

interface OfferCardProps {
    title: string;
    description: string;
    terms?: string;
    badge?: string;
    brandColor: string;
    /** Десктопный стиль — крупная типографика */
    isDesktop?: boolean;
    /** В акции энергетик: надпись о вреде на 7,5% площади рекламы (ageGate.healthWarning). */
    healthWarning?: boolean;
    /** Пересчитать кегль надписи, когда меняется реклама (выбран другой филиал — другой подарок). */
    warningFitKey?: string;
    /** Значок подарка над заголовком: крупный (по умолчанию) / маленький на плашке / без значка (настройка «Вида страницы»). */
    giftIcon?: GiftIconMode;
    /** Размер текста оффера (заголовок и описание): обычный / крупный. */
    textSize?: OfferTextSize;
    /** Выравнивание текста оффера: слева / по центру. */
    textAlign?: OfferTextAlign;
    /** Новая шапка «Вида страницы» (07.12.2026): заголовок крупнее и плотнее, описание мельче. Без темы — прежний вид. */
    pageMode?: boolean;
}

const OfferCard: React.FC<OfferCardProps> = ({ title, description, terms, badge, brandColor, isDesktop, healthWarning, warningFitKey, giftIcon = 'big', textSize = 'm', textAlign = 'left', pageMode = false }) => {
    const big = textSize === 'l';
    const center = textAlign === 'center';
    // Шапка страницы: кегль заголовка зависит и от его длины («Сектор» 18.12.2026: заголовок в 75 знаков шёл
    // восемью строками по 34 px и выталкивал форму со всего первого экрана).
    const pageTitlePx = pageMode ? titleSizeFor(title, isDesktop ? (big ? 48 : 42) : (big ? 40 : 34)) : 0;
    const titleCls = pageMode
        ? 'leading-[1.06] tracking-[-0.02em] mb-2.5'
        : (isDesktop ? (big ? 'text-4xl' : 'text-3xl') : (big ? 'text-3xl' : 'text-2xl')) + ' leading-tight mb-3';
    const descCls = pageMode
        ? (isDesktop ? (big ? 'text-[1.0625rem] mb-5' : 'text-[0.9375rem] mb-5') : (big ? 'text-base mb-4' : 'text-sm mb-4')) + ' leading-snug'
        : (isDesktop ? (big ? 'text-xl mb-6' : 'text-lg mb-6') : (big ? 'text-lg mb-4' : 'text-base mb-4')) + ' leading-relaxed';
    return (
        <div className="relative animate-slide-up-delay-1">

            {/* Карточка. data-ad-area — площадь рекламы для надписи о вреде энергетиков (HealthWarning). */}
            <div data-ad-area="offer" className={`relative glass rounded-[28px] overflow-hidden ${isDesktop ? 'p-8' : 'p-6'}`}>

                <div className={`relative${center ? ' text-center' : ''}`}>
                    {/* Бейдж. Пометок «18+» и «0%» нет по решению 15.10.2026 (specs/content-policy.md) */}
                    {badge && (
                        <div className={`flex flex-wrap items-center gap-1.5 mb-5${center ? ' justify-center' : ''}`}>
                            {badge && (
                                // Длинная плашка уходит в две строки: скругление как у плашки, а не «пилюля»-овал; цвет текста —
                                // по яркости цвета клуба (чёрный на тёмно-синем не читался).
                                <span
                                    className="inline-flex items-center gap-1.5 max-w-full px-3.5 py-1.5 rounded-[14px] text-xs leading-tight font-bold uppercase tracking-wider text-left text-balance [overflow-wrap:anywhere]"
                                    style={{ backgroundColor: brandColor, color: onAccent(brandColor) }}
                                >
                                    {giftIcon === 'badge' && <GiftIcon className="w-3.5 h-3.5 -ml-0.5 shrink-0" />}
                                    {keepNumbers(badge)}
                                </span>
                            )}
                        </div>
                    )}

                    {/* Иконка подарка: крупная над заголовком; «на плашке» — маленькая в бейдже выше; «без значка» — нет. */}
                    {giftIcon === 'big' && (
                    <div className={`mb-5 animate-float ${isDesktop ? '' : ''}`}>
                        <div
                            className={`${isDesktop ? 'w-20 h-20' : 'w-16 h-16'} rounded-2xl flex items-center justify-center${center ? ' mx-auto' : ''}`}
                            style={{ backgroundColor: `${brandColor}12` }}
                        >
                            <svg
                                className={`${isDesktop ? 'w-10 h-10' : 'w-8 h-8'}`}
                                style={{ color: brandColor }}
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={1.5}
                            >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M21 11.25v8.25a1.5 1.5 0 01-1.5 1.5H5.25a1.5 1.5 0 01-1.5-1.5v-8.25M12 4.875A2.625 2.625 0 109.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1114.625 7.5H12m0 0V21m-8.625-9.75h18c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                            </svg>
                        </div>
                    </div>
                    )}

                    {/* Заголовок */}
                    <h2 className={`font-black text-white text-balance [overflow-wrap:anywhere] ${titleCls}`} style={pageMode ? { fontSize: pageTitlePx } : undefined}>
                        {keepNumbers(title)}
                    </h2>

                    {/* Описание */}
                    {/* Абзацы, переносы и списки — как клуб набрал в ЕРП (раньше HTML схлопывал их в одну строку). */}
                    {description && (
                        <RichText text={keepNumbers(description)} center={center} className={`text-white/50 [overflow-wrap:anywhere] ${descCls}`} />
                    )}

                    {/* Условия */}
                    {terms && (
                        <div className={`flex items-start gap-2.5 pt-5 border-t border-white/5${center ? ' justify-center text-left' : ''}`}>
                            <svg className="w-4 h-4 text-white/25 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <RichText text={keepNumbers(terms)} className="text-xs text-white/25 leading-relaxed [overflow-wrap:anywhere]" style={{ gap: '0.4em' }} />
                        </div>
                    )}

                    {/* Надпись о вреде энергетиков — в самой карточке, кегль по замеру площади */}
                    {healthWarning && <HealthWarning fitKey={warningFitKey} />}
                </div>
            </div>
        </div>
    );
};

export default OfferCard;
