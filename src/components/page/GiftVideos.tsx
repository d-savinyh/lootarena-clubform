import React, { useEffect, useRef, useState } from 'react';
import type { PageVideo } from '../../utils/page';

// 12.12.2026 «Сектор» (п.8 запроса №1160): видео-инструкции рядом с подарком. Клуб помечает видео профиля
// «Показывать у подарка» (ЕРП → «Страница клуба»), страница ставит под формой кнопки «▶ название», видео
// открывается на весь экран прямо на странице (без YouTube). Видео — только файлы клуба/сети, проверенные
// сервером (club_guest_profile_public).

type Track = (type: string, meta?: Record<string, unknown>) => void;

const PlayGlyph: React.FC = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
);

const VideoViewer: React.FC<{ video: PageVideo; onClose: () => void }> = ({ video, onClose }) => {
    const closeRef = useRef<HTMLButtonElement>(null);
    const touchY = useRef<number | null>(null);
    useEffect(() => {
        const html = document.documentElement;
        const prev = html.style.overflow;
        html.style.overflow = 'hidden';
        closeRef.current?.focus();
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => { html.style.overflow = prev; document.removeEventListener('keydown', onKey); };
    }, [onClose]);
    return (
        <div className="lf-story-viewer surface-always-dark" role="dialog" aria-modal="true" aria-label={video.title || 'Видео клуба'}
            onTouchStart={(e) => { touchY.current = e.touches[0].clientY; }}
            onTouchEnd={(e) => { if (touchY.current !== null && e.changedTouches[0].clientY - touchY.current > 90) onClose(); touchY.current = null; }}>
            <div className="lf-story-frame">
                <video src={video.url} poster={video.poster || undefined} className="lf-story-full" playsInline controls autoPlay />
                <div className="lf-story-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="lf-gift-video-h">{video.title || 'Видео клуба'}</span>
                        <button ref={closeRef} type="button" className="lf-story-icon" onClick={onClose} aria-label="Закрыть">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export const GiftVideos: React.FC<{ videos: PageVideo[]; onEvent?: Track }> = ({ videos, onEvent }) => {
    const [open, setOpen] = useState<number | null>(null);
    const lastTrigger = useRef<HTMLButtonElement | null>(null);
    if (!videos.length) return null;
    const close = () => { setOpen(null); requestAnimationFrame(() => lastTrigger.current?.focus()); };
    return (
        <div className="lf-gift-videos" role="group" aria-label="Видео о подарке">
            {videos.map((v, i) => (
                <button key={v.url} type="button" className="lf-btn lf-btn--glass lf-gift-video"
                    onClick={(e) => { lastTrigger.current = e.currentTarget; setOpen(i); onEvent?.('page_gift_video', { i, title: v.title }); }}>
                    <span className="lf-gift-video-play"><PlayGlyph /></span>
                    <span className="lf-gift-video-t">{v.title || 'Как забрать подарок'}</span>
                </button>
            ))}
            {open !== null && videos[open] && <VideoViewer video={videos[open]} onClose={close} />}
        </div>
    );
};

export default GiftVideos;
