import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PagePromo } from '../../utils/page';
import RichText from '../RichText';

// 07.12.2026 профиль клуба: «Акции» историями. Лента карточек (картинка или кадр видео, заголовок); нажатие — акция на
// весь экран: полоски хода сверху, картинка 6 с или видео до конца, текст и до двух кнопок клуба снизу. Нажатие слева /
// справа — назад / дальше, удержание — пауза, свайп вниз и Esc — закрыть. Текст простой (без HTML), ссылки проверены
// сервером (club_guest_profile_clean) и страницей (normalizePage).

type Track = (type: string, meta?: Record<string, unknown>) => void;

const IMAGE_MS = 6000;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const PlayBadge: React.FC = () => (
    <span className="lf-story-play" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg>
    </span>
);

/** Картинка истории. Новые акции грузят 9:16 (ЕРП, место `leadform_story`), старые — 16:9: горизонтальную
 *  показываем целиком, а поля закрывает она же, размытая (12.12.2026, «Сектор», п.4 запроса №1160). */
const StoryImage: React.FC<{ src: string; className: string; lazy?: boolean }> = ({ src, className, lazy }) => {
    const [wide, setWide] = useState(false);
    return (
        <>
            {wide && <img src={src} alt="" aria-hidden="true" className={`${className} lf-story-blur`} />}
            <img src={src} alt="" className={`${className}${wide ? ' lf-story-fit' : ''}`}
                {...(lazy ? { loading: 'lazy' as const, decoding: 'async' as const } : {})}
                onLoad={(e) => { const im = e.currentTarget; setWide(im.naturalWidth > im.naturalHeight * 1.1); }} />
        </>
    );
};

/** Кадр истории: видео акции, одна из её картинок (до 5, 18.12.2026) или текст без картинки. */
interface Slide { p: PagePromo; pi: number; key: string; video: string | null; image: string | null }
const slidesOf = (promos: PagePromo[]): Slide[] => promos.flatMap((p, pi) => {
    const out: Slide[] = [];
    // Видео — первым кадром (картинка акции у него — обложка), доп. картинки — после.
    if (p.video) out.push({ p, pi, key: `${p.id}-v`, video: p.video, image: p.image });
    const pics = p.video ? p.images : [p.image, ...p.images].filter((x): x is string => !!x);
    pics.forEach((src, k) => out.push({ p, pi, key: `${p.id}-${k}`, video: null, image: src }));
    if (!out.length) out.push({ p, pi, key: `${p.id}-t`, video: null, image: null });
    return out;
});
/** Больше полосок не помещается на телефоне — тогда полоски только кадров открытой акции. */
const BARS_MAX = 16;

const Thumb: React.FC<{ p: PagePromo }> = ({ p }) => {
    const cover = p.image || p.images[0];
    if (cover) return <StoryImage src={cover} className="lf-story-media" lazy />;
    // Кадр видео без картинки: первый кадр, без звука и без загрузки всего файла.
    if (p.video) return <video src={`${p.video}#t=0.1`} muted playsInline preload="metadata" className="lf-story-media" aria-hidden="true" tabIndex={-1} />;
    return <span className="lf-story-media lf-story-media--text" aria-hidden="true" />;
};

