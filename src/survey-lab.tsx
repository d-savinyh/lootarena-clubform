// Стенд анкеты в лид-форме: анонимная анкета из 4 вопросов (rating, nps, single, textarea) + необязательные number/multi.
// Открывается по /survey-lab.html в dev-режиме, в прод-сборку не попадает.
// Кнопка «Ответ сервера survey_incomplete» имитирует отказ сервера: подсвечивает вопросы, введённое остаётся.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import LeadForm from './components/LeadForm';
import { normalizeSurvey, type SurveyServerErrors } from './utils/survey';
import './index.css';

const SURVEY = normalizeSurvey({
    id: 'lab', v: 1, anonymous: true,
    questions: [
        { id: 'q_rating', type: 'rating', title: 'Как вам у нас сегодня?', required: true },
        { id: 'q_nps', type: 'nps', title: 'Посоветуете нас другу?', required: true },
        { id: 'q_source', type: 'single', title: 'Откуда вы о нас узнали?', hint: 'Выберите один вариант', required: true,
            options: [{ id: 'vk', label: 'ВКонтакте' }, { id: 'friends', label: 'Друзья' }, { id: 'maps', label: 'Карты' }, { id: 'other', label: 'Другое' }] },
        { id: 'q_text', type: 'textarea', title: 'Что нам улучшить?', required: false, max_len: 200 },
        { id: 'q_games', type: 'multi', title: 'Во что играете?', required: false,
            options: [{ id: 'cs', label: 'CS2' }, { id: 'dota', label: 'Dota 2' }, { id: 'val', label: 'Valorant' }] },
        { id: 'q_age', type: 'number', title: 'Сколько вам лет?', required: false, min: 10, max: 99 },
    ],
});

function Lab() {
    const [last, setLast] = useState<string>('—');
    const [srv, setSrv] = useState<SurveyServerErrors | null>(null);
    return (
        <div style={{ background: '#0a0a0a', minHeight: '100vh', padding: 24, display: 'grid', gap: 24, gridTemplateColumns: 'minmax(320px, 420px) 1fr', alignItems: 'start' }}>
            <div data-testid="form">
                <LeadForm
                    brandColor="#30D058"
                    currency="RUB"
                    survey={SURVEY}
                    surveyServerErrors={srv}
                    onSubmit={async (d) => { setLast(JSON.stringify(d, null, 2)); }}
                />
            </div>
            <div style={{ color: '#fff', fontFamily: 'monospace', fontSize: 13 }}>
                <button type="button" style={{ border: '1px solid #444', padding: '6px 12px', borderRadius: 8, marginBottom: 12 }}
                    onClick={() => setSrv({ missing: ['q_rating'], bad: ['q_age'], n: Date.now() })}>
                    Ответ сервера survey_incomplete
                </button>
                <p>Последняя отправка (то, что уйдёт в submit_lead):</p>
                <pre data-testid="last">{last}</pre>
            </div>
        </div>
    );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Lab /></StrictMode>);
