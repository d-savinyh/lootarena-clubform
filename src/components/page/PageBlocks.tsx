import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { lazyRetry } from '../../utils/recovery';
import type { HallSeat, LandingPageDesign, PageClub, PageHall, PageTheme, PageZoneSpecs } from '../../utils/page';
import { compactPrices, formatMinutes, formatMoney, freshnessLabel, summarizePrices } from '../../utils/page';
import type { CompactPrice } from '../../utils/page';
import type { SocialKind, SocialLink } from '../../utils/socialLinks';

type Track = (type: string, meta?: Record<string, unknown>) => void;

// Схема зала — отдельный чанк: грузится, только когда блок почти на экране (первый экран страницы не тяжелеет).
// lazyRetry: недоехавший чанк — повтор и перезагрузка, а не сломанный блок до конца визита.
const HallScheme = lazyRetry(() => import('./HallScheme'));

/** Монтирует детей, когда блок подошёл к экрану (запас 300 px); место под схему держит высоту, чтобы страница не прыгала. */
const WhenNear: React.FC<{ minHeight: number; children: React.ReactNode }> = ({ minHeight, children }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
    useEffect(() => {
        const el = ref.current;
        if (!el || near) return;
        const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '300px' });
        io.observe(el);
        return () => io.disconnect();
    }, [near]);
    return <div ref={ref} style={{ minHeight: near ? undefined : minHeight }}>{near && <Suspense fallback={<div style={{ minHeight }} />}>{children}</Suspense>}</div>;
};

// ─── Свободно сейчас ──────────────────────────────────────────────────────────
// Те же цифры, что «Сейчас в клубе» в приложении (fn_app_club_load), и тот же вид, что окно зоны приложения 2.0
// (App2ZoneSheet): крупное число «свободно из N» и полоса мест-плиток. Зелёный = свободно — во всех темах.
const seatSize = (total: number) => (total <= 24 ? 18 : total <= 48 ? 14 : 10);

const SeatStrip: React.FC<{ free: number; total: number; label: string }> = ({ free, total, label }) => (
    <span className="lf-seats" role="img" aria-label={label} style={{ '--seat': `${seatSize(total)}px` } as React.CSSProperties}>
        {Array.from({ length: Math.max(0, Math.min(total, 96)) }, (_, i) => (
            <span key={i} className={`lf-seat${i < free ? ' is-free' : ''}`} />
        ))}
    </span>
);

// Железо — строками с иконками (21.12.2026, «Сектор»: «к железу иконки, чтобы атмосфернее»). Иконки — контуром,
// цветом подписи; порядок как в specsLine: видеокарта первой — её гость ищет.
const SPEC_ICONS: Record<'gpu' | 'cpu' | 'ram' | 'monitor', React.ReactNode> = {
    gpu: <><rect x="2" y="7" width="20" height="10" rx="2" /><circle cx="9" cy="12" r="2.5" /><circle cx="16" cy="12" r="2.5" /><path d="M5 17v3M2 9H1" /></>,
    cpu: <><rect x="6" y="6" width="12" height="12" rx="2" /><rect x="9.5" y="9.5" width="5" height="5" rx="1" /><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" /></>,
    ram: <><rect x="2" y="7" width="20" height="9" rx="1.5" /><path d="M6 10v3M10 10v3M14 10v3M18 10v3M5 16v2M9 16v2M15 16v2M19 16v2" /></>,
    monitor: <><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></>,
};
const SPEC_ROWS: { key: keyof typeof SPEC_ICONS; label: string }[] = [
    { key: 'gpu', label: 'Видеокарта' }, { key: 'cpu', label: 'Процессор' }, { key: 'ram', label: 'Память' }, { key: 'monitor', label: 'Монитор' },
];

