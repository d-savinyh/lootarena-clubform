import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { HallPlan, HallPoint, HallSeat, PageHall } from '../../utils/page';

// Схема зала в «Свободно сейчас» (07.12.2026, «Сектор»): план клуба «План клуба 2.0» (метры) плоско, в SVG, местами цвета статуса.
// Цвета — только токены «Плитки» (--brand-seat-*): зелёный = свободно (как во всех темах страницы), занято — приглушённое,
// «нет данных» — пунктир. Грузится отдельным чанком (см. FreeNowBlock): первый экран страницы не тяжелеет.
// Масштаб под телефон: минимум PPM_MIN пикселей на метр — узкий экран листается по горизонтали, широкий вписывается по ширине.

const PPM_MIN = 24;
const PPM_MAX = 44;
const SEAT = 0.9; // сторона плитки места, м
const DESK_OFFSET = 0.3; // стол с ПК — в 0,3 м перед игроком по взгляду (как на ТВ и в конструкторе плана)
const WALL = 0.14;

const OBJ_NAME: Record<string, string> = { reception: 'Администратор', bar: 'Бар' };
const SERVICE = ['wc', 'staff', 'corridor'];

type Seg = { a: HallPoint; b: HallPoint };

const segKey = (a: HallPoint, b: HallPoint) => [a, b].map((q) => q.map((v) => v.toFixed(2)).join(',')).sort().join('|');

/** Стены: контур + закрытые комнаты + перегородки, дверные проёмы вырезаны (та же геометрия, что у плеера ТВ). */
function planWalls(plan: HallPlan): Seg[] {
    const segs = new Map<string, Seg>();
    const addPoly = (poly: HallPoint[]) => poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; segs.set(segKey(a, b), { a, b }); });
    addPoly(plan.outline);
    plan.rooms.filter((r) => !r.open).forEach((r) => addPoly(r.poly));
    plan.walls.forEach((w) => { if (w.a[0] !== w.b[0] || w.a[1] !== w.b[1]) segs.set(segKey(w.a, w.b), { a: w.a, b: w.b }); });
    let out = [...segs.values()];
    for (const d of plan.doors) {
        const next: Seg[] = [];
        for (const s of out) {
            const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], L = Math.hypot(dx, dy);
            if (L < 1e-6) continue;
            const ux = dx / L, uy = dy / L;
            const t = (d.at[0] - s.a[0]) * ux + (d.at[1] - s.a[1]) * uy;
            const dist = Math.abs((d.at[0] - s.a[0]) * uy - (d.at[1] - s.a[1]) * ux);
            if (dist > 0.06 || t < -0.01 || t > L + 0.01) { next.push(s); continue; }
            const t1 = Math.max(0, t - d.w / 2), t2 = Math.min(L, t + d.w / 2);
            if (t1 > 0.05) next.push({ a: s.a, b: [s.a[0] + ux * t1, s.a[1] + uy * t1] });
            if (L - t2 > 0.05) next.push({ a: [s.a[0] + ux * t2, s.a[1] + uy * t2], b: s.b });
        }
        out = next;
    }
    return out;
}

const pts = (poly: HallPoint[]) => poly.map((p) => p.join(',')).join(' ');
const centroid = (poly: HallPoint[]): HallPoint => {
    let a = 0, cx = 0, cy = 0;
    poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; const f = p[0] * q[1] - q[0] * p[1]; a += f; cx += (p[0] + q[0]) * f; cy += (p[1] + q[1]) * f; });
    return Math.abs(a) < 1e-6 ? poly[0] : [cx / (3 * a), cy / (3 * a)];
};

interface Pill { zone: number; text: string; free: number; x: number; y: number; w: number; h: number }
const PILL_H = 0.95;
const PILL_FONT = 0.5;
const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
    Math.max(0, Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2)) * Math.max(0, Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2));

// Подпись плашки набирается кеглем PILL_FONT × TEXT_K и сжимается обратно: при кегле в полметра (0,5 px до масштаба)
// браузер округляет ширину знаков по-своему на каждой системе — в Chrome на Mac текст на 13 % шире, чем при обычном
// кегле, на Windows/Яндексе ещё шире, и подпись вылезала из плашки на соседнюю («Сектор», 09.12.2026).
const TEXT_K = 40;
/** Ширина плашки до замера: с запасом (0,62 кегля на знак), настоящую измеряет браузер после первой отрисовки. */
const guessPillTextW = (text: string) => text.length * PILL_FONT * 0.62;

