import React from 'react';

// Скелетон страницы формы на время загрузки: шапка клуба, оффер, карточка с полем телефона и кнопкой.
// Вместо надписи «ЗАГРУЗКА» гость сразу видит, что страница есть и какой она будет.
//
// ЗЕРКАЛО разметки в index.html (`#root` до старта бандла): та же структура и классы, чтобы подмена статического
// скелетона на этот прошла без мигания. Правишь здесь — правь и там. Стили — `.cf-skel*` в index.css (токены «Плитки»).
// Тема до ответа сервера неизвестна — скелетон тёмный, как «Ночь» (тема по умолчанию).

// light — пока догружается чанк вида страницы, тема уже известна: у «Светлой» скелетон светлый (те же токены).
const PageSkeleton: React.FC<{ slow?: boolean; light?: boolean }> = ({ slow, light }) => (
    // Подпись — aria-label, а не скрытый текст: текст на экране скелетона тянул бы шрифт и отнимал канал у бандла.
    <div className={`cf-skel ${light ? 'surface-always-light' : 'surface-always-dark'}`} role="status" aria-label="Загружаем страницу">
        <div className="cf-skel-col" aria-hidden="true">
            <div className="cf-skel-hero cf-skel-shine">
                <div className="cf-skel-hero-row">
                    <div className="cf-skel-logo" />
                    <div className="cf-skel-hero-text">
                        <div className="cf-skel-bar" style={{ width: '62%', height: 18 }} />
                        <div className="cf-skel-bar" style={{ width: '44%', height: 12 }} />
                    </div>
                </div>
            </div>
            <div className="cf-skel-offer">
                <div className="cf-skel-bar cf-skel-shine" style={{ width: '78%', height: 26 }} />
                <div className="cf-skel-bar cf-skel-shine" style={{ width: '52%', height: 26 }} />
                <div className="cf-skel-bar cf-skel-shine" style={{ width: '92%', height: 14, marginTop: 6 }} />
                <div className="cf-skel-bar cf-skel-shine" style={{ width: '70%', height: 14 }} />
            </div>
            <div className="cf-skel-card">
                <div className="cf-skel-bar cf-skel-shine" style={{ width: '46%', height: 20 }} />
                <div className="cf-skel-bar cf-skel-shine" style={{ width: '80%', height: 12 }} />
                <div className="cf-skel-field cf-skel-shine" />
                <div className="cf-skel-field cf-skel-btn" />
            </div>
        </div>
        {slow && <p className="cf-skel-note">Медленный интернет — страница загружается…</p>}
    </div>
);

export default PageSkeleton;