const SpecIcon: React.FC<{ k: keyof typeof SPEC_ICONS; size?: number }> = ({ k, size = 16 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
        {SPEC_ICONS[k]}
    </svg>
);

/** Железо зоны: видеокарта, процессор, память, монитор — строками с иконками (23.11.2026, иконки — 21.12.2026). */
const ZoneSpecs: React.FC<{ specs?: PageZoneSpecs | null; big?: boolean }> = ({ specs, big }) => {
    const rows = SPEC_ROWS.filter((r) => specs?.[r.key]);
    if (!rows.length && !specs?.note) return null;
    return (
        <div className={big ? undefined : 'lf-label'} style={{ display: 'flex', flexDirection: 'column', gap: big ? 10 : 5, overflowWrap: 'anywhere' }}>
            {rows.map((r) => (
                <div key={r.key} style={{ display: 'flex', alignItems: 'center', gap: big ? 12 : 8, minWidth: 0 }}>
                    {big ? (
                        <span className="lf-spec-ic"><SpecIcon k={r.key} size={20} /></span>
                    ) : <SpecIcon k={r.key} size={15} />}
                    {big ? (
                        <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                            <span className="lf-label">{r.label}</span>
                            <span style={{ fontSize: 15, fontWeight: 600 }}>{specs?.[r.key]}</span>
                        </span>
                    ) : <span style={{ minWidth: 0 }}>{specs?.[r.key]}</span>}
                </div>
            ))}
            {specs?.note && <span className={big ? 'lf-label' : undefined}>{specs.note}</span>}
        </div>
    );
};

/** Карточка выбранного места под схемой: номер, статус, зона и её железо. */
const SeatCard: React.FC<{ seat: HallSeat; zone?: { name: string; free: number; total: number } | null; specs?: PageZoneSpecs | null; onClose: () => void }> = ({ seat, zone, specs, onClose }) => {
    const st = seat.s === 'free' ? { t: 'Свободно', c: 'is-free' } : seat.s === 'busy' ? { t: 'Занято', c: '' } : { t: 'Нет данных', c: 'is-unknown' };
    const kind = seat.kind === 'console' ? 'Консоль' : seat.kind === 'sim' ? 'Симулятор' : 'Место';
    return (
        <div className="lf-seat-card" role="region" aria-live="polite" aria-label={`${kind} ${seat.label || seat.n}`}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 20, fontWeight: 700 }}>{kind} {seat.label || seat.n}</span>
                        <span className={`lf-seat-st ${st.c}`}>{st.t}</span>
                    </div>
                    {zone && (
                        <div className="lf-label" style={{ marginTop: 4 }}>
                            Зона {zone.name} · {zone.free > 0 ? `свободно ${zone.free} из ${zone.total}` : 'всё занято'}
                        </div>
                    )}
                </div>
                <button type="button" className="lf-seat-x" aria-label="Закрыть" onClick={onClose}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
            </div>
            {specs && (specs.gpu || specs.cpu || specs.ram || specs.monitor || specs.note) && (
                <div style={{ marginTop: 14 }}><ZoneSpecs specs={specs} big /></div>
            )}
        </div>
    );
};

export const FreeNowBlock: React.FC<{ free: NonNullable<LandingPageDesign['free']>; hall?: PageHall | null; compact?: boolean; showSpecs?: boolean; onEvent?: Track }> = ({ free, hall, compact, showSpecs, onEvent }) => {
    const [seat, setSeat] = useState<HallSeat | null>(null);
    const seatZone = seat && hall ? hall.zones.find((z) => z.zone === seat.z) ?? null : null;
    const seatSpecs = showSpecs && seatZone ? free.zones.find((z) => z.name.trim().toLowerCase() === seatZone.name.trim().toLowerCase())?.specs ?? null : null;
    const pickSeat = (q: HallSeat) => {
        setSeat((cur) => (cur?.n === q.n ? null : q));
        onEvent?.('page_seat_open');
    };
    const fresh = freshnessLabel(free.updatedAt);
    const sumFree = free.zones.reduce((acc, z) => acc + Math.max(0, z.available), 0);
    const sumTotal = free.zones.reduce((acc, z) => acc + Math.max(0, z.total), 0);
    return (
        <section className="lf-card" style={{ padding: 24 }} aria-labelledby="lf-free-h">
            <div className="lf-kicker">Сейчас в клубе</div>
            <h2 id="lf-free-h" className="lf-h2" style={{ marginTop: 2 }}>Свободно сейчас</h2>
            {/* «Сектор» 09.12: число временами наезжало на «свободно из». Число не сжимается и держит запас справа
                (шрифт цифр приходит позже текста — swap), подпись не рвётся и при нехватке места уходит строкой ниже. */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10, rowGap: 2, marginTop: 12 }}>
                <span className="lf-num lf-big" style={{ fontSize: 46, flex: 'none', paddingInlineEnd: '0.04em', color: sumFree > 0 ? 'var(--brand-green-ink)' : 'var(--lf-muted)' }}>{sumFree}</span>
                <span className="lf-kicker" style={{ whiteSpace: 'nowrap' }}>свободно из {sumTotal}</span>
            </div>
            {fresh && <div className="lf-label" style={{ marginTop: 2 }}>{fresh}</div>}
            {hall ? (
                <div style={{ marginTop: 16 }}>
                    <WhenNear minHeight={Math.round(Math.min(360, 40 + hall.plan.h * 22))}><HallScheme hall={hall} selected={seat?.n ?? null} onSeat={pickSeat} /></WhenNear>
                    {seat && <SeatCard key={seat.n} seat={seat} zone={seatZone} specs={seatSpecs} onClose={() => setSeat(null)} />}
                </div>
            ) : (
                <div className="lf-label" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10 }}>
                    <span className="lf-seat is-free" style={{ '--seat': '14px' } as React.CSSProperties} aria-hidden="true" />
                    значок — одно место (ПК): зелёный свободен, серый занят
                </div>
            )}
            <div style={compact
                ? { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 16 }
                : { display: 'flex', flexDirection: 'column', marginTop: 12 }}>
                {free.zones.map((z) => {
                    const label = `${z.name}: свободно ${z.available} из ${z.total}`;
                    const count = (
                        <span style={{ whiteSpace: 'nowrap', flex: 'none', fontSize: 15, fontWeight: 700, color: z.available > 0 ? 'var(--lf-ink)' : 'var(--lf-muted)' }}>
                            {z.available > 0 ? <><span className="lf-num" style={{ color: 'var(--brand-green-ink)' }}>{z.available}</span> из {z.total}</> : 'всё занято'}
                        </span>
                    );
                    return compact ? (
                        <div key={z.name} style={{ padding: 16, borderRadius: 'var(--brand-radius-inner)', background: 'var(--lf-raised)', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                                <span className="lf-kicker" style={{ color: 'var(--lf-ink)', overflowWrap: 'anywhere' }}>{z.name}</span>
                                {count}
                            </div>
                            {!hall && <SeatStrip free={z.available} total={z.total} label={label} />}
                            {showSpecs && <ZoneSpecs specs={z.specs} />}
                        </div>
                    ) : (
                        <div key={z.name} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 0', borderTop: '1px solid var(--lf-line)' }}>
                            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                                <span style={{ flexGrow: 1, fontSize: 17, minWidth: 0, overflowWrap: 'anywhere' }}>{z.name}</span>
                                {count}
                            </div>
                            {showSpecs && <ZoneSpecs specs={z.specs} />}
                            {!hall && <SeatStrip free={z.available} total={z.total} label={label} />}
                        </div>
                    );
                })}
            </div>
        </section>
    );
};