const StoryViewer: React.FC<{ promos: PagePromo[]; start: number; onClose: () => void; onEvent?: Track }> = ({ promos, start, onClose, onEvent }) => {
    const slides = useMemo(() => slidesOf(promos), [promos]);
    // i — номер кадра (не акции): у акции до 5 картинок, гость листает их как сторис.
    const [i, setI] = useState(() => Math.max(0, slides.findIndex((x) => x.pi === start)));
    const [paused, setPaused] = useState(false);
    const [muted, setMuted] = useState(true);
    const [videoProgress, setVideoProgress] = useState(0);
    const [textOpen, setTextOpen] = useState(false);
    const closeRef = useRef<HTMLButtonElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const holdRef = useRef<number | null>(null);
    const heldRef = useRef(false);
    const touchY = useRef<number | null>(null);
    const slide = slides[Math.min(i, slides.length - 1)];
    const p = slide.p;
    // Текст раскрыт или удержание — история стоит; без автолистания при «уменьшить движение».
    const auto = !reducedMotion();
    const stopped = paused || textOpen;

    // Закрытие после последней — вне обновления состояния (иначе родитель меняется во время отрисовки).
    const next = useCallback(() => {
        if (i + 1 >= slides.length) { onClose(); return; }
        setVideoProgress(0); setTextOpen(false); setI(i + 1);
    }, [i, slides.length, onClose]);
    const prev = useCallback(() => { setVideoProgress(0); setTextOpen(false); setI(Math.max(0, i - 1)); }, [i]);

    // Прокрутка страницы под историей заперта; фокус — на «Закрыть».
    useEffect(() => {
        const html = document.documentElement;
        const prevOverflow = html.style.overflow;
        html.style.overflow = 'hidden';
        closeRef.current?.focus();
        return () => { html.style.overflow = prevOverflow; };
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowRight') next();
            else if (e.key === 'ArrowLeft') prev();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [next, prev, onClose]);

    // Следующая картинка грузится заранее — на медленной сети кадр не мигает пустым.
    useEffect(() => {
        const nx = slides[i + 1];
        if (nx?.image) { const im = new Image(); im.decoding = 'async'; im.src = nx.image; }
    }, [i, slides]);

    useEffect(() => {
        const v = videoRef.current;
        if (!v) return;
        if (stopped) v.pause(); else void v.play().catch(() => { /* автозапуск запрещён — гость нажмёт сам */ });
    }, [stopped, i]);

    // Нажатие: левая треть — назад, остальное — дальше; удержание дольше 250 мс — пауза (отпускание без перехода).
    const onPointerDown = () => {
        heldRef.current = false;
        holdRef.current = window.setTimeout(() => { heldRef.current = true; setPaused(true); }, 250);
    };
    const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (holdRef.current) window.clearTimeout(holdRef.current);
        if (heldRef.current) { setPaused(false); return; }
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX - r.left < r.width / 3) prev(); else next();
    };
    const onPointerCancel = () => { if (holdRef.current) window.clearTimeout(holdRef.current); setPaused(false); };

    const progressOf = (k: number) => (k < i ? 1 : k > i ? 0 : slide.video ? videoProgress : -1);
    const bars = slides.map((x, k) => ({ x, k })).filter(({ x }) => slides.length <= BARS_MAX || x.pi === slide.pi);

    return (
        <div className="lf-story-viewer surface-always-dark" role="dialog" aria-modal="true" aria-label={`Акция: ${p.title}`}
            onTouchStart={(e) => { touchY.current = e.touches[0].clientY; }}
            onTouchEnd={(e) => { if (touchY.current !== null && e.changedTouches[0].clientY - touchY.current > 90) onClose(); touchY.current = null; }}>
            <div className="lf-story-frame">
                {slide.video ? (
                    <video key={slide.key} ref={videoRef} src={slide.video} poster={slide.image || undefined} className="lf-story-full" playsInline muted={muted} autoPlay
                        onPlay={() => onEvent?.('page_promo_video', { i: slide.pi, title: p.title })}
                        onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration) setVideoProgress(v.currentTime / v.duration); }}
                        onEnded={() => (auto ? next() : setVideoProgress(1))} />
                ) : slide.image ? (
                    <StoryImage key={slide.key} src={slide.image} className="lf-story-full" />
                ) : (
                    <span className="lf-story-full lf-story-media--text" aria-hidden="true" />
                )}

                {/* Слой нажатий: под кнопками и текстом, чтобы ссылки нажимались. */}
                <div className="lf-story-tap" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onPointerLeave={onPointerCancel} />

                <div className="lf-story-top">
                    <div className="lf-story-bars" aria-hidden="true">
                        {bars.map(({ x, k }) => {
                            const v = progressOf(k);
                            return (
                                <span key={x.key} className="lf-story-bar">
                                    {v === -1 ? (
                                        <span key={`${x.key}-${i}`} className="lf-story-fill lf-story-fill--run"
                                            style={{ animationDuration: `${IMAGE_MS}ms`, animationPlayState: stopped || !auto ? 'paused' : 'running' }}
                                            onAnimationEnd={next} />
                                    ) : (
                                        <span className="lf-story-fill" style={{ transform: `scaleX(${v})` }} />
                                    )}
                                </span>
                            );
                        })}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                        {slide.video && (
                            <button type="button" className="lf-story-icon" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Включить звук' : 'Выключить звук'}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M11 5L6 9H3v6h3l5 4z" />
                                    {muted ? <path d="M22 9l-6 6M16 9l6 6" /> : <path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" />}
                                </svg>
                            </button>
                        )}
                        <button ref={closeRef} type="button" className="lf-story-icon" onClick={onClose} aria-label="Закрыть">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                        </button>
                    </div>
                </div>

                <div className="lf-story-bottom">
                    <h3 className="lf-story-h">{p.title}</h3>
                    {p.text && (
                        // Текст клуба с абзацами и списками (RichText, без HTML); нажатие раскрывает целиком и ставит историю на паузу.
                        <div role="button" tabIndex={0} className={`lf-story-text${textOpen ? ' is-open' : ''}`} aria-expanded={textOpen}
                            onClick={() => setTextOpen((v) => !v)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTextOpen((v) => !v); } }}>
                            <RichText text={p.text} />
                        </div>
                    )}
                    {p.buttons.length > 0 && (
                        <div className="lf-story-btns" data-n={p.buttons.length}>
                            {p.buttons.map((b, k) => (
                                <a key={k} href={b.url} className={`lf-btn ${k === 0 ? 'lf-btn--accent' : 'lf-btn--glass'}`}
                                    {...(b.url.startsWith('tel:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                                    onClick={() => onEvent?.('page_promo_button', { i: slide.pi, title: p.title, label: b.label })}>{b.label}</a>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export const PromoStories: React.FC<{ promos: PagePromo[]; onEvent?: Track }> = ({ promos, onEvent }) => {
    const [open, setOpen] = useState<number | null>(null);
    const lastTrigger = useRef<HTMLButtonElement | null>(null);

    const openAt = (i: number, el: HTMLButtonElement) => {
        lastTrigger.current = el;
        setOpen(i);
        onEvent?.('page_promo_open', { i, title: promos[i].title, where: 'story' });
    };
    const close = () => {
        setOpen(null);
        requestAnimationFrame(() => lastTrigger.current?.focus());
    };

    return (
        <section aria-labelledby="lf-promos-h" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 id="lf-promos-h" className="lf-h2" style={{ padding: '0 4px' }}>Акции</h2>
            <div className="lf-scroll-x lf-stories" role="list">
                {promos.map((p, i) => (
                    <button key={p.id} type="button" role="listitem" className="lf-story" onClick={(e) => openAt(i, e.currentTarget)}
                        aria-label={`Акция: ${p.title}`}>
                        <Thumb p={p} />
                        <span className="lf-story-scrim" aria-hidden="true" />
                        {p.video && <PlayBadge />}
                        <span className="lf-story-title">{p.title}</span>
                    </button>
                ))}
            </div>
            {open !== null && <StoryViewer promos={promos} start={open} onClose={close} onEvent={onEvent} />}
        </section>
    );
};

export default PromoStories;