/** Подпись зоны — плашка «Название · N из M» над или под группой мест, где она меньше всего перекрывает чужие места и плашки. */
function zonePills(hall: PageHall, desks: { x: number; y: number; z: number | null }[], textW: Record<string, number>): Pill[] {
    const placed: Pill[] = [];
    const zones = hall.zones.map((z) => ({ z, mine: desks.filter((d) => d.z === z.zone) })).filter((g) => g.mine.length);
    zones.sort((a, b) => Math.min(...a.mine.map((d) => d.y)) - Math.min(...b.mine.map((d) => d.y)));
    for (const { z, mine } of zones) {
        const minX = Math.min(...mine.map((d) => d.x)), maxX = Math.max(...mine.map((d) => d.x));
        const minY = Math.min(...mine.map((d) => d.y)), maxY = Math.max(...mine.map((d) => d.y));
        const text = `${z.name} · ${z.free} из ${z.total}`;
        const w = (textW[text] ?? guessPillTextW(text)) + 1;
        const cx = Math.min(Math.max((minX + maxX) / 2, w / 2 + 0.2), hall.plan.w - w / 2 - 0.2);
        const cand = [minY - SEAT / 2 - PILL_H, maxY + SEAT / 2 + PILL_H, minY - SEAT / 2 - PILL_H * 2.1, maxY + SEAT / 2 + PILL_H * 2.1]
            .map((cy) => ({ x: cx, y: cy, w, h: PILL_H }));
        let best = cand[0], bestScore = Infinity;
        cand.forEach((c, i) => {
            const hitSeats = desks.filter((d) => d.z !== z.zone).reduce((acc, d) => acc + overlap(c, { x: d.x, y: d.y, w: SEAT, h: SEAT }), 0);
            const hitPills = placed.reduce((acc, p) => acc + overlap(c, p), 0);
            const hitOwn = desks.filter((d) => d.z === z.zone).reduce((acc, d) => acc + overlap(c, { x: d.x, y: d.y, w: SEAT, h: SEAT }), 0);
            const score = (hitSeats + hitPills) * 10 + hitOwn * 20 + i * 0.05;
            if (score < bestScore) { bestScore = score; best = c; }
        });
        placed.push({ zone: z.zone, text, free: z.free, ...best });
    }
    return placed;
}