// ─── Цены ─────────────────────────────────────────────────────────────────────
// Публикуются, только если клуб включил цены для приложения (fn_app_club_public_details).
// Строка тарифа в «Все тарифы»: слева дни и время (у пакета — ещё название), справа цена.
const PriceRow: React.FC<{ p: CompactPrice; cur?: string; showTitle: boolean }> = ({ p, cur, showTitle }) => {
    const when = [p.days, p.time].filter(Boolean).join(' · ') || 'В любое время';
    return (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, padding: '9px 0', borderTop: '1px solid var(--lf-line)' }}>
            <div style={{ flexGrow: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                {showTitle && <div style={{ fontSize: 15, fontWeight: 600 }}>{p.title}{p.minutes ? ` · ${formatMinutes(p.minutes)}` : ''}</div>}
                <div className={showTitle ? 'lf-label' : undefined} style={showTitle ? { marginTop: 2 } : { fontSize: 15 }}>{when}</div>
            </div>
            <div className="lf-num" style={{ flex: 'none', fontSize: 15, whiteSpace: 'nowrap' }}>
                {formatMoney(p.price, p.currency || cur)}{p.minutes ? '' : '/ч'}
            </div>
        </div>
    );
};

export const PricesBlock: React.FC<{ prices: NonNullable<LandingPageDesign['prices']>; currency?: string; onEvent?: Track }> = ({ prices, currency, onEvent }) => {
    const [open, setOpen] = useState(false);
    const zones = summarizePrices(prices);
    const cur = prices[0]?.currency || currency;
    // 21.12.2026 «Сектор»: «Все тарифы» было полотном на 80 строк. Теперь — одна зона за раз (вкладки), одинаковые
    // цены по дням склеены, полоса с вкладками и «Свернуть» прилипает к верху, пока листаешь цены.
    const [zoneIdx, setZoneIdx] = useState(0);
    const secRef = useRef<HTMLElement>(null);
    const zone = zones[Math.min(zoneIdx, zones.length - 1)];
    const rows = zone ? compactPrices(zone.items) : [];
    const hourly = rows.filter((r) => !r.minutes);
    const packets = rows.filter((r) => r.minutes);
    // Название почасового тарифа показываем, только если их несколько разных («Базовый тариф» во всех строках — шум).
    const hourlyTitles = new Set(hourly.map((r) => r.title)).size > 1;
    const collapse = () => {
        setOpen(false);
        const el = secRef.current;
        if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
    };
    return (
        <section ref={secRef} className="lf-card" style={{ padding: 24, scrollMarginTop: 'calc(var(--lf-bar-h, 0px) + 12px)' }} aria-labelledby="lf-prices-h">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
                <h2 id="lf-prices-h" className="lf-h2">Цены</h2>
                <span className="lf-label">обновляются сами</span>
            </div>
            {zones.map((z) => (
                // Цена — одной строкой («Сектор» 18.12.2026: при длинной зоне «от 99 ₽/ч» ломалось столбиком в три строки).
                <div key={z.zone} style={{ display: 'flex', alignItems: 'baseline', gap: 12, padding: '10px 0', borderTop: '1px solid var(--lf-line)' }}>
                    <span style={{ flex: '1 1 auto', minWidth: 0, fontSize: 17, overflowWrap: 'anywhere' }}>{z.zone}</span>
                    <span className="lf-num" style={{ flex: 'none', fontSize: 17, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {z.hourFrom !== null
                            ? `от ${formatMoney(z.hourFrom, cur)}/ч`
                            : z.packetFrom ? `от ${formatMoney(z.packetFrom.price, cur)} за ${formatMinutes(z.packetFrom.minutes)}` : ''}
                    </span>
                </div>
            ))}
            {!open && (
                <button type="button" className="lf-btn" style={{ width: '100%', marginTop: 12 }} aria-expanded={false}
                    onClick={() => { setOpen(true); onEvent?.('page_prices_open'); }}>
                    Все тарифы и пакеты
                </button>
            )}
            {open && zone && (
                <div style={{ marginTop: 12 }}>
                    <div className="lf-prices-bar">
                        {zones.length > 1 ? (
                            <div className="lf-chips" role="tablist" aria-label="Зона">
                                {zones.map((z, i) => (
                                    <button key={z.zone} type="button" role="tab" aria-selected={z === zone}
                                        className={`lf-chip${z === zone ? ' is-on' : ''}`} onClick={() => setZoneIdx(i)}>{z.zone}</button>
                                ))}
                            </div>
                        ) : <div className="lf-kicker" style={{ flex: 1, minWidth: 0 }}>{zone.zone}</div>}
                        <button type="button" className="lf-chip lf-chip--close" aria-expanded={true} onClick={collapse}>Свернуть</button>
                    </div>
                    {hourly.length > 0 && (
                        <div style={{ marginTop: 8 }}>
                            <div className="lf-kicker" style={{ marginBottom: 4 }}>Почасово</div>
                            {hourly.map((p, i) => <PriceRow key={`h${i}`} p={p} cur={cur} showTitle={hourlyTitles} />)}
                        </div>
                    )}
                    {packets.length > 0 && (
                        <div style={{ marginTop: 16 }}>
                            <div className="lf-kicker" style={{ marginBottom: 4 }}>Пакеты</div>
                            {packets.map((p, i) => <PriceRow key={`p${i}`} p={p} cur={cur} showTitle />)}
                        </div>
                    )}
                    <button type="button" className="lf-btn" style={{ width: '100%', marginTop: 16 }} aria-expanded={true} onClick={collapse}>Свернуть</button>
                </div>
            )}
        </section>
    );
};

// ─── Галерея ──────────────────────────────────────────────────────────────────
// 18.12.2026 «Сектор» (п.7): фото — каруселью. Лента листается пальцем и «прилипает» к кадру, следующий кадр
// выглядывает справа (видно, что листается), счётчик «3 / 12» на фото и точки под лентой; мышью — стрелки.
// Нажатие — на весь экран, там тоже листается пальцем, стрелками и клавишами.

/** Номер кадра, который сейчас у левого края ленты (с учётом scroll-padding); в конце ленты — последний. */
const useSnapIndex = (ref: React.RefObject<HTMLDivElement | null>, count: number) => {
    const [idx, setIdx] = useState(0);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        let raf = 0;
        const calc = () => {
            raf = 0;
            const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
            const x = el.scrollLeft;
            let best = 0;
            let bestD = Infinity;
            Array.from(el.children).forEach((c, i) => {
                const d = Math.abs((c as HTMLElement).offsetLeft - pad - x);
                if (d < bestD) { bestD = d; best = i; }
            });
            if (count > 1 && x > 0 && x + el.clientWidth >= el.scrollWidth - 2) best = count - 1;
            setIdx(best);
        };
        const onScroll = () => { if (!raf) raf = requestAnimationFrame(calc); };
        el.addEventListener('scroll', onScroll, { passive: true });
        calc();
        return () => { el.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf); };
    }, [ref, count]);
    return idx;
};

