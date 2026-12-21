// Только локальная разработка (import.meta.env.DEV): `?dev_page=night|photo|light` подставляет вид страницы
// поверх НАСТОЯЩЕГО ответа get_landing — проверить темы и блоки без правки формы в боевой БД.
// В прод-сборку не попадает: импорт стоит за `import.meta.env.DEV`.
// Данные — «Убежище 78 Легенда» 26.10.2026: свободно — из fn_app_club_load, цены — из справочника кассы.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- сырой ответ ручки, разбирается normalizePage
const HALL_FIXTURE: any = {"plan": {"size": {"h": 10, "w": 20.8}, "doors": [{"w": 0.9, "at": [8, 2]}, {"w": 0.9, "at": [5.3, 6]}, {"w": 0.9, "at": [6.5, 10.5]}, {"w": 0.9, "at": [18.7, 5.5]}, {"w": 0.9, "at": [21.1, 2]}, {"w": 0.9, "at": [14.55, 3.1]}, {"w": 1, "at": [14.05, 2.6]}, {"w": 1, "at": [18.7, 2]}, {"w": 1, "at": [17.6, 5.52]}, {"w": 1, "at": [12.87, 7]}, {"w": 1, "at": [0.79, 0]}, {"w": 0.9, "at": [18.4, 4]}], "rooms": [{"id": "rnx7y5", "name": "VIP", "poly": [[12, 7], [20.8, 7], [20.8, 10], [12, 10]], "type": "room", "zone": 3}, {"id": "rjmw3e", "name": "W / C", "poly": [[16, 4], [20.8, 4], [20.8, 7], [16, 7]], "type": "room"}, {"id": "rcanrr", "name": "DUO", "poly": [[12, 0], [16.1, 0], [16.1, 2.6], [12, 2.6]], "type": "room", "zone": 2}, {"id": "rumnb7", "name": "DUO", "poly": [[18.7, 0], [20.8, 0], [20.8, 4], [18.7, 4]], "type": "room", "zone": 2}], "seats": [{"n": "21", "s": "free", "x": 12.8, "y": 9.04, "z": 3, "rot": 180}, {"n": "22", "s": "free", "x": 14.46, "y": 9.04, "z": 3, "rot": 180}, {"n": "23", "s": "busy", "x": 16.13, "y": 9.04, "z": 3, "rot": 180}, {"n": "24", "s": "free", "x": 17.79, "y": 9.04, "z": 3, "rot": 180}, {"n": "25", "s": "busy", "x": 19.45, "y": 9.04, "z": 3, "rot": 180}, {"n": "17", "s": "busy", "x": 13.3, "y": 0.95, "z": 2, "rot": 0}, {"n": "18", "s": "busy", "x": 15.1, "y": 0.95, "z": 2, "rot": 0}, {"n": "19", "s": "busy", "x": 20, "y": 1.05, "z": 2, "rot": 90}, {"n": "20", "s": "busy", "x": 20, "y": 2.8, "z": 2, "rot": 90}, {"n": "1", "s": "free", "x": 8, "y": 0.94, "z": 1, "rot": 0}, {"n": "2", "s": "free", "x": 9.57, "y": 0.94, "z": 1, "rot": 0}, {"n": "3", "s": "busy", "x": 11.15, "y": 0.94, "z": 1, "rot": 0}, {"n": "4", "s": "free", "x": 8.9, "y": 6.49, "z": 1, "rot": 0}, {"n": "5", "s": "free", "x": 7.3, "y": 6.49, "z": 1, "rot": 0}, {"n": "6", "s": "busy", "x": 5.7, "y": 6.49, "z": 1, "rot": 0}, {"n": "7", "s": "busy", "x": 4.1, "y": 6.49, "z": 1, "rot": 0}, {"n": "8", "s": "busy", "x": 2.5, "y": 6.49, "z": 1, "rot": 0}, {"n": "9", "s": "busy", "x": 0.9, "y": 6.49, "z": 1, "rot": 0}, {"n": "10", "s": "free", "x": 0.9, "y": 8.97, "z": 1, "rot": 180}, {"n": "11", "s": "busy", "x": 2.53, "y": 8.97, "z": 1, "rot": 180}, {"n": "12", "s": "busy", "x": 4.17, "y": 8.97, "z": 1, "rot": 180}, {"n": "13", "s": "busy", "x": 5.8, "y": 8.97, "z": 1, "rot": 180}, {"n": "14", "s": "busy", "x": 7.43, "y": 8.97, "z": 1, "rot": 180}, {"n": "15", "s": "busy", "x": 9.07, "y": 8.97, "z": 1, "rot": 180}, {"n": "16", "s": "busy", "x": 10.7, "y": 8.97, "z": 1, "rot": 180}], "walls": [{"a": [0, 5.5], "b": [9.4, 5.5]}, {"a": [0, 3], "b": [4.5, 3]}, {"a": [4.5, 3], "b": [4.5, 4.5]}], "labels": [{"x": 0.9, "y": 0.5, "size": 0.45, "text": "ВХОД"}, {"x": 2.25, "y": 4.9, "size": 0.45, "text": "АДМИНИСТРАТОР"}, {"x": 5.15, "y": 0.45, "size": 0.45, "text": "ХОЛОДИЛЬНИК"}, {"x": 7.75, "y": 4.85, "size": 0.45, "text": "ХОЛОДИЛЬНИК"}], "objects": [], "outline": [[0, 0], [20.8, 0], [20.8, 10], [0, 10]]}, "zones": [{"free": 5, "name": "Comfort", "zone": 1, "total": 16}, {"free": 0, "name": "DUO", "zone": 2, "total": 4}, {"free": 3, "name": "VIP", "zone": 3, "total": 5}], "updatedAt": "2026-12-07T10:01:18.072115+00:00"};

