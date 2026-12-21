import React, { useEffect, useMemo, useRef, useState } from 'react';
import { resetCookieChoice } from '../../utils/cookieConsent';
import type { ClubLanding } from '../../utils/api';
import { clubSocialLinks } from '../../utils/socialLinks';
import type { LandingPageDesign, PageActions, PageBlockType } from '../../utils/page';
import { ClubsBlock, FreeNowBlock, GalleryBlock, MapBlock, PricesBlock, SocialBlock, SocialIcon, VideoBlock } from './PageBlocks';
import { PromoStories } from './PromoStories';
import { GiftVideos } from './GiftVideos';
import { onAccent } from '../../utils/onAccent';
import { ContactButton } from './ContactSheet';
import { CalendarIcon, PerkIcon, hasPerkIcon, PhoneIcon, WhatsappIcon } from './perkIcons';
import { keepNumbers } from '../../utils/typo';
import { BlockBoundary } from '../ErrorBoundary';

// Лид-формы 2.0: страница клуба по теме и блокам из настроек формы (offer_config.page).
// Логика заявки, возраста, сетевой формы и экрана успеха остаётся в LandingPage — сюда приходят готовые
// элементы (оффер, выбор филиала, подарок, форма), а эта раскладка только расставляет их и блоки.

type Track = (type: string, meta?: Record<string, unknown>) => void;

interface Props {
    page: LandingPageDesign;
    club: ClubLanding['club'];
    accent: string;
    coverUrl?: string | null;
    isDesktop: boolean;
    offer: React.ReactNode;
    clubPicker: React.ReactNode;
    giftCard: React.ReactNode;
    form: React.ReactNode;
    error: React.ReactNode;
    /** Сетевая форма до выбора филиала: адреса и соцсетей ещё нет. */
    hideClubDetails: boolean;
    onEvent: Track;
    /** В форме есть подарок: подпись раздела «Подарок» и кнопки «Забрать подарок». */
    hasGift: boolean;
    /** Экран успеха открыт: нижняя панель кнопок на нём не нужна. */
    successOpen: boolean;
    /** Сетевая форма после выбора клуба: «Сменить клуб» в шапке (07.12.2026). */
    onChangeClub?: (() => void) | null;
}

const SECTION_LABELS: Record<PageBlockType, string> = {
    free: 'Свободно сейчас', prices: 'Цены', promos: 'Акции', gallery: 'Галерея', video: 'Видео',
    map: 'Карта и адрес', social: 'Соцсети', clubs: 'Наши клубы',
};

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
};