const scrollToSlide = (el: HTMLDivElement | null, i: number, smooth = true) => {
    const c = el?.children[i] as HTMLElement | undefined;
    if (!el || !c) return;
    const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
    el.scrollTo({ left: c.offsetLeft - pad, behavior: smooth && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
};

const ArrowGlyph: React.FC<{ dir: 1 | -1 }> = ({ dir }) => (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={dir > 0 ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} />
    </svg>
);

const Lightbox: React.FC<{ images: string[]; index: number; onClose: (last: number) => void }> = ({ images, index, onClose }) => {
    const rootRef = useRef<HTMLDivElement>(null);
    const trackRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const idx = useSnapIndex(trackRef, images.length);
    // Обработчик клавиш вешается один раз — текущий кадр и «закрыть» читает через ref.
    const idxRef = useRef(idx);
    const closeRefFn = useRef(onClose);
    useEffect(() => { idxRef.current = idx; closeRefFn.current = onClose; });
    const n = images.length;
    // Открываемся сразу на нажатом фото, без прокрутки.
    useLayoutEffect(() => { scrollToSlide(trackRef.current, index, false); }, [index]);
    useEffect(() => {
        const back = document.activeElement as HTMLElement | null;
        closeRef.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') closeRefFn.current(idxRef.current);
            if (e.key === 'ArrowRight') scrollToSlide(trackRef.current, Math.min(idxRef.current + 1, n - 1));
            if (e.key === 'ArrowLeft') scrollToSlide(trackRef.current, Math.max(idxRef.current - 1, 0));
            // Окно модальное: Tab ходит только по его кнопкам (закрыть, ‹, ›), страница под затемнением недоступна.
            if (e.key === 'Tab') {
                const btns = Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || [])
                    .filter((b) => b.offsetParent !== null);
                if (!btns.length) return;
                const at = btns.indexOf(document.activeElement as HTMLButtonElement);
                e.preventDefault();
                btns[(at + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus();
            }
        };
        window.addEventListener('keydown', onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; back?.focus?.({ preventScroll: true }); };
    }, [n]);
    const arrow = (dir: 1 | -1) => (
        <button type="button" className={`lf-lb-arrow ${dir > 0 ? 'is-next' : 'is-prev'}`} aria-label={dir > 0 ? 'Следующее фото' : 'Предыдущее фото'}
            disabled={dir > 0 ? idx >= n - 1 : idx <= 0}
            onClick={() => scrollToSlide(trackRef.current, idx + dir)}>
            <ArrowGlyph dir={dir} />
        </button>
    );
    return (
        <div ref={rootRef} className="lf-lb" role="dialog" aria-modal="true" aria-label="Фото клуба">
            <div ref={trackRef} className="lf-lb-track" onClick={() => onClose(idx)}>
                {images.map((src, i) => (
                    <div key={src + i} className="lf-lb-slide">
                        {/* Соседи текущего кадра грузятся сразу: в горизонтальной ленте не все браузеры подгружают ленивые заранее. */}
                        <img src={src} alt={`Фото клуба ${i + 1} из ${n}`} loading={Math.abs(i - index) <= 1 || Math.abs(i - idx) <= 1 ? 'eager' : 'lazy'} decoding="async"
                            draggable={false} onClick={(e) => e.stopPropagation()} />
                    </div>
                ))}
            </div>
            {n > 1 && arrow(-1)}
            {n > 1 && arrow(1)}
            <button ref={closeRef} type="button" className="lf-lb-close" aria-label="Закрыть" onClick={() => onClose(idx)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
            {n > 1 && <div className="lf-lb-count" aria-live="polite">{idx + 1} / {n}</div>}
        </div>
    );
};

export const GalleryBlock: React.FC<{ images: string[]; theme: PageTheme; desktop: boolean; onEvent?: Track }> = ({ images, theme, desktop, onEvent }) => {
    const [open, setOpen] = useState<number | null>(null);
    const trackRef = useRef<HTMLDivElement>(null);
    const n = images.length;
    const idx = useSnapIndex(trackRef, n);
    const many = n > 1;
    // Цель последнего нажатия стрелки: пока лента плавно едет, idx ещё старый, и второй быстрый клик шёл бы в тот же кадр.
    const aimRef = useRef<{ to: number; at: number } | null>(null);
    const step = (dir: 1 | -1) => {
        const aim = aimRef.current;
        const from = aim && aim.to !== idx && Date.now() - aim.at < 700 ? aim.to : idx;
        const to = Math.min(Math.max(from + dir, 0), n - 1);
        aimRef.current = { to, at: Date.now() };
        scrollToSlide(trackRef.current, to);
    };
    const show = (i: number) => { setOpen(i); onEvent?.('page_gallery_open', { index: i }); };
    // Закрыли просмотр на другом фото — лента встаёт на него же.
    const close = (last: number) => {
        setOpen(null);
        if (last !== idx) scrollToSlide(trackRef.current, last, false);
        requestAnimationFrame(() => (trackRef.current?.children[last] as HTMLElement | undefined)?.focus({ preventScroll: true }));
    };
    const shape = theme === 'photo' && !desktop ? ' is-tall' : desktop ? ' is-wide' : '';
    return (
        <section aria-labelledby="lf-gallery-h" className="lf-gal">
            <div className="lf-gal-head">
                <h2 id="lf-gallery-h" className="lf-h2">Как у нас</h2>
                <span className="lf-kicker">{n} фото</span>
            </div>
            <div className="lf-gal-view">
                <div ref={trackRef} className={`lf-gal-track${many ? ' is-many' : ''}${shape}`} role="group" aria-roledescription="карусель" aria-label="Фото клуба">
                    {images.map((src, i) => (
                        <button key={src + i} type="button" className="lf-gal-slide" onClick={() => show(i)} aria-label={`Фото ${i + 1} из ${n} — открыть на весь экран`}>
                            <img src={src} alt="" loading="lazy" decoding="async" draggable={false} />
                        </button>
                    ))}
                </div>
                {many && <span className="lf-gal-count" aria-hidden="true">{idx + 1} / {n}</span>}
                {many && (
                    <>
                        <button type="button" className="lf-gal-arrow is-prev" aria-label="Предыдущее фото" disabled={idx <= 0}
                            onClick={() => step(-1)}><ArrowGlyph dir={-1} /></button>
                        <button type="button" className="lf-gal-arrow is-next" aria-label="Следующее фото" disabled={idx >= n - 1}
                            onClick={() => step(1)}><ArrowGlyph dir={1} /></button>
                    </>
                )}
            </div>
            {many && n <= 12 && (
                <div className="lf-gal-dots" aria-hidden="true">
                    {images.map((src, i) => <span key={src + i} className={i === idx ? 'is-on' : undefined} />)}
                </div>
            )}
            {open !== null && <Lightbox images={images} index={open} onClose={close} />}
        </section>
    );
};

// ─── Видео ────────────────────────────────────────────────────────────────────
// preload="none": первый экран не тянет мегабайты; звук — только по нажатию «смотреть».
export const VideoBlock: React.FC<{ video: NonNullable<LandingPageDesign['video']>; fallbackPoster?: string; onEvent?: Track }> = ({ video, fallbackPoster, onEvent }) => {
    const [playing, setPlaying] = useState(false);
    // Рамка — по пропорциям самого ролика (вертикальный 9:16 целиком, а не полоса из середины в 16:9).
    // До метаданных — 16:9; вертикаль не выше 80% экрана, ролик вписывается без обрезки.
    const [ratio, setRatio] = useState(16 / 9);
    const ref = useRef<HTMLVideoElement>(null);
    const poster = video.poster || fallbackPoster || undefined;
    // Ролик клуба бывает на 100 МБ («Сектор», 18.12.2026): метаданные (пропорции рамки) берём, только когда блок
    // в полутора-двух экранах от видимой области, — до этого `preload="none"` и постер, первый экран не делит с видео
    // канал. Запас большой: рамка вертикального ролика меняет высоту по метаданным и должна успеть до появления на экране.
    const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
    useEffect(() => {
        const el = ref.current;
        if (!el || near) return;
        const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '1200px' });
        io.observe(el);
        return () => io.disconnect();
    }, [near]);
    const vertical = ratio < 1;
    return (
        <section aria-label="Видео клуба" className="lf-card" style={{ position: 'relative', overflow: 'hidden', aspectRatio: String(ratio), maxHeight: vertical ? '80vh' : undefined, padding: 0, background: 'var(--brand-night)' }}>
            <video ref={ref} src={video.url} poster={poster} preload={near || playing ? 'metadata' : 'none'} playsInline controls={playing}
                onPlay={() => setPlaying(true)}
                onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    if (v.videoWidth > 0 && v.videoHeight > 0) setRatio(Math.min(Math.max(v.videoWidth / v.videoHeight, 9 / 16), 21 / 9));
                }}
                style={{ width: '100%', height: '100%', objectFit: vertical ? 'contain' : 'cover', display: 'block', background: 'var(--brand-night)' }} />
            {!playing && (
                <button type="button" aria-label="Смотреть видео клуба"
                    onClick={() => { setPlaying(true); onEvent?.('page_video_play'); void ref.current?.play().catch(() => { /* браузер запретил — останутся контролы */ }); }}
                    style={{ position: 'absolute', inset: 0, border: 0, cursor: 'pointer', background: 'linear-gradient(175deg, color-mix(in srgb, var(--brand-night) 5%, transparent) 40%, color-mix(in srgb, var(--brand-night) 85%, transparent) 100%)', display: 'flex', alignItems: 'flex-end', padding: 20, gap: 14 }}>
                    <span style={{ width: 56, height: 56, borderRadius: 999, background: 'var(--lf-accent)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="var(--lf-on-accent)" /></svg>
                    </span>
                    <span style={{ color: 'var(--brand-on-photo)', fontSize: 17, fontWeight: 600, alignSelf: 'center' }}>Видео клуба</span>
                </button>
            )}
        </section>
    );
};

// Карта на весь экран (21.12.2026, «Сектор»): свой слой поверх страницы, а не Fullscreen API — на iPhone он для
// карты не работает. Внутри — та же карта, жесты одним пальцем (страница под слоем не листается), «Закрыть» и Esc.
const FullMap: React.FC<{ lat: number; lng: number; logoUrl?: string; clubName: string; route: string; onClose: () => void; onEvent?: Track }> = ({ lat, lng, logoUrl, clubName, route, onClose, onEvent }) => {
    const boxRef = useRef<HTMLDivElement>(null);
    // onClose приходит новой функцией на каждой перерисовке — карта от этого пересоздаваться не должна.
    const closeRef = useRef(onClose);
    useEffect(() => { closeRef.current = onClose; }, [onClose]);
    useEffect(() => {
        const onClose = () => closeRef.current();
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        let handle: { destroy: () => void } | null = null;
        let cancelled = false;
        import('./clubMap').then(({ mountClubMap }) => {
            if (cancelled || !boxRef.current) return;
            try { handle = mountClubMap(boxRef.current, { lat, lng, logoUrl, clubName, onError: onClose, fullscreen: true }); } catch { onClose(); }
        }).catch(onClose);
        return () => { cancelled = true; handle?.destroy(); document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
    }, [lat, lng, logoUrl, clubName]);
    return createPortal(
        <div className="lf-map-full surface-always-dark" role="dialog" aria-modal="true" aria-label={`Карта: ${clubName}`}>
            <div ref={boxRef} style={{ position: 'absolute', inset: 0, background: 'var(--brand-night)' }} />
            <div className="lf-map-full-bar">
                <button type="button" className="lf-btn" onClick={onClose}>Закрыть</button>
                <a className="lf-btn lf-btn--accent" href={route} target="_blank" rel="noopener noreferrer" onClick={() => onEvent?.('page_route_click')}>Маршрут</a>
            </div>
        </div>,
        // Внутрь страницы, а не в body: цвета кнопок (--lf-*) заданы на .lf-page.
        document.querySelector('.lf-page') ?? document.body,
    );
};

// ─── Карта и адрес ────────────────────────────────────────────────────────────
// Карта грузится, только когда блок доходит до экрана; нет WebGL или тайлов — остаётся адрес и маршрут.
export const MapBlock: React.FC<{
    map: NonNullable<LandingPageDesign['map']>; theme: PageTheme; address?: string | null; hours?: string | null;
    clubName: string; logoUrl?: string; onEvent?: Track;
}> = ({ map, theme, address, hours, clubName, logoUrl, onEvent }) => {
    const boxRef = useRef<HTMLDivElement>(null);
    const [failed, setFailed] = useState(false);
    const [full, setFull] = useState(false);
    useEffect(() => {
        const el = boxRef.current;
        if (!el) return;
        let handle: { destroy: () => void } | null = null;
        let cancelled = false;
        const start = () => {
            import('./clubMap')
                .then(({ mountClubMap }) => {
                    if (cancelled || !boxRef.current) return;
                    try {
                        handle = mountClubMap(boxRef.current, {
                            lat: map.lat, lng: map.lng, logoUrl, clubName, onError: () => setFailed(true),
                        });
                    } catch { setFailed(true); }
                })
                .catch(() => setFailed(true));
        };
        if (!('IntersectionObserver' in window)) { start(); return () => { cancelled = true; handle?.destroy(); }; }
        const io = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) { io.disconnect(); start(); }
        }, { rootMargin: '300px' });
        io.observe(el);
        return () => { cancelled = true; io.disconnect(); handle?.destroy(); };
    }, [map.lat, map.lng, logoUrl, clubName]);

    const route = `https://yandex.ru/maps/?rtext=~${map.lat},${map.lng}&rtt=auto`;
    return (
        // Карта в приложении всегда тёмная (картинка — на тёмном): карточка карты — тёмный островок в любой теме страницы.
        <section aria-labelledby="lf-map-h" className={`lf-card${theme === 'light' ? ' surface-always-dark lf-dark-island' : ''}`} style={{ overflow: 'hidden', padding: 0 }}>
            {!failed && (
                <div style={{ position: 'relative' }}>
                    <div ref={boxRef} style={{ height: 280, background: 'var(--brand-night)' }} />
                    <button type="button" className="lf-map-expand" aria-label="Карта на весь экран"
                        onClick={() => { setFull(true); onEvent?.('page_map_full'); }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                        </svg>
                    </button>
                </div>
            )}
            {full && <FullMap lat={map.lat} lng={map.lng} logoUrl={logoUrl} clubName={clubName} route={route} onClose={() => setFull(false)} onEvent={onEvent} />}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 16px 16px 20px', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                    <h2 id="lf-map-h" style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{address || clubName}</h2>
                    {hours && <div className="lf-kicker" style={{ marginTop: 2 }}>{hours}</div>}
                </div>
                <a className="lf-btn lf-btn--accent" href={route} target="_blank" rel="noopener noreferrer"
                    onClick={() => onEvent?.('page_route_click')}>Маршрут</a>
            </div>
        </section>
    );
};