export const pageDevFixture = (theme: string) => ({
    theme,
    accent: '#F2B118',
    blocks: ['promos', 'free', 'prices', 'gallery', 'video', 'map', 'social', 'clubs'],
    // ТЗ «Сектора» 04.12.2026: `?dev_actions=0` — без кнопок, `?dev_menu=0` — без меню, `?dev_form=bottom` — форма внизу.
    actions: new URLSearchParams(window.location.search).get('dev_actions') === '0' ? null
        : { book: { url: 'https://example.com/book' }, contact: { url: ({ tg: 'https://t.me/sektor_club', vk: 'https://vk.com/sektor', wa: 'https://wa.me/78005553535', site: 'https://example.com' } as Record<string, string>)[new URLSearchParams(window.location.search).get('dev_contact') || ''] || 'tel:+78005553535' } },
    // 12.12.2026 «Сектор» п.6/п.8: `?dev_contacts=all|phone` — контакты клуба (кнопка «Контакты»), `?dev_gift_video=1` — видео у подарка.
    contacts: ({
        all: { phone: { url: 'tel:+78005553535', text: '+7 (800) 555-35-35' }, whatsapp: { url: 'https://wa.me/78005553535' }, telegram: { url: 'https://t.me/sektor_club' }, max: { url: 'https://max.ru/u/sektor' } },
        phone: { phone: { url: 'tel:+78005553535', text: '+7 (800) 555-35-35' } },
    } as Record<string, unknown>)[new URLSearchParams(window.location.search).get('dev_contacts') || ''] ?? null,
    giftVideos: new URLSearchParams(window.location.search).get('dev_gift_video') === '1'
        ? [{ url: 'https://s3.lootarena.ru/uploads/videos/dev-fixture-club.mp4', poster: null, title: 'Как забрать подарок' }] : [],
    menu: new URLSearchParams(window.location.search).get('dev_menu') !== '0',
    formAt: new URLSearchParams(window.location.search).get('dev_form') || 'top',
    promos: [
        { id: 'p1', title: 'Ночной пакет −30 %', buttons: [{ label: 'Хочу ночь', url: 'https://example.com/night' }], text: 'С 00:00 до 08:00 весь зал со скидкой 30 %.\nДействует в будни, для всех зон кроме VIP.\n\n**Условия:**\n— бронь не нужна\n— скидка не суммируется с другими акциями\n— пакет на 10 часов, остаток не переносится', image: 'https://s3.lootarena.ru/uploads/images/2026/06/1782469908456_c41nkc_full.webp' },
        { id: 'p2', title: 'Студентам — час в подарок', text: 'По студенческому билету.', image: null, buttons: [{ label: 'Забронировать', url: 'https://example.com/book' }, { label: 'Позвонить', url: 'tel:+78005553535' }] },
        { id: 'p3', title: 'Приведи друга', text: 'Приведите друга, который ещё не играл у нас: вам обоим по 200 бонусов на счёт.\nБонусы приходят после первого визита друга и действуют 14 дней.\nНа одного гостя — не больше пяти друзей в месяц.', image: null },
    ],
    // `?dev_gift=big|badge|none`, `?dev_social=accent|#RRGGBB` — настройки вида 23.11.2026.
    giftIcon: new URLSearchParams(window.location.search).get('dev_gift') || 'big',
    socialColor: new URLSearchParams(window.location.search).get('dev_social') || null,
    freeSpecs: true,
    perks: [{ icon: 'pc', text: 'RTX 4070 Ti' }, { icon: 'clock', text: 'Круглосуточно' }, { icon: 'food', text: 'Бар и пицца' }, { icon: 'trophy', text: 'Турниры каждую неделю' }],
    // `?dev_text=l` — крупный текст оффера, `?dev_align=center` — по центру.
    textSize: new URLSearchParams(window.location.search).get('dev_text') || 'm',
    textAlign: new URLSearchParams(window.location.search).get('dev_align') || 'left',
    gallery: [
        'https://s3.lootarena.ru/uploads/images/2026/06/1782469908456_c41nkc_full.webp',
        'https://s3.lootarena.ru/uploads/images/2026/07/1785434311054_3l7lcg_full.webp',
        'https://s3.lootarena.ru/uploads/images/2026/06/1782471892952_fmffgb_full.webp',
        'https://s3.lootarena.ru/uploads/images/2026/06/1782471782669_vj1dwb_full.webp',
        'https://s3.lootarena.ru/uploads/images/2026/06/1782680718507_639jlz_full.webp',
    ],
    // Видео — только постер (файл не грузится до нажатия: preload=none), чтобы блок был виден в проверке вида.
    video: { url: 'https://s3.lootarena.ru/uploads/videos/dev-fixture-club.mp4', poster: 'https://s3.lootarena.ru/uploads/images/2026/06/1782471892952_fmffgb_full.webp' },
    // Схема зала («Сектор Находка» 07.12.2026, настоящий ответ clubform_hall_public); `?dev_hall=0` — без схемы.
    hall: new URLSearchParams(window.location.search).get('dev_hall') === '0' ? null : HALL_FIXTURE,
    free: {
        updatedAt: new Date(Date.now() - 3 * 60000).toISOString(),
        zones: [
            { name: 'DUO', total: 8, available: 6, specs: { cpu: 'Core i7-12700', gpu: 'RTX 4070 Ti', ram: '32 ГБ', monitor: '300 Гц' } },
            { name: 'Open Space', total: 10, available: 8, specs: { cpu: 'Core i5-12400F', gpu: 'RTX 3070', ram: '32 ГБ', monitor: '165 Гц' } },
            { name: 'SOLO', total: 2, available: 1 },
            { name: 'SOLO STREAM', total: 1, available: 0 },
            { name: 'VIP', total: 10, available: 8, specs: { cpu: 'Ryzen 7 7800X3D', gpu: 'RTX 5070 Ti', ram: '32 ГБ', monitor: '360 Гц', note: 'Кресла DXRacer, наушники HyperX' } },
        ],
    },
    prices: [
        { zone: 'Open Space', title: 'Базовый тариф', price: 190, schedule: 'Пн–Чт · весь день', minutes: null, currency: 'RUB' },
        { zone: 'Open Space', title: 'Пакет 3 часа', price: 520, schedule: 'Пн–Чт', minutes: 180, currency: 'RUB' },
        { zone: 'Open Space', title: 'Пакет Ночь', price: 990, schedule: '22:00–8:00', minutes: 600, currency: 'RUB' },
        { zone: 'VIP', title: 'Базовый тариф', price: 240, schedule: 'Пн–Чт · весь день', minutes: null, currency: 'RUB' },
        { zone: 'VIP', title: 'Пакет 3 часа', price: 630, schedule: 'Пн–Чт', minutes: 180, currency: 'RUB' },
        { zone: 'DUO', title: 'Базовый тариф', price: 320, schedule: 'Каждый день', minutes: null, currency: 'RUB' },
        { zone: 'SOLO', title: 'Базовый тариф', price: 410, schedule: 'Каждый день', minutes: null, currency: 'RUB' },
    ],
    map: { lat: 59.913636, lng: 30.438143 },
    // «Наши клубы» — пример «Сектора» (7 клубов, 4 города), 23.11.2026.
    clubs: [
        { name: 'Сектор Артем', city: 'Артем', address: 'Артем', lat: 43.352722, lng: 132.17245, current: false },
        { name: 'Сектор Баляева', city: 'Владивосток', address: 'Баляева 35', lat: 43.129921, lng: 131.938213, current: true },
        { name: 'Сектор БАМ', city: 'Владивосток', address: 'Металлургическая 7', lat: 43.15528, lng: 131.919572, current: false },
        { name: 'Сектор Калинина', city: 'Владивосток', address: 'Калинина 275', lat: 43.094051, lng: 131.902814, current: false },
        { name: 'Сектор Острякова', city: 'Владивосток', address: 'Острякова 5А', lat: 43.130438, lng: 131.899776, current: false },
        { name: 'Сектор Находка', city: 'Находка', address: 'Находка', lat: 42.834319, lng: 132.901111, current: false },
        { name: 'Sektor ХБК', city: 'Хабаровск', address: 'Станционная 19', lat: 48.495069, lng: 135.066645, current: false },
    ],
});

