import React from 'react';
import { defaultMaxLen, type Survey, type SurveyDraft, type SurveyQuestion, type SurveyValue } from '../utils/survey';

// Блок вопросов анкеты на странице лид-формы (между оффером/подарком и полем телефона).
// Вид — «Вид на странице» в specs/lead-form/survey.md: заголовок, подсказка, «необязательно» у необязательных,
// звёзды 1–5, NPS 0–10 с подписями краёв, чипы single/multi, поле/многострочное поле со счётчиком, число.

export type QuestionErrors = Record<string, 'missing' | 'bad'>;

interface Props {
    survey: Survey;
    brandColor: string;
    draft: SurveyDraft;
    errors: QuestionErrors;
    onChange: (id: string, value: SurveyValue) => void;
    isDesktop?: boolean;
}

const fieldCls = (bad: boolean, isDesktop?: boolean) =>
    `w-full rounded-2xl text-white placeholder:text-white/20 font-medium transition-all input-apple ${isDesktop ? 'px-5 py-4 text-base' : 'px-4 py-3 text-[15px]'} ${bad ? 'input-error' : ''}`;

const StarIcon: React.FC<{ filled: boolean; color: string }> = ({ filled, color }) => (
    <svg viewBox="0 0 24 24" className="w-9 h-9" aria-hidden="true">
        <path
            d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.5 6.1 20.7l1.2-6.6L2.5 9.5l6.6-.9L12 2.5z"
            fill={filled ? color : 'none'}
            stroke={filled ? color : 'var(--brand-ink-subtle)'}
            strokeWidth="1.6"
            strokeLinejoin="round"
        />
    </svg>
);

