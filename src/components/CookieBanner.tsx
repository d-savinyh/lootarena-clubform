import React, { useEffect, useState } from 'react';
import { PRIVACY_URL } from '../utils/consent';

// Плашка cookie (ТЗ «Сектора» 04.12.2026, п.7): компактная, снизу, страницу не блокирует. Две кнопки одного размера —
// выбор честный: «Принять» подключает счётчики, «Отказаться» и молчание — нет. Показ, принятие и отказ уходят
// в нашу статистику (cookie_shown / cookie_accept / cookie_decline) — по ним владелец узнает доли выбора.
interface Props {
    /** Счётчики формы, которые включит «Принять». */
    trackers: string[];
    webvisor: boolean;
    onShown: () => void;
    onAccept: () => void;
    onDecline: () => void;
}

let shownOnce = false;

const CookieBanner: React.FC<Props> = ({ trackers, webvisor, onShown, onAccept, onDecline }) => {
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
        <div className="lf-cookie surface-always-dark" role="region" aria-label="Cookie" style={typing ? { display: 'none' } : undefined}>
            <span>
                {trackers.length ? `Мы используем cookie и ${trackers.join(', ')}, чтобы понимать, как работает страница.` : 'Мы используем cookie, чтобы понимать, как работает страница.'}
                {webvisor ? ' Визит записывается, номер телефона в записи скрыт.' : ''}{' '}
                <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">Подробнее</a>
            </span>
            <div className="lf-cookie-btns">
                <button type="button" onClick={onAccept}>Принять</button>
                <button type="button" onClick={onDecline}>Отказаться</button>
            </div>
        </div>
    );
};

export default CookieBanner;
