import React, { useMemo, useState } from 'react';
import type { LandingClub } from '../../utils/api';
import type { PageTheme } from '../../utils/page';
import { distanceKm, formatKm } from '../../utils/geo';

// 07.12.2026 профиль клуба (club-profile.md, решение 4): сетевая форма без клуба в ссылке — первый экран выбора клуба.
// Город, адрес и «свободно сейчас» каждого клуба; после выбора страница собирается из профиля и живых блоков этого клуба.
// Ссылка с ?club=<id> и уже выбранный в этой вкладке клуб экран пропускают; сменить клуб — в шапке страницы.

type Track = (type: string, meta?: Record<string, unknown>) => void;

interface Props {
    clubs: LandingClub[];
    networkName: string;
    logoUrl?: string | null;
    theme: PageTheme;
    accent: string;
    onAccent: string;
    isDesktop: boolean;
    /** Клуб, чья страница сейчас загружается (карточка показывает «Открываем…»). */
    loadingId: string | null;
    onSelect: (club: LandingClub) => void;
    onEvent: Track;
}

const giftLabel = (c: LandingClub) =>
    c.gift?.reward_text || (c.gift?.reward_meta?.bonus_amount ? `${c.gift.reward_meta.bonus_amount} бонусов` : null);

const ClubSelectScreen: React.FC<Props> = ({ clubs, networkName, logoUrl, theme, accent, onAccent, isDesktop, loadingId, onSelect, onEvent }) => {
    const [geo, setGeo] = useState<{ lat: number; lng: number } | null>(null);
    const [geoState, setGeoState] = useState<'idle' | 'busy' | 'denied'>('idle');

    // Подарок на карточке — только если у клубов он разный: одинаковый уже написан в оффере.
    const giftsDiffer = useMemo(() => new Set(clubs.map((c) => giftLabel(c) || '')).size > 1, [clubs]);
    const hasCoords = clubs.some((c) => c.lat != null && c.lng != null);

    // Порядок: с геопозицией — от ближнего; без неё — по городам (город — подпись группы, если городов больше одного).
    const groups = useMemo(() => {
        const list = clubs.map((club) => ({
            club,
            km: geo && club.lat != null && club.lng != null ? distanceKm(geo.lat, geo.lng, Number(club.lat), Number(club.lng)) : null,
        }));
        if (geo) return [{ city: null as string | null, items: [...list].sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9)) }];
        const byCity = new Map<string, typeof list>();
        for (const x of list) {
            const k = (x.club.city || '').trim();
            byCity.set(k, [...(byCity.get(k) || []), x]);
        }
        const many = byCity.size > 1;
        return [...byCity.entries()].map(([city, items]) => ({ city: many && city ? city : null, items }));
    }, [clubs, geo]);
    const nearestId = geo ? groups[0]?.items.find((x) => x.km != null)?.club.id ?? null : null;

    const askGeo = () => {
        if (!navigator.geolocation) { setGeoState('denied'); return; }
        setGeoState('busy');
        onEvent('geo_request');
        navigator.geolocation.getCurrentPosition(
            (pos) => { setGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setGeoState('idle'); onEvent('geo_ok'); },
            () => { setGeoState('denied'); onEvent('geo_denied'); },
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 },
        );
    };

    const style = { '--lf-accent': accent, '--lf-on-accent': onAccent } as React.CSSProperties;

    return (
        <div className={`lf-page ${theme === 'light' ? 'surface-always-light' : 'surface-always-dark'}`} data-theme={theme} style={style}>
            <main className="lf-pick" style={{ maxWidth: isDesktop ? 640 : 480 }} aria-busy={!!loadingId}>
                <header className="lf-pick-head">
                    {logoUrl && <img src={logoUrl} alt="" className="lf-pick-logo" />}
                    <span className="lf-pick-net">{networkName}</span>
                </header>
                {/* 18.12.2026: на 320 px кнопка «Ближайший ко мне» стояла справа от заголовка и вылезала за экран
                    (страница ездила вбок) — теперь, если места не хватает, она уходит строкой ниже. */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
                    <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                        <h1 className="lf-pick-title">Выберите клуб</h1>
                        <p className="lf-kicker" style={{ margin: '6px 0 0' }}>Покажем свободные места, цены и подарок этого клуба</p>
                    </div>
                    {hasCoords && !geo && (
                        <button type="button" className="lf-pick-geo" onClick={askGeo} disabled={geoState === 'busy'}>
                            {geoState === 'busy' ? 'Ищем…' : geoState === 'denied' ? 'Геопозиция недоступна' : 'Ближайший ко мне'}
                        </button>
                    )}
                </div>

                {groups.map((g, gi) => (
                    <section key={g.city || `g${gi}`} aria-label={g.city || 'Клубы'} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {g.city && <h2 className="lf-label" style={{ margin: '8px 4px 0' }}>{g.city}</h2>}
                        {g.items.map(({ club, km }) => {
                            const gl = giftsDiffer ? giftLabel(club) : null;
                            const busy = loadingId === club.id;
                            // Адрес «Артем» у клуба в городе Артем — повтор заголовка группы: не показываем.
                            const norm = (s: string | null | undefined) => (s || '').trim().toLowerCase().replace(/ё/g, 'е');
                            const addr = club.address && norm(club.address) !== norm(club.city) ? club.address : null;
                            const place = [addr || (g.city ? null : club.city), km != null ? formatKm(km) : null].filter(Boolean).join(' · ');
                            return (
                                <button key={club.id} type="button" className="lf-card lf-pick-club" disabled={!!loadingId}
                                    aria-label={`${club.name}${club.address ? `, ${club.address}` : ''}`} onClick={() => onSelect(club)}>
                                    <span style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
                                        <span className="lf-pick-name">
                                            {club.name}
                                            {nearestId === club.id && <span className="lf-pick-near">ближе всего</span>}
                                        </span>
                                        {place && <span className="lf-pick-place">{place}</span>}
                                        {(club.free || gl) && (
                                            <span style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                                                {club.free && (
                                                    <span className="lf-pick-free">
                                                        <span className="lf-pick-dot" aria-hidden="true" />
                                                        {club.free.available > 0 ? `Свободно ${club.free.available} из ${club.free.total}` : 'Сейчас всё занято'}
                                                    </span>
                                                )}
                                                {gl && <span className="lf-pick-gift">{gl}</span>}
                                            </span>
                                        )}
                                    </span>
                                    <span className="lf-pick-go" aria-hidden="true">
                                        {busy ? <span className="lf-pick-spin" /> : (
                                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
                                        )}
                                    </span>
                                    {busy && <span className="sr-only">Открываем…</span>}
                                </button>
                            );
                        })}
                    </section>
                ))}
                <footer className="lf-label" style={{ textAlign: 'center', padding: '16px 0 8px' }}>Страница клуба на Loot Arena</footer>
            </main>
        </div>
    );
};

export default ClubSelectScreen;