/** 21.12.2026 («Сектор»: «хочется понажимать»): место — кнопка. Выбранное обведено, места его зоны ярче, остальные приглушены. */
const HallScheme: React.FC<{ hall: PageHall; selected?: string | null; onSeat?: (seat: HallSeat) => void }> = ({ hall, selected, onSeat }) => {
    const { plan } = hall;
    const wrapRef = useRef<HTMLDivElement>(null);
    const [scrolls, setScrolls] = useState(false);
    // Настоящая ширина подписей плашек (в метрах схемы) — замер после отрисовки и после загрузки шрифта.
    const [pillTextW, setPillTextW] = useState<Record<string, number>>({});
    const [fontsTick, setFontsTick] = useState(0);
    const svgRef = useRef<SVGSVGElement>(null);

    const model = useMemo(() => {
        const desks = plan.seats.map((s) => {
            const a = (s.rot * Math.PI) / 180;
            return { ...s, dx: s.x + Math.sin(a) * DESK_OFFSET, dy: s.y - Math.cos(a) * DESK_OFFSET };
        });
        const pills = zonePills(hall, desks.map((d) => ({ x: d.dx, y: d.dy, z: d.z })), pillTextW);
        const xs: number[] = [], ys: number[] = [];
        const add = (p: HallPoint) => { xs.push(p[0]); ys.push(p[1]); };
        plan.outline.forEach(add);
        plan.blocks.forEach((b) => b.forEach(add));
        desks.forEach((d) => { xs.push(d.dx - SEAT / 2, d.dx + SEAT / 2); ys.push(d.dy - SEAT / 2, d.dy + SEAT / 2); });
        pills.forEach((p) => { xs.push(p.x - p.w / 2, p.x + p.w / 2); ys.push(p.y - p.h / 2, p.y + p.h / 2); });
        const pad = 0.7;
        const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
        return { desks, pills, walls: planWalls(plan), x0, y0, W: Math.max(...xs) + pad - x0, H: Math.max(...ys) + pad - y0 };
    }, [hall, plan, pillTextW]);

    // Замер подписей: ширина разошлась с той, по которой разложены плашки, больше чем на 2 см — раскладка заново.
    // Сходится за один проход (ширина зависит только от текста); шрифт догрузился (swap) — замер повторяется.
    useLayoutEffect(() => {
        const svg = svgRef.current;
        if (!svg) return;
        const next: Record<string, number> = { ...pillTextW };
        let changed = false;
        svg.querySelectorAll<SVGTextElement>('text[data-pill]').forEach((el) => {
            const text = el.textContent || '';
            const w = el.getComputedTextLength() / TEXT_K;
            if (w > 0 && Math.abs((pillTextW[text] ?? -1) - w) > 0.02) { next[text] = w; changed = true; }
        });
        // eslint-disable-next-line react-hooks/set-state-in-effect -- замер после отрисовки: ширину текста знает только браузер
        if (changed) setPillTextW(next);
    }, [model, fontsTick, pillTextW]);
    useLayoutEffect(() => {
        if (typeof document === 'undefined' || !document.fonts || document.fonts.status === 'loaded') return;
        let alive = true;
        void document.fonts.ready.then(() => { if (alive) setFontsTick((n) => n + 1); });
        return () => { alive = false; };
    }, []);

    useLayoutEffect(() => {
        const el = wrapRef.current;
        if (!el) return;
        const check = () => setScrolls(el.scrollWidth > el.clientWidth + 4);
        check();
        const ro = new ResizeObserver(check);
        ro.observe(el);
        return () => ro.disconnect();
    }, [model.W]);

    const selZone = selected ? plan.seats.find((q) => q.n === selected)?.z : undefined;
    const free = plan.seats.filter((s) => s.s === 'free').length;
    const hasUnknown = plan.seats.some((s) => s.s === 'unknown');
    const { x0, y0, W, H } = model;
    const closedRooms = plan.rooms.filter((r) => !r.open);

    return (
        <figure style={{ margin: 0 }}>
            <div ref={wrapRef} className="lf-hall" tabIndex={0} aria-label="Схема зала, можно листать"
                style={{ overflowX: 'auto', overflowY: 'hidden', borderRadius: 'var(--brand-radius-inner)', background: 'var(--lf-raised)', WebkitOverflowScrolling: 'touch' }}>
                <svg ref={svgRef} viewBox={`${x0} ${y0} ${W} ${H}`} role="img" aria-label={`Схема зала: свободно ${free} из ${plan.seats.length} мест`}
                    style={{ display: 'block', width: `max(100%, ${Math.round(W * PPM_MIN)}px)`, maxWidth: `${Math.round(W * PPM_MAX)}px`, height: 'auto', margin: '0 auto', fontFamily: 'var(--brand-font-sans)',
                        // letter-spacing страницы наследуется текстом SVG в ПОЛЬЗОВАТЕЛЬСКИХ единицах (метрах плана): 0,05 px давали «слипшиеся» подписи
                        letterSpacing: 0 }}>
                    <polygon points={pts(plan.outline)} fill="color-mix(in srgb, var(--lf-ink) 5%, transparent)" />
                    {closedRooms.map((r, i) => (
                        <polygon key={i} points={pts(r.poly)}
                            fill={SERVICE.includes(r.type) ? 'color-mix(in srgb, var(--lf-ink) 3%, transparent)' : 'color-mix(in srgb, var(--lf-ink) 5%, transparent)'} />
                    ))}
                    {plan.blocks.map((b, i) => <polygon key={i} points={pts(b)} fill="var(--brand-ink-subtle)" />)}
                    {model.walls.map((s, i) => (
                        <line key={i} x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} stroke="var(--brand-ink-subtle)" strokeWidth={WALL} strokeLinecap="round" />
                    ))}
                    {plan.objects.map((o, i) => {
                        const w = o.w ?? 1.2, d = o.d ?? 0.6;
                        const name = o.label || OBJ_NAME[o.type];
                        // Подпись — по ширине предмета на экране: «Холодильник» на узком предмете наезжал на соседний
                        // «ТВ на стене» (ХБК, 18.12.2026). Не влезает — кегль меньше, совсем не влезает — только подсказка.
                        const rad = (o.rot * Math.PI) / 180;
                        const boxW = Math.abs(w * Math.cos(rad)) + Math.abs(d * Math.sin(rad)) + 0.3;
                        const fit = name ? Math.min(0.36, boxW / (name.length * 0.56)) : 0;
                        return (
                            <g key={i} transform={`translate(${o.x} ${o.y}) rotate(${o.rot})`}>
                                <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={0.12} fill="color-mix(in srgb, var(--lf-ink) 9%, transparent)">
                                    {name && fit < 0.24 && <title>{name}</title>}
                                </rect>
                                {name && fit >= 0.24 && <text transform={`rotate(${-o.rot})`} textAnchor="middle" dy="0.35em" fontSize={fit} fill="var(--lf-muted)">{name}</text>}
                            </g>
                        );
                    })}
                    {plan.rooms.filter((r) => r.zone === null && r.label !== false && r.type !== 'corridor' && r.name).map((r, i) => {
                        const [cx, cy] = centroid(r.poly);
                        return <text key={i} x={cx} y={cy} textAnchor="middle" dy="0.35em" fontSize={0.45} fill="var(--lf-muted)">{r.name}</text>;
                    })}
                    {plan.labels.map((l, i) => (
                        <text key={i} x={l.x} y={l.y} transform={l.a ? `rotate(${l.a} ${l.x} ${l.y})` : undefined} textAnchor="middle" dy="0.35em"
                            fontSize={l.size ?? 0.45} fill="var(--lf-muted)" letterSpacing={0.05}>{l.text}</text>
                    ))}
                    {model.desks.map((d, i) => {
                        const text = d.label || d.n;
                        const fs = text.length > 3 ? 0.3 : text.length > 2 ? 0.36 : 0.44;
                        const isFree = d.s === 'free', unknown = d.s === 'unknown';
                        const isSel = selected === d.n;
                        const dim = selZone !== undefined && d.z !== selZone;
                        const status = isFree ? 'свободно' : unknown ? 'нет данных' : 'занято';
                        return (
                            <g key={i} className={onSeat ? 'lf-hall-seat' : undefined} opacity={dim ? 0.4 : 1}
                                role={onSeat ? 'button' : undefined} tabIndex={onSeat ? 0 : undefined} aria-pressed={onSeat ? isSel : undefined}
                                aria-label={onSeat ? `Место ${text}, ${status}` : undefined}
                                onClick={onSeat ? () => onSeat(d) : undefined}
                                onKeyDown={onSeat ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSeat(d); } } : undefined}>
                                {isSel && <rect x={d.dx - SEAT / 2 - 0.16} y={d.dy - SEAT / 2 - 0.16} width={SEAT + 0.32} height={SEAT + 0.32} rx={0.3}
                                    fill="none" stroke="var(--lf-ink)" strokeWidth={0.09} />}
                                <rect x={d.dx - SEAT / 2} y={d.dy - SEAT / 2} width={SEAT} height={SEAT} rx={0.2}
                                    fill={isFree ? 'var(--brand-seat-free)' : unknown ? 'none' : 'var(--brand-seat-busy)'}
                                    stroke={unknown ? 'var(--brand-seat-busy-ink)' : 'none'} strokeWidth={0.07} strokeDasharray={unknown ? '0.18 0.14' : undefined} />
                                <text x={d.dx} y={d.dy} textAnchor="middle" dy="0.36em" fontSize={fs} fontWeight={700}
                                    fill={isFree ? 'var(--brand-seat-free-ink)' : 'var(--brand-seat-busy-ink)'} style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</text>
                            </g>
                        );
                    })}
                    {model.pills.map((p) => (
                        <g key={p.zone}>
                            <rect x={p.x - p.w / 2} y={p.y - p.h / 2} width={p.w} height={p.h} rx={p.h / 2} fill="var(--lf-surface)" stroke="var(--lf-line)" strokeWidth={0.05} />
                            <text data-pill="" transform={`translate(${p.x} ${p.y}) scale(${1 / TEXT_K})`} textAnchor="middle" dy="0.36em"
                                fontSize={PILL_FONT * TEXT_K} fontWeight={600}
                                fill={p.free > 0 ? 'var(--brand-green-ink)' : 'var(--lf-muted)'}>{p.text}</text>
                        </g>
                    ))}
                </svg>
            </div>
            <figcaption style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 16px', marginTop: 10 }} className="lf-label">
                <span className="lf-hall-leg"><i className="lf-hall-sw is-free" />свободно</span>
                <span className="lf-hall-leg"><i className="lf-hall-sw" />занято</span>
                {hasUnknown && <span className="lf-hall-leg"><i className="lf-hall-sw is-unknown" />нет данных</span>}
                {scrolls && <span style={{ marginLeft: 'auto' }}>схему можно листать →</span>}
                {onSeat && !selected && <span style={{ flexBasis: '100%' }}>Нажмите на место — покажем, что за ним</span>}
            </figcaption>
        </figure>
    );
};

export default HallScheme;
