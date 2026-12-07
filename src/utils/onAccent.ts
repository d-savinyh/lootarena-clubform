/** Тёмный текст на светлом акценте, белый — на тёмном (кнопка и наклейки читаются при любом цвете клуба). */
export const onAccent = (hex: string) => {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!m) return 'var(--brand-on-green)';
    const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32 ? 'var(--brand-on-green)' : 'var(--brand-paper)';
};

