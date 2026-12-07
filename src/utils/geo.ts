/** Расстояние по прямой, км. Нужна не точность, а порядок «какой ближе». */
export const distanceKm = (aLat: number, aLng: number, bLat: number, bLng: number) => {
    const R = 6371;
    const dLat = ((bLat - aLat) * Math.PI) / 180;
    const dLng = ((bLng - aLng) * Math.PI) / 180;
    const la1 = (aLat * Math.PI) / 180;
    const la2 = (bLat * Math.PI) / 180;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
};

/** «350 м», «2,4 км», «18 км». */
export const formatKm = (km: number) =>
    km < 1 ? `${Math.round(km * 1000)}\u00a0м` : `${km.toFixed(km < 10 ? 1 : 0).replace('.', ',')}\u00a0км`;
