import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PageContacts } from '../../utils/page';
import { SocialIcon } from './PageBlocks';
import { PhoneIcon, WhatsappIcon } from './perkIcons';

// 12.12.2026 «Сектор» (п.6 запроса №1160): кнопка «Контакты» вместо одной ссылки «Связаться». Способы связи клуб
// заполняет в ЕРП → «Страница клуба» → «Контакты»; сервер отдаёт только заполненные и проверенные. Один способ —
// кнопка сразу ведёт туда и так подписана; два и больше — лист «Связаться с клубом» (на компьютере — окно по центру).

type Track = (type: string, meta?: Record<string, unknown>) => void;
type Via = keyof PageContacts;

const MaxIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3a9 9 0 0 0-7.6 13.8L3.5 20.5l3.8-.9A9 9 0 1 0 12 3z" />
        <path d="M8.5 15V9.5l3.5 3.5 3.5-3.5V15" />
    </svg>
);

const ORDER: Via[] = ['phone', 'whatsapp', 'telegram', 'max'];
const LABEL: Record<Via, string> = { phone: 'Позвонить', whatsapp: 'WhatsApp', telegram: 'Telegram', max: 'MAX' };
const ICON: Record<Via, React.ReactNode> = {
    phone: <PhoneIcon />, whatsapp: <WhatsappIcon />, telegram: <SocialIcon kind="telegram" />, max: <MaxIcon />,
};

const contactList = (c: PageContacts): { via: Via; url: string; sub: string | null }[] =>
    ORDER.filter((k) => c[k]).map((k) => ({ via: k, url: c[k]!.url, sub: k === 'phone' ? c.phone!.text : null }));

const linkProps = (url: string) => (url.startsWith('tel:') ? {} : { target: '_blank', rel: 'noopener noreferrer' });

const Sheet: React.FC<{ contacts: PageContacts; isDesktop: boolean; onClose: () => void; onEvent: Track }> = ({ contacts, isDesktop, onClose, onEvent }) => {
    const panelRef = useRef<HTMLDivElement>(null);
    const touchY = useRef<number | null>(null);
    useEffect(() => {
        const html = document.documentElement;
        const prev = html.style.overflow;
        html.style.overflow = 'hidden';
        panelRef.current?.querySelector<HTMLElement>('a, button')?.focus();
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => { html.style.overflow = prev; document.removeEventListener('keydown', onKey); };
    }, [onClose]);
    return (
        <div className={`lf-csheet${isDesktop ? ' is-center' : ''}`} onClick={onClose}>
            <div ref={panelRef} className="lf-csheet-panel" role="dialog" aria-modal="true" aria-labelledby="lf-csheet-h"
                onClick={(e) => e.stopPropagation()}
                onTouchStart={(e) => { touchY.current = e.touches[0].clientY; }}
                onTouchEnd={(e) => { if (touchY.current !== null && e.changedTouches[0].clientY - touchY.current > 80) onClose(); touchY.current = null; }}>
                {!isDesktop && <span className="lf-csheet-grab" aria-hidden="true" />}
                <div className="lf-csheet-head">
                    <h2 id="lf-csheet-h" className="lf-csheet-h">Связаться с клубом</h2>
                    <button type="button" className="lf-csheet-x" onClick={onClose} aria-label="Закрыть">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                    </button>
                </div>
                <div className="lf-csheet-list">
                    {contactList(contacts).map((c) => (
                        <a key={c.via} className="lf-csheet-row" href={c.url} {...linkProps(c.url)}
                            onClick={() => { onEvent('page_contact_click', { via: c.via }); onClose(); }}>
                            <span className="lf-csheet-ico">{ICON[c.via]}</span>
                            <span className="lf-csheet-t">{LABEL[c.via]}{c.sub && <span className="lf-csheet-sub">{c.sub}</span>}</span>
                        </a>
                    ))}
                </div>
            </div>
        </div>
    );
};

/** Кнопка «Контакты» (или прямая ссылка, если способ один) для полосы действий. */
export const ContactButton: React.FC<{ contacts: PageContacts; isDesktop: boolean; onEvent: Track }> = ({ contacts, isDesktop, onEvent }) => {
    const [host, setHost] = useState<HTMLElement | null>(null);
    const open = host !== null;
    const btnRef = useRef<HTMLButtonElement>(null);
    const list = contactList(contacts);
    if (!list.length) return null;
    if (list.length === 1) {
        const c = list[0];
        return (
            <a className="lf-btn lf-act lf-btn--glass" href={c.url} {...linkProps(c.url)} onClick={() => onEvent('page_contact_click', { via: c.via })}>
                {ICON[c.via]}<span className="lf-act-t">{LABEL[c.via]}</span>
            </a>
        );
    }
    const close = () => { setHost(null); requestAnimationFrame(() => btnRef.current?.focus()); };
    return (
        <>
            <button ref={btnRef} type="button" className="lf-btn lf-act lf-btn--glass" aria-haspopup="dialog" aria-label="Контакты"
                onClick={(e) => {
                    // Полоса кнопок с размытием фона запирает position:fixed — лист выносим в корень страницы (там её цвета).
                    setHost((e.currentTarget.closest('.lf-page') as HTMLElement | null) ?? document.body);
                    onEvent('page_contact_open', { n: list.length });
                }}>
                <PhoneIcon /><span className="lf-act-t">Контакты</span>
            </button>
            {open && createPortal(<Sheet contacts={contacts} isDesktop={isDesktop} onClose={close} onEvent={onEvent} />, host!)}
        </>
    );
};

export default ContactButton;
