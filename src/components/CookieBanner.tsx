import React, { useEffect, useState } from 'react';
import { PRIVACY_URL } from '../utils/consent';

// Плашка cookie (ТЗ «Сектора» 04.12.2026, п.7): компактная, снизу, страницу не блокирует. Две кнопки одного размера.
// С 21.12.2026 (v0.24.0) — заметный вид: «Принять» главной кнопкой, «Отказаться» — тихой кнопкой под ней, текст
// дружелюбный и короткий; что именно включится (Метрика, запись визита, пиксели) — в политике по «Подробнее». Без «Принять» сторонние
// счётчики не грузятся. Показ, принятие и отказ уходят
// в нашу статистику (cookie_shown / cookie_accept / cookie_decline) — по ним владелец узнает доли выбора.
interface Props {
    /** На форме стоит Яндекс Метрика (статистика посещений работает без согласия). */
    metrika: boolean;
    /** Рекламные пиксели формы, которые включит «Принять». */
    trackers: string[];
    webvisor: boolean;
    onShown: () => void;
    onAccept: () => void;
    onDecline: () => void;
    /** Крестик (v0.27.0): закрыть без выбора — до конца визита; галочка согласия в форме по-прежнему включает Метрику. */
    onClose?: () => void;
    /** Вид: compact — две равные кнопки (с 04.12); prominent — «Принять» главной кнопкой, «Отказаться» ссылкой (стенд 21.12). */
    look?: 'compact' | 'prominent';
}

let shownOnce = false;

/** Компактный вид (до 21.12.2026) — что включает «Принять». */
function bannerText(metrika: boolean, trackers: string[], webvisor: boolean): string {
    const extras = [
        metrika && webvisor && 'запись визита (номер телефона в ней скрыт)',
        metrika && 'связь визита с заявкой для рекламы',
        trackers.length && `рекламные счётчики (${trackers.join(', ')})`,
    ].filter(Boolean) as string[];
    const base = metrika ? 'Мы используем cookie и Яндекс Метрику для статистики посещений.' : 'Мы используем cookie, чтобы понимать, как работает страница.';
    return extras.length ? `${base} С вашего согласия — ещё ${extras.join(', ')}.` : base;
}

const CookieBanner: React.FC<Props> = ({ metrika, trackers, webvisor, onShown, onAccept, onDecline, onClose, look = 'compact' }) => {
    // «Подробнее» раскрывает пояснение в самой плашке: ссылка уводила со страницы (во встроенном браузере VK/Telegram
    // новая вкладка открывается поверх формы, и вернуться неудобно). Полная политика — ссылкой внутри пояснения.
    const [more, setMore] = useState(false);
    // Пока гость вводит номер, плашка не закрывает поле (клавиатура и так съедает пол-экрана).
    const [typing, setTyping] = useState(false);
    useEffect(() => {
        // Прячем только на телефоне и только на полях ввода текста: на компьютере поле в фокусе плашку не закрывает.
        const on = (e: FocusEvent) => {
            const t = e.target;
            if (t instanceof HTMLInputElement && ['tel', 'text', 'email'].includes(t.type) && window.matchMedia('(max-width: 767px)').matches) setTyping(true);
        };
        const off = () => setTyping(false);
        document.addEventListener('focusin', on);
        document.addEventListener('focusout', off);
        return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off); };
    }, []);
    useEffect(() => {
        if (shownOnce) return; // плашка живёт в нескольких ветках страницы и может перемонтироваться — показ считаем один раз
        shownOnce = true;
        onShown();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return (
        <div className={`lf-cookie surface-always-dark${look === 'prominent' ? ' lf-cookie--prominent' : ''}`} role="region" aria-label="Cookie" style={typing ? { display: 'none' } : undefined}>
            {look === 'prominent' ? (
                <div className="lf-cookie-body">
                    {onClose && (
                        <button type="button" className="lf-cookie-close" onClick={onClose} aria-label="Закрыть">
                            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                        </button>
                    )}
                    <div className="lf-cookie-title">Мы используем cookie</div>
                    <span>
                        Чтобы страница работала удобнее, а клуб мог предлагать вам подходящие акции.{' '}
                        {!more && <button type="button" className="lf-cookie-more" onClick={() => setMore(true)} aria-expanded={false}>Подробнее</button>}
                    </span>
                    {more && (
                        <ul className="lf-cookie-details">
                            <li>«Принять» включит счётчики посещений и рекламы, которые подключил клуб (Яндекс Метрика, VK Реклама). Так клуб видит, какая реклама приводит гостей.</li>
                            <li>«Отказаться» — страница работает так же, сторонние счётчики не загружаются.</li>
                            <li>Имя и номер телефона рекламным системам не передаются.</li>
                            <li><a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">Политика конфиденциальности</a></li>
                        </ul>
                    )}
                </div>
            ) : (
                <span>
                    {bannerText(metrika, trackers, webvisor)}{' '}
                    <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">Подробнее</a>
                </span>
            )}
            {look === 'prominent' ? (
                <div className="lf-cookie-stack">
                    <button type="button" className="lf-cookie-accept btn-apple" onClick={onAccept}>Принять</button>
                    <button type="button" className="lf-cookie-decline" onClick={onDecline}>Отказаться</button>
                </div>
            ) : (
                <div className="lf-cookie-btns">
                    <button type="button" onClick={onAccept}>Принять</button>
                    <button type="button" onClick={onDecline}>Отказаться</button>
                </div>
            )}
        </div>
    );
};

export default CookieBanner;
