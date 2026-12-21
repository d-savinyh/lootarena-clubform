// Стенд плашки cookie (21.12.2026): «как сейчас» (две равные кнопки) и «как предлагаю» («Принять» главной кнопкой).
// Открывается по /cookie-lab.html в dev-режиме, в прод-сборку не попадает. Слева и справа — настоящая страница формы
// (`?dev_offline`: фикстура вместо сервера, события и счётчики не уходят), сетевая форма «Сектора», ночная тема.
// Выбор «Принять/Отказаться» общий для обеих рамок (один localStorage) — «Показать плашку снова» его сбрасывает.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const KEY = 'la_cookie_v1';
const base = '/sektor-lab?dev_offline&dev_page=night&dev_net=1&dev_track=1';

const Frame = ({ title, note, look, tick }: { title: string; note: string; look: string; tick: number }) => (
    <figure style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
        <figcaption style={{ textAlign: 'center', maxWidth: 390 }}>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{title}</div>
            <div style={{ fontSize: 14, opacity: 0.7, marginTop: 4 }}>{note}</div>
        </figcaption>
        <iframe key={tick} title={title} src={`${base}&cookie_look=${look}&t=${tick}`}
            style={{ width: 390, height: 'min(844px, calc(100vh - 150px))', border: '1px solid rgba(255,255,255,.15)', borderRadius: 36, background: '#000' }} />
    </figure>
);

function Lab() {
    const [tick, setTick] = useState(() => { try { localStorage.removeItem(KEY); } catch { /* noop */ } return 1; });
    const again = () => { try { localStorage.removeItem(KEY); } catch { /* noop */ } setTick(t => t + 1); };
    return (
        <div style={{ minHeight: '100vh', background: '#0b0b0c', color: '#fff', fontFamily: 'system-ui, sans-serif', padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
                <div style={{ fontSize: 15, opacity: 0.8 }}>Сетевая форма, телефон 390 px. Сегодня: 64 показа плашки — 7 «Принять», 0 «Отказаться».</div>
                <button type="button" onClick={again} style={{ height: 40, padding: '0 16px', borderRadius: 12, border: 0, fontWeight: 700, cursor: 'pointer' }}>Показать плашку снова</button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 48, flexWrap: 'wrap' }}>
                <Frame title="Как сейчас" note="v0.23.0 на проде: две равные кнопки — плашку не замечают" look="compact" tick={tick} />
                <Frame title="Как предлагаю" note="Заметная плашка, «Принять» — главная кнопка, текст дружелюбнее" look="prominent" tick={tick} />
            </div>
        </div>
    );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Lab /></StrictMode>);