// ─── Соцсети ──────────────────────────────────────────────────────────────────
// Фирменные знаки сетей (23.11.2026, «Сектор»: «хочется нативные иконки»). Знак — цветом текста кнопки, цвет
// кнопки выбирает клуб: нейтральные (как было), цвет кнопки страницы или свой из палитры мастера ЕРП.
// Пути знаков — Material Design Icons (Apache 2.0), сайт — значок глобуса.
const SOCIAL_PATHS: Record<Exclude<SocialKind, 'website'>, string> = {
    vk: 'M15.07 2H8.93C3.33 2 2 3.33 2 8.93v6.14C2 20.67 3.33 22 8.93 22h6.14c5.6 0 6.93-1.33 6.93-6.93V8.93C22 3.33 20.67 2 15.07 2m3.08 14.27h-1.46c-.55 0-.72-.45-1.71-1.44-.86-.83-1.25-.94-1.46-.94-.3 0-.39.08-.39.5v1.31c0 .35-.11.57-1.04.57-1.54 0-3.25-.94-4.45-2.67-1.81-2.54-2.3-4.44-2.3-4.83 0-.21.08-.4.5-.4h1.47c.37 0 .51.16.65.56.72 2.09 1.92 3.91 2.41 3.91.19 0 .27-.09.27-.55V9.13c-.05-.99-.58-1.07-.58-1.43 0-.17.14-.34.37-.34h2.3c.31 0 .42.16.42.54v2.89c0 .31.13.42.23.42.18 0 .33-.11.67-.45 1.05-1.17 1.8-2.98 1.8-2.98.1-.21.26-.4.63-.4h1.46c.44 0 .54.22.44.54-.18.85-1.96 3.36-1.96 3.36-.15.26-.21.37 0 .65.15.21.66.65 1 1.04.62.71 1.1 1.3 1.22 1.71.13.41-.08.62-.49.62Z',
    telegram: 'M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z',
    instagram: 'M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3z',
    youtube: 'M10 15l5.19-3L10 9v6m11.56-7.83c.13.47.22 1.1.28 1.9.07.8.1 1.49.1 2.09L22 12c0 2.19-.16 3.8-.44 4.83-.25.9-.83 1.48-1.73 1.73-.47.13-1.33.22-2.65.28-1.3.07-2.49.1-3.59.1L12 19c-4.19 0-6.8-.16-7.83-.44-.9-.25-1.48-.83-1.73-1.73-.13-.47-.22-1.1-.28-1.9-.07-.8-.1-1.49-.1-2.09L2 12c0-2.19.16-3.8.44-4.83.25-.9.83-1.48 1.73-1.73.47-.13 1.33-.22 2.65-.28 1.3-.07 2.49-.1 3.59-.1L12 5c4.19 0 6.8.16 7.83.44.9.25 1.48.83 1.73 1.73z',
    // TikTok — знак ноты (у Material Design Icons своего знака TikTok нет).
    tiktok: 'M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z',
};

