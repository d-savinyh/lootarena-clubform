import React from 'react';
import type { PerkIconId } from '../../utils/page';

// Значки «Преимуществ» под шапкой и значки кнопок страницы — один набор, линия 1.75, цвет — currentColor.
// Тот же набор (id и пути) в ЕРП: components/erp/leadforms/leadFormPerks.tsx — менять парой.
const PATHS: Record<PerkIconId, React.ReactNode> = {
    pc: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
    gamepad: <path d="M7 6h10a4 4 0 0 1 4 4v4a3 3 0 0 1-5.2 2L14 14h-4l-1.8 2A3 3 0 0 1 3 14v-4a4 4 0 0 1 4-4zM7 10h3M8.5 8.5v3M16 10.5h.01M18 12.5h.01" />,
    food: <path d="M6 4h12l-1.5 16h-9zM6.5 9h11" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    wifi: <><path d="M2 9a15 15 0 0 1 20 0M5 12.5a10.5 10.5 0 0 1 14 0M8.5 16a5.5 5.5 0 0 1 7 0" /><path d="M12 19.5h.01" /></>,
    trophy: <path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 14v4M8 20h8" />,
    parking: <><rect x="4" y="3" width="16" height="18" rx="3" /><path d="M10 17V8h3a3 3 0 0 1 0 6h-3" /></>,
    vip: <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />,
    gift: <path d="M3 8h18v4H3zM12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />,
    monitor: <><rect x="2" y="6" width="20" height="11" rx="2" /><path d="M7 21h10M12 17v4M6 11h3l1.5-2 2 4 1.5-2h3" /></>,
    sofa: <path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 18v2M18 18v2" />,
    headset: <><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="14" width="4" height="6" rx="1.5" /><rect x="17" y="14" width="4" height="6" rx="1.5" /></>,
};

export const hasPerkIcon = (id: string): id is PerkIconId => Object.prototype.hasOwnProperty.call(PATHS, id);

export const PerkIcon: React.FC<{ id: PerkIconId; size?: number }> = ({ id, size = 20 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {PATHS[id]}
    </svg>
);

// Значки кнопок «Забронировать» / «Связаться».
export const CalendarIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /><path d="M8.5 14.5l2.2 2.2 4.3-4.4" />
    </svg>
);
export const PhoneIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
    </svg>
);
export const WhatsappIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.3z" /><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.8-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z" />
    </svg>
);