const Question: React.FC<{
    q: SurveyQuestion; value: SurveyValue; error?: 'missing' | 'bad'; brandColor: string; isDesktop?: boolean;
    onChange: (v: SurveyValue) => void;
}> = ({ q, value, error, brandColor, isDesktop, onChange }) => {
    const titleId = `sq-t-${q.id}`;
    const chip = (selected: boolean) =>
        `rounded-full border px-4 py-2 text-sm font-semibold transition-colors btn-apple ${selected ? 'text-black border-transparent' : 'text-white/80 border-[var(--brand-line)] bg-[var(--brand-surface-raised)] hover:border-[var(--brand-ink-subtle)]'}`;

    let control: React.ReactNode = null;
    if (q.type === 'rating') {
        const cur = typeof value === 'number' ? value : 0;
        control = (
            <div role="radiogroup" aria-labelledby={titleId} className="flex gap-1">
                {[1, 2, 3, 4, 5].map(n => (
                    <button key={n} type="button" role="radio" aria-checked={cur === n} aria-label={`${n} из 5`}
                        onClick={() => onChange(cur === n ? undefined : n)}
                        className="p-0.5 transition-transform active:scale-90">
                        <StarIcon filled={n <= cur} color={brandColor} />
                    </button>
                ))}
            </div>
        );
    } else if (q.type === 'nps') {
        const cur = typeof value === 'number' ? value : -1;
        control = (
            <div>
                <div role="radiogroup" aria-labelledby={titleId} className="grid grid-cols-11 gap-1">
                    {Array.from({ length: 11 }, (_, n) => (
                        <button key={n} type="button" role="radio" aria-checked={cur === n}
                            onClick={() => onChange(cur === n ? undefined : n)}
                            className={`rounded-lg py-2.5 text-sm font-bold tabular-nums transition-colors border ${cur === n ? 'text-black border-transparent' : 'text-white/80 border-[var(--brand-line)] bg-[var(--brand-surface-raised)]'}`}
                            style={cur === n ? { backgroundColor: brandColor } : undefined}>
                            {n}
                        </button>
                    ))}
                </div>
                <div className="flex justify-between mt-1.5 text-[11px] text-white/35">
                    <span>точно нет</span><span>точно да</span>
                </div>
            </div>
        );
    } else if (q.type === 'single') {
        control = (
            <div role="radiogroup" aria-labelledby={titleId} className="flex flex-wrap gap-2">
                {q.options?.map(o => {
                    const sel = value === o.id;
                    return (
                        <button key={o.id} type="button" role="radio" aria-checked={sel}
                            onClick={() => onChange(sel ? undefined : o.id)}
                            className={chip(sel)} style={sel ? { backgroundColor: brandColor } : undefined}>
                            {o.label}
                        </button>
                    );
                })}
            </div>
        );
    } else if (q.type === 'multi') {
        const cur = Array.isArray(value) ? value : [];
        control = (
            <div role="group" aria-labelledby={titleId} className="flex flex-wrap gap-2">
                {q.options?.map(o => {
                    const sel = cur.includes(o.id);
                    return (
                        <button key={o.id} type="button" role="checkbox" aria-checked={sel}
                            onClick={() => onChange(sel ? cur.filter(x => x !== o.id) : [...cur, o.id])}
                            className={chip(sel)} style={sel ? { backgroundColor: brandColor } : undefined}>
                            {o.label}
                        </button>
                    );
                })}
            </div>
        );
    } else if (q.type === 'text' || q.type === 'textarea') {
        const max = defaultMaxLen(q);
        const s = typeof value === 'string' ? value : '';
        const near = s.length >= max * 0.8;
        const common = {
            'aria-labelledby': titleId,
            value: s,
            maxLength: max,
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
            className: fieldCls(!!error, isDesktop),
        };
        control = (
            <div>
                {q.type === 'text' ? <input type="text" {...common} /> : <textarea rows={3} {...common} className={`${common.className} resize-none`} />}
                {near && <p className={`text-[11px] mt-1 text-right tabular-nums ${s.length >= max ? 'text-red-400' : 'text-white/35'}`}>{s.length} / {max}</p>}
            </div>
        );
    } else if (q.type === 'number') {
        control = (
            <input type="text" inputMode="decimal" aria-labelledby={titleId}
                value={typeof value === 'string' ? value : ''}
                onChange={e => onChange(e.target.value)}
                className={fieldCls(!!error, isDesktop)} />
        );
    }

    const range = q.type === 'number' && (q.min !== undefined || q.max !== undefined)
        ? `${q.min !== undefined ? `от ${q.min}` : ''}${q.min !== undefined && q.max !== undefined ? ' ' : ''}${q.max !== undefined ? `до ${q.max}` : ''}`
        : '';
    const message = error === 'missing' ? 'Ответьте на этот вопрос'
        : error === 'bad' ? (q.type === 'number' ? `Проверьте число${range ? `: ${range}` : ''}` : 'Проверьте ответ')
        : '';

    return (
        <div id={`sq-${q.id}`} className="scroll-mt-24">
            <div className="flex items-baseline justify-between gap-3 mb-2">
                <p id={titleId} className="text-[15px] font-bold text-white leading-snug">{q.title}</p>
                {!q.required && <span className="text-[11px] text-white/35 shrink-0">необязательно</span>}
            </div>
            {q.hint && <p className="text-[13px] text-white/35 -mt-1 mb-2">{q.hint}</p>}
            {control}
            {range && !error && <p className="text-[11px] text-white/35 mt-1">{range}</p>}
            {message && <p role="alert" className="text-xs text-red-400 mt-1.5">{message}</p>}
        </div>
    );
};

const SurveyBlock: React.FC<Props> = ({ survey, brandColor, draft, errors, onChange, isDesktop }) => (
    <div className="space-y-5 mb-5" data-testid="survey-block">
        {survey.questions.map(q => (
            <Question key={q.id} q={q} value={draft[q.id]} error={errors[q.id]} brandColor={brandColor}
                isDesktop={isDesktop} onChange={v => onChange(q.id, v)} />
        ))}
    </div>
);

export default SurveyBlock;