/** Значок кнопки «Связаться» по ссылке: телефон / Telegram / VK / WhatsApp / сайт (настройки нет — берётся из `page.actions.contact`). */
const contactIcon = (url: string): React.ReactNode => {
    if (url.startsWith('tel:')) return <PhoneIcon />;
    let host = '';
    try { host = new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { /* не ссылка — значок сайта */ }
    if (/(^|\.)(t\.me|telegram\.me|telegram\.org)$/.test(host)) return <SocialIcon kind="telegram" />;
    if (/(^|\.)(vk\.com|vk\.ru|vk\.me)$/.test(host)) return <SocialIcon kind="vk" />;
    if (/(^|\.)(wa\.me|whatsapp\.com)$/.test(host)) return <WhatsappIcon />;
    return <SocialIcon kind="website" />;
};

/** Значок подарка справа от «Связаться»: раз в ~7 с мягко покачивается (без движения при prefers-reduced-motion). */
const GiftNudge: React.FC<{ onClick: () => void }> = ({ onClick }) => (
    <button type="button" className="lf-btn lf-btn--glass lf-gift-btn" aria-label="Забрать подарок" onClick={onClick}>
        <PerkIcon id="gift" size={22} />
    </button>
);

/** «Забронировать» (акцентная) и «Связаться» (стеклянная): подписи фиксированные, значок — по типу связи, ссылку проверили сервер и страница. */
const ActionButtons: React.FC<{ actions: PageActions; onEvent: Track; onGift?: (() => void) | null; isDesktop: boolean }> = ({ actions, onEvent, onGift, isDesktop }) => {
    const link = (a: { url: string }, label: string, cls: string, ev: string, icon: React.ReactNode) => (
        <a className={`lf-btn lf-act ${cls}`} href={a.url} onClick={() => onEvent(ev)} aria-label={label}
            {...(a.url.startsWith('tel:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>{icon}<span className="lf-act-t">{label}</span></a>
    );
    return (
        <>
            {actions.book && link(actions.book, 'Забронировать', 'lf-btn--accent', 'page_book_click', <CalendarIcon />)}
            {actions.contacts
                ? <ContactButton contacts={actions.contacts} isDesktop={isDesktop} onEvent={onEvent} />
                : actions.contact && link(actions.contact, 'Связаться', 'lf-btn--glass', 'page_contact_click', contactIcon(actions.contact.url))}
            {onGift && <GiftNudge onClick={onGift} />}
        </>
    );
};

const PerksRow: React.FC<{ perks: LandingPageDesign['perks'] }> = ({ perks }) => perks.length ? (
    <ul className="lf-perks" aria-label="Преимущества клуба">
        {perks.map((p, i) => (
            <li key={i} className="lf-perk">{hasPerkIcon(p.icon) && <span className="lf-perk-ico"><PerkIcon id={p.icon} size={18} /></span>}<span>{keepNumbers(p.text)}</span></li>
        ))}
    </ul>
) : null;

const hoursText = (wh: unknown): string | null => {
    if (!wh) return null;
    if (typeof wh === 'string') return wh;
    const w = wh as { is24_7?: boolean; days?: Record<string, { open?: string; close?: string }> };
    if (w.is24_7) return 'Открыто круглосуточно';
    const first = w.days ? Object.values(w.days)[0] : undefined;
    return first?.open && first?.close ? `${first.open} — ${first.close}` : null;
};

const PageLanding: React.FC<Props> = ({ page, club, accent, coverUrl, isDesktop, offer, clubPicker, giftCard, form, error, hideClubDetails, onEvent, hasGift, successOpen, onChangeClub }) => {
    const theme = page.theme;
    const hours = hideClubDetails ? null : hoursText(club.workingHours);
    const address = hideClubDetails ? null : club.address;
    // Соцсети карточки клуба + профиля; при совпадении типа главнее профиль (07.12.2026). Раньше профиль
    // заменял карточку целиком, и VK/Telegram клуба пропадали, если в профиле сети их не было («Сектор» 18.12).
    const social = hideClubDetails ? [] : clubSocialLinks({ ...(club.socialLinks || {}), ...(page.socials || {}) });
    const cover = coverUrl || page.gallery[0] || null;
    // Видео «у подарка» уже стоит кнопкой под формой — в блоке «Видео клуба» его не повторяем
    // («Сектор» 18.12.2026: одно видео сети с пометкой «у подарка» показывалось дважды).
    const giftUrls = new Set((page.giftVideos || []).map((g) => g.url));
    const clubVideo = [page.video, ...(page.videos || [])].find((v) => v && !giftUrls.has(v.url)) || null;
    // Цвет кнопок соцсетей: null — нейтральные; 'accent' — цвет кнопки страницы; '#RRGGBB' — свой из палитры мастера.
    const socialBg = page.socialColor === 'accent' ? accent : page.socialColor;
    const socialTone = socialBg ? { bg: socialBg, fg: onAccent(socialBg) } : null;

    const block = (type: PageBlockType): React.ReactNode => {
        switch (type) {
            case 'free': return page.free ? <FreeNowBlock key={type} free={page.free} hall={page.hall} compact={theme === 'photo' || isDesktop} showSpecs={page.freeSpecs} onEvent={onEvent} /> : null;
            case 'promos': return page.promos ? <PromoStories key={type} promos={page.promos} onEvent={onEvent} /> : null;
            case 'prices': return page.prices ? <PricesBlock key={type} prices={page.prices} currency={club.currency} onEvent={onEvent} /> : null;
            case 'gallery': return page.gallery.length ? <GalleryBlock key={type} images={page.gallery} theme={theme} desktop={isDesktop} onEvent={onEvent} /> : null;
            case 'video': return clubVideo ? <VideoBlock key={type} video={clubVideo} fallbackPoster={page.gallery[0] || cover || undefined} onEvent={onEvent} /> : null;
            case 'map': return page.map && !hideClubDetails
                ? <MapBlock key={type} map={page.map} theme={theme} address={address} hours={hours} clubName={club.name} logoUrl={club.avatarUrl} onEvent={onEvent} />
                : null;
            case 'social': return social.length ? <SocialBlock key={type} links={social} tone={socialTone} onEvent={onEvent} /> : null;
            case 'clubs': return page.clubs && !hideClubDetails ? <ClubsBlock key={type} clubs={page.clubs} onEvent={onEvent} /> : null;
            default: return null;
        }
    };
    const offerWithPerks = <>{offer}<PerksRow perks={page.perks} /></>;
    const blockList = page.blocks.map((type) => ({ type, node: block(type) })).filter((b) => b.node);
    const formAtBottom = page.formAt === 'bottom';
    const formLabel = hasGift ? 'Подарок' : 'Заявка';

    // Разделы страницы по порядку: из них собираются меню и отслеживание «дошёл до блока».
    const sections = useMemo(() => {
        const list = blockList.map((b) => ({ id: `lf-sec-${b.type}`, key: b.type as string, label: SECTION_LABELS[b.type] }));
        const formSec = { id: 'lf-sec-form', key: 'form', label: formLabel };
        return formAtBottom ? [...list, formSec] : [formSec, ...list];
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [blockList.map((b) => b.type).join(','), formAtBottom, formLabel]);

    const blocks = blockList.map((b) => (
        // Ошибка в одном блоке убирает только его — оффер и форма заявки остаются (ErrorBoundary.tsx).
        <div key={b.type} id={`lf-sec-${b.type}`} data-lf-sec={b.type} className="lf-sec"><BlockBoundary name={b.type} resetKey={page}>{b.node}</BlockBoundary></div>
    ));
    const formSection = (
        <div id="lf-sec-form" data-lf-sec="form" className="lf-sec" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {giftCard}
            {form}
            <GiftVideos videos={page.giftVideos} onEvent={onEvent} />
            {error}
        </div>
    );

    const actions = page.actions;
    const hasBar = page.menu;
    const barH = hasBar ? 56 : 0;
    // Нижняя панель — только телефон; на компьютере те же кнопки в верхней полосе (с меню) или рядом с оффером.
    const bottomBar = !!actions && !isDesktop;
    const [typing, setTyping] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [formOnScreen, setFormOnScreen] = useState(false);
    const [activeSec, setActiveSec] = useState<string | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    // Компьютер, «форма внизу»: правая колонка с формой липкая. Выше экрана — липнет низом (top уходит в минус),
    // чтобы низ формы с кнопкой не прятался за краем окна.
    const railRef = useRef<HTMLDivElement>(null);
    const [railTop, setRailTop] = useState(barH + 16);
    useEffect(() => {
        const el = railRef.current;
        if (!isDesktop || !formAtBottom || !el) return;
        const calc = () => setRailTop(Math.min(barH + 16, window.innerHeight - el.offsetHeight - 16));
        calc();
        const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(calc) : null;
        ro?.observe(el);
        window.addEventListener('resize', calc);
        return () => { ro?.disconnect(); window.removeEventListener('resize', calc); };
    }, [isDesktop, formAtBottom, barH]);
    const toggleRef = useRef<HTMLButtonElement>(null);
    const seenRef = useRef(new Set<string>());
    const evRef = useRef(onEvent);
    evRef.current = onEvent;
    const barVisible = bottomBar && !typing && !successOpen;

    // Значок подарка не нужен, пока форма подарка уже на экране.
    useEffect(() => {
        if (typeof IntersectionObserver === 'undefined') return;
        const el = document.getElementById('lf-sec-form');
        if (!el) return;
        const io = new IntersectionObserver(([e]) => {
            setFormOnScreen(e.isIntersecting && (e.intersectionRatio >= 0.3 || e.intersectionRect.height >= window.innerHeight * 0.35));
        }, { threshold: [0, 0.1, 0.3, 0.6, 1] });
        io.observe(el);
        return () => io.disconnect();
    }, [isDesktop, formAtBottom]);
    const goGift = hasGift && !successOpen && !formOnScreen
        ? () => { onEvent('page_jump_form', { from: 'gift_icon' }); scrollToSection('lf-sec-form'); }
        : null;

    // Панель прячется, пока в фокусе поле формы (клавиатура закрывает пол-экрана).
    useEffect(() => {
        if (!bottomBar) return;
        const isField = (el: EventTarget | null) => el instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
        const on = (e: FocusEvent) => { if (isField(e.target)) setTyping(true); };
        const off = () => setTyping(false);
        document.addEventListener('focusin', on);
        document.addEventListener('focusout', off);
        return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off); };
    }, [bottomBar]);

    // Высота панели нужна плашке cookie (встаёт над ней) — через переменную документа.
    useEffect(() => {
        const root = document.documentElement;
        root.style.setProperty('--lf-actions-h', barVisible ? '72px' : '0px');
        return () => { root.style.removeProperty('--lf-actions-h'); };
    }, [barVisible]);

    // «Дошёл до блока»: блок виден не меньше чем наполовину (или занимает полэкрана, если сам выше экрана) — один раз за загрузку.
    useEffect(() => {
        if (typeof IntersectionObserver === 'undefined') return;
        const seen = seenRef.current;
        const io = new IntersectionObserver((entries) => {
            for (const e of entries) {
                const key = (e.target as HTMLElement).dataset.lfSec;
                if (!key || seen.has(key) || !e.isIntersecting) continue;
                if (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= window.innerHeight * 0.5) {
                    seen.add(key);
                    io.unobserve(e.target);
                    evRef.current('block_view', { block: key });
                }
            }
        }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
        rootRef.current?.querySelectorAll('[data-lf-sec]').forEach((el) => io.observe(el));
        return () => io.disconnect();
    }, [sections, isDesktop]);

    // Меню: текущий раздел — тот, чей верх ближе всего к нижнему краю полосы (но уже не ниже неё).
    useEffect(() => {
        if (!page.menu) return;
        let raf = 0;
        const calc = () => {
            raf = 0;
            let best: string | null = null;
            let bestTop = -Infinity;
            for (const s of sections) {
                const el = document.getElementById(s.id);
                const top = el ? el.getBoundingClientRect().top : Infinity;
                if (top <= barH + 24 && top > bestTop) { best = s.id; bestTop = top; }
            }
            setActiveSec(best);
        };
        const onScroll = () => { if (!raf) raf = requestAnimationFrame(calc); };
        calc();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => { window.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf); };
    }, [page.menu, sections, barH]);

    useEffect(() => {
        if (!menuOpen) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenuOpen(false); toggleRef.current?.focus(); } };
        const onDown = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest?.('.lf-topbar')) setMenuOpen(false); };
        document.addEventListener('keydown', onKey);
        document.addEventListener('mousedown', onDown);
        return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
    }, [menuOpen]);

    const topBar = hasBar ? (
        <header className="lf-topbar" style={page.theme === 'photo' ? { marginBottom: -barH } : undefined}>
            <div className="lf-topbar-in">
                {club.avatarUrl && <img src={club.avatarUrl} alt="" style={{ width: 32, height: 32, objectFit: 'contain', flexShrink: 0, borderRadius: 8 }} />}
                <span className="lf-topbar-name">{club.name}</span>
                {onChangeClub && theme === 'photo' && (
                    <button type="button" className="lf-btn lf-btn--glass" style={{ height: 36, padding: '0 12px', fontSize: 13 }}
                        onClick={() => { onEvent('page_club_change'); onChangeClub(); }}>Сменить</button>
                )}
                {actions && isDesktop && <ActionButtons actions={actions} onEvent={onEvent} onGift={goGift} isDesktop={isDesktop} />}
                <button ref={toggleRef} type="button" className="lf-btn lf-burger" aria-label="Разделы страницы" aria-expanded={menuOpen} aria-controls="lf-menu"
                    onClick={() => { setMenuOpen((v) => { if (!v) onEvent('page_menu_open'); return !v; }); }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                        {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
                    </svg>
                </button>
            </div>
            {menuOpen && (
                <nav id="lf-menu" className="lf-menu" aria-label="Разделы страницы" style={{ right: 'max(var(--brand-space-4), calc((100vw - 1200px) / 2 + var(--brand-space-4)))' }}>
                    {sections.map((s) => (
                        <button key={s.id} type="button" aria-current={activeSec === s.id}
                            onClick={() => { onEvent('page_menu_jump', { to: s.key }); setMenuOpen(false); scrollToSection(s.id); }}>
                            {s.label}
                        </button>
                    ))}
                    {social.length > 0 && (
                        <div className="lf-menu-soc" role="group" aria-label="Клуб в соцсетях">
                            {social.map((l) => (
                                <a key={l.kind} href={l.url} target="_blank" rel="noopener noreferrer" aria-label={l.label} title={l.label}
                                    onClick={() => onEvent('page_social_click', { net: l.kind, where: 'menu' })}>
                                    <SocialIcon kind={l.kind} size={22} />
                                </a>
                            ))}
                        </div>
                    )}
                </nav>
            )}
        </header>
    ) : null;

    // Без меню на компьютере кнопки стоят рядом с оффером; на телефоне их держит нижняя панель.
    const actionsRow = actions && isDesktop && !hasBar
        ? <div className="lf-actions-row"><ActionButtons actions={actions} onEvent={onEvent} onGift={goGift} isDesktop={isDesktop} /></div> : null;
    const jumpButton = formAtBottom && !isDesktop ? (
        <button type="button" className="lf-btn lf-btn--accent" style={{ width: '100%', height: 52 }}
            onClick={() => { onEvent('page_jump_form'); scrollToSection('lf-sec-form'); }}>
            {hasGift ? 'Забрать подарок' : 'Оставить заявку'}
        </button>
    ) : null;

    const logo = (size: number) => club.avatarUrl ? (
        <img src={club.avatarUrl} alt={`Логотип ${club.name}`} style={{ width: size, height: size, objectFit: 'contain', flexShrink: 0, borderRadius: size > 48 ? 16 : 12 }} />
    ) : null;

    const switchBtn = onChangeClub ? (
        <button type="button" className="lf-club-switch" onClick={() => { onEvent('page_club_change'); onChangeClub(); }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 7h11l-3-3M17 17H6l3 3" /></svg>
            Сменить клуб
        </button>
    ) : null;

    // Имя и адрес — не больше двух строк каждое (полностью адрес — в блоке карты): длинные шли по 4 строки
    // и на шапке «Ночь» залезали на светлую часть фото («Сектор» 18.12.2026).
    const nameBlock = (light = false) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <div className="lf-clamp-2" style={{ fontSize: 19, fontWeight: 600, lineHeight: 1.2 }}>{club.name}</div>
            {(address || hours) && (
                <div className="lf-clamp-2" style={{ fontSize: 14, fontWeight: 500, lineHeight: 1.3, color: light ? 'var(--lf-muted)' : 'var(--brand-ink-muted)' }}>
                    {[address, hours].filter(Boolean).join(' · ')}
                </div>
            )}
            {switchBtn}
        </div>
    );

    // Шапка темы «Ночь»: фото карточкой, логотип и имя на затемнении. Подпись — в потоке у нижнего края: если имя
    // и адрес выше обычного, карточка растёт, а не наезжает текстом на светлую часть фото.
    const nightHeader = (
        <div style={{ position: 'relative', minHeight: isDesktop ? 280 : 236, borderRadius: 28, overflow: 'hidden', background: 'var(--lf-surface)', display: 'flex', alignItems: 'flex-end' }}>
            {cover && <img src={cover} alt={`Зал клуба ${club.name}`} fetchPriority="high" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, color-mix(in srgb, var(--brand-night) 0%, transparent) 22%, color-mix(in srgb, var(--brand-night) 72%, transparent) 58%, color-mix(in srgb, var(--brand-night) 95%, transparent) 100%)' }} />
            <div style={{ position: 'relative', width: '100%', padding: 16, paddingTop: 72, display: 'flex', alignItems: 'center', gap: 12, color: 'var(--brand-on-photo)' }}>
                {logo(52)}
                {nameBlock()}
            </div>
        </div>
    );

    // Шапка «Светлой»: логотип на тёмной плитке + имя, обложка — отдельной карточкой ниже.
    const lightHeader = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '0 4px' }}>
                {club.avatarUrl && (
                    <div style={{ width: 64, height: 64, borderRadius: 'var(--brand-radius-inner)', background: 'var(--brand-night)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        {logo(46)}
                    </div>
                )}
                {nameBlock(true)}
            </div>
            {cover && <img src={cover} alt={`Зал клуба ${club.name}`} fetchPriority="high" style={{ width: '100%', height: isDesktop ? 260 : 200, objectFit: 'cover', borderRadius: 28, display: 'block' }} />}
        </div>
    );

    // «Фото на весь экран»: первый экран — фото клуба, оффер и форма начинаются поверх затемнения.
    const photoHero = (
        <div style={{ position: 'relative', height: isDesktop ? 460 : '58vh', minHeight: isDesktop ? undefined : 340, overflow: 'hidden', background: 'var(--lf-surface)' }}>
            {cover && <img src={cover} alt={`Зал клуба ${club.name}`} fetchPriority="high" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '30% center' }} />}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(175deg, color-mix(in srgb, var(--brand-night) 55%, transparent) 0%, color-mix(in srgb, var(--brand-night) 5%, transparent) 24%, color-mix(in srgb, var(--brand-night) 25%, transparent) 45%, color-mix(in srgb, var(--brand-night) 100%, transparent) 100%)' }} />
            {!hasBar && <div style={{ position: 'absolute', top: 20, left: 16, right: 16, maxWidth: 1200, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 10, color: 'var(--brand-on-photo)' }}>
                {logo(40)}
                <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}><span className="lf-clamp-2" style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.25 }}>{club.name}</span>{switchBtn}</div>
                {hours && <span style={{ height: 28, padding: '0 12px', borderRadius: 999, background: 'var(--brand-surface-glass)', display: 'inline-flex', alignItems: 'center', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>{hours === 'Открыто круглосуточно' ? '24/7' : hours}</span>}
            </div>}
        </div>
    );

    const main = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {offerWithPerks}
            {clubPicker}
            {jumpButton}
            {!formAtBottom && formSection}
        </div>
    );
    const footer = (
        <footer style={{ padding: '24px 0 8px', textAlign: 'center' }} className="lf-label">Страница клуба на Loot Arena<br /><button type="button" onClick={resetCookieChoice} style={{ background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', fontSize: 12, marginTop: 4 }}>Настроить cookie</button></footer>
    );

    // Тема документа «Плитка» на всю страницу: «Светлая» — светлые токены, «Ночь»/«Фото» — тёмные (brand.css).
    const pageClass = `lf-page ${theme === 'light' ? 'surface-always-light' : 'surface-always-dark'}`;

    const style = {
        '--lf-accent': accent,
        '--lf-on-accent': onAccent(accent),
        '--lf-bar-h': `${barH}px`,
        ...(barVisible || bottomBar ? { paddingBottom: 'calc(72px + env(safe-area-inset-bottom))' } : {}),
    } as React.CSSProperties;

    const actionsBar = bottomBar && actions && !successOpen ? (
        <div className="lf-actions-bar" data-n={actions.book && (actions.contact || actions.contacts) ? 2 : 1} style={typing ? { display: 'none' } : undefined}><ActionButtons actions={actions} onEvent={onEvent} onGift={goGift} isDesktop={isDesktop} /></div>
    ) : null;

    // ── Компьютер: слева — шапка, оффер и выбор филиала; справа сразу подарок и номер телефона
    // (заявка — на первом экране), ниже — блоки страницы. Левая колонка не липкая: высота оффера у клубов
    // разная, и липкая колонка выше экрана прятала бы свой низ. Липкая — только правая при «форме внизу». ──
    if (isDesktop) {
        return (
            <div ref={rootRef} className={pageClass} data-theme={theme} style={style}>
                {topBar}
                {theme === 'photo' && photoHero}
                <div style={{
                    maxWidth: 1200, margin: theme === 'photo' ? '-200px auto 0' : '0 auto', padding: '32px 32px 40px', position: 'relative',
                    display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 32, alignItems: 'start',
                }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        {theme === 'night' && nightHeader}
                        {theme === 'light' && lightHeader}
                        {offerWithPerks}
                        {clubPicker}
                        {actionsRow}
                        {formAtBottom && blocks.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 16 }}>{blocks}</div>}
                        {formAtBottom && footer}
                    </div>
                    {/* «Форма внизу»: блоки уходят в левую колонку, справа остаётся одна форма — она едет вместе с
                        прокруткой, иначе ниже первого экрана справа пустой столбец («Сектор» 21.12.2026). Форма выше
                        экрана липнет низом (railTop); подвал — в левой колонке. */}
                    <div ref={railRef} style={formAtBottom
                        ? { display: 'flex', flexDirection: 'column', gap: 16, position: 'sticky', top: railTop }
                        : { display: 'flex', flexDirection: 'column', gap: 16 }}>
                        {formSection}
                        {!formAtBottom && blocks}
                        {!formAtBottom && footer}
                    </div>
                </div>
            </div>
        );
    }

    // ── Телефон: одна колонка, первым экраном — шапка, оффер и номер телефона. ──
    return (
        <div ref={rootRef} className={pageClass} data-theme={theme} style={style}>
            {topBar}
            {theme === 'photo' && photoHero}
            <div style={{ maxWidth: 480, margin: theme === 'photo' ? '-140px auto 0' : '0 auto', padding: '16px 16px 32px', position: 'relative', display: 'flex', flexDirection: 'column', gap: 16 }}>
                {theme === 'night' && nightHeader}
                {theme === 'light' && lightHeader}
                {main}
                {blocks.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 16 }}>{blocks}</div>}
                {formAtBottom && <div style={{ marginTop: 16 }}>{formSection}</div>}
                {footer}
            </div>
            {actionsBar}
        </div>
    );
};

export default PageLanding;