export const SocialIcon: React.FC<{ kind: SocialKind; size?: number }> = ({ kind, size = 20 }) => kind === 'website' ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18" />
    </svg>
) : (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={SOCIAL_PATHS[kind]} fill="currentColor" /></svg>
);

/** `tone` — цвет кнопок: null — нейтральные; иначе фон и цвет знака (контраст считает PageLanding).
 *  18.12.2026 «Сектор»: шесть сетей в три колонки обрезались до «ВКон…», «YouT…» — теперь две колонки на телефоне
 *  (три на компьютере), подпись целиком, нечётная последняя кнопка — во всю ширину; над кнопками — заголовок. */
export const SocialBlock: React.FC<{ links: SocialLink[]; tone?: { bg: string; fg: string } | null; onEvent?: Track }> = ({ links, tone, onEvent }) => (
    <section aria-labelledby="lf-social-h" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 id="lf-social-h" className="lf-h2" style={{ padding: '0 4px' }}>Мы в соцсетях</h2>
        <nav aria-label="Клуб в соцсетях" className="lf-social"
            style={tone ? { '--lf-accent': tone.bg, '--lf-on-accent': tone.fg } as React.CSSProperties : undefined}>
            {links.map((l) => (
                <a key={l.label} className={`lf-btn${tone ? ' lf-btn--accent' : ''}`} href={l.url} target="_blank" rel="noopener noreferrer"
                    onClick={() => onEvent?.('page_social_click', { net: l.kind })}>
                    <SocialIcon kind={l.kind} />
                    <span className="lf-social-t">{l.label}</span>
                </a>
            ))}
        </nav>
    </section>
);