// `?dev_offline` — страница целиком без сети: ответ get_landing и «заявка принята» берутся отсюда,
// просмотры и события не уходят (иначе локальная проверка вида накручивает просмотры настоящей формы клуба).
// Комбинируется с `?dev_page=night|photo|light`; без него — прежний вид страницы.
export const devOfflineAnswer = (action: string): unknown => {
    if (action === 'get_landing') {
        return {
            club: {
                name: 'Убежище 78 Легенда',
                address: 'Санкт-Петербург, Октябрьская наб., 10',
                workingHours: 'Круглосуточно',
                avatarUrl: 'https://s3.lootarena.ru/1776148712030_Logo 2_thumb.png',
                coverUrl: null,
                socialLinks: { vk: 'https://vk.com/', telegram: 'https://t.me/' },
                currency: 'RUB',
                operator: { name: 'ООО «Пример»', taxLabel: 'ИНН', taxId: '7800000000', address: null },
            },
            form: {
                id: '00000000-0000-4000-8000-000000000001',
                slug: 'dev-offline',
                offerType: 'custom',
                offerTitle: '500 бонусов на первую игру',
                // Абзацы и список — как вставляет клуб из заметок (23.11.2026 «Сектор»: раньше шло сплошником).
                offerDescription: 'Оставьте номер — бонусы придут в приложение Loot Arena.\nИх можно потратить на игру в клубе.\n\n**Что внутри:**\n— 500 бонусов на игру\n— скидка на бар\n— приоритет при брони',
                offerTerms: 'Один подарок на номер. Бонусы сгорают через 14 дней.',
                offerBadge: 'До конца недели',
                brandColor: '#F2B118',
                gift: { reward_type: 'BONUSES', reward_text: '500 бонусов', reward_meta: { bonus_amount: 500 }, expires_in_days: '14' },
                variant: 'A',
                coverImage: null,
                ctaText: null,
                // `?dev_track=1` — на форме Метрика с вебвизором и VK Пиксель (текст плашки cookie); счётчики не грузятся.
                tracking: new URLSearchParams(window.location.search).get('dev_track') === '1' ? { metrika: '12345678', webvisor: true, vk_pixel: 'VK-RTRG-000000-LAB' } : null,
                // `?dev_net=1` — сетевая форма (экран выбора клуба, «Сменить клуб»), клубы «Сектора» 07.12.2026.
                isNetwork: new URLSearchParams(window.location.search).get('dev_net') === '1',
                clubs: new URLSearchParams(window.location.search).get('dev_net') === '1' ? [
                    { id: '11111111-1111-4111-8111-111111111111', name: 'Сектор Баляева', city: 'Владивосток', address: 'Баляева 35', lat: 43.129921, lng: 131.938213, currency: 'RUB', free: { total: 60, available: 17 }, gift: null, operator: { name: 'ООО «Пример»', taxLabel: 'ИНН', taxId: '7800000000', address: null } },
                    { id: '22222222-2222-4222-8222-222222222222', name: 'Сектор БАМ', city: 'Владивосток', address: 'Металлургическая 7', lat: 43.15528, lng: 131.919572, currency: 'RUB', free: { total: 34, available: 0 }, gift: null },
                    { id: '33333333-3333-4333-8333-333333333333', name: 'Сектор Острякова — самый длинный адрес клуба сети для проверки переноса', city: 'Владивосток', address: 'Острякова 5А, второй этаж, вход со двора', lat: 43.130438, lng: 131.899776, currency: 'RUB', free: null, gift: null },
                    { id: '44444444-4444-4444-8444-444444444444', name: 'Сектор Артем', city: 'Артем', address: 'Кирова 1', lat: 43.352722, lng: 132.17245, currency: 'RUB', free: null, gift: null },
                ] : null,
                ageGate: null,
                page: null,
                linkUtm: null,
            },
        };
    }
    if (action === 'submit_lead') return { ok: true, giftStatus: 'inventory', clubPromoCount: 3 };
    return { ok: true };
};