// ─── Наши клубы ───────────────────────────────────────────────────────────────
// 23.11.2026 «Сектор»: «в самом низу нужно выбрать город и клуб, чтобы человек не думал, что у нас один клуб».
// Клубы того же владельца (сервер: clubform_page_public), город — переключателем, у клуба — адрес и маршрут.
const plural = (n: number, one: string, few: string, many: string) => {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
};

export const ClubsBlock: React.FC<{ clubs: PageClub[]; onEvent?: Track }> = ({ clubs, onEvent }) => {
    const cities: string[] = [];
    clubs.forEach((c) => { const k = c.city || 'Другие'; if (!cities.includes(k)) cities.push(k); });
    const home = clubs.find((c) => c.current)?.city || cities[0];
    const [city, setCity] = useState(home);
    const shown = cities.length > 1 ? clubs.filter((c) => (c.city || 'Другие') === city) : clubs;
    return (
        <section className="lf-card" style={{ padding: 24 }} aria-labelledby="lf-clubs-h">
            <div className="lf-kicker">
                {clubs.length} {plural(clubs.length, 'клуб', 'клуба', 'клубов')}
                {cities.length > 1 ? ` · ${cities.length} ${plural(cities.length, 'город', 'города', 'городов')}` : ''}
            </div>
            <h2 id="lf-clubs-h" className="lf-h2" style={{ marginTop: 2 }}>Наши клубы</h2>
            {cities.length > 1 && (
                <div className="lf-scroll-x" role="group" aria-label="Город" style={{ marginTop: 14, marginRight: -24, paddingRight: 24 }}>
                    {cities.map((c) => (
                        <button key={c} type="button" aria-pressed={c === city}
                            className={`lf-btn${c === city ? ' lf-btn--accent' : ''}`}
                            style={{ height: 40, padding: '0 16px', borderRadius: 999, fontSize: 14 }}
                            onClick={() => { setCity(c); onEvent?.('page_city_select', { city: c }); }}>
                            {c}
                        </button>
                    ))}
                </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 12 }}>
                {shown.map((c) => {
                    // Адрес «Находка» у клуба в Находке — повтор города: не показываем. Один город — показываем город.
                    const sub = (c.address && c.address !== c.city ? c.address : null) || (cities.length < 2 ? c.city : null);
                    const route = c.lat !== null && c.lng !== null ? `https://yandex.ru/maps/?rtext=~${c.lat},${c.lng}&rtt=auto` : null;
                    return (
                        <div key={c.name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: '1px solid var(--lf-line)' }}>
                            <div style={{ flexGrow: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: 17, fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>{c.name}</span>
                                    {c.current && <span className="lf-kicker" style={{ color: 'var(--brand-green-ink)' }}>вы здесь</span>}
                                </div>
                                {sub && <div className="lf-label" style={{ marginTop: 2, overflowWrap: 'anywhere' }}>{sub}</div>}
                            </div>
                            {route && (
                                <a className="lf-btn" href={route} target="_blank" rel="noopener noreferrer"
                                    style={{ height: 40, padding: '0 14px', fontSize: 14, flexShrink: 0 }}
                                    onClick={() => onEvent?.('page_club_route', { club: c.name })}>Маршрут</a>
                            )}
                        </div>
                    );
                })}
            </div>
        </section>
    );
};



