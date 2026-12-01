// Анкета лид-формы (дорожка «Анкеты», этап 1): типы публичного вида, проверка ответов и сборка тела `answers`.
// Контракт — specs/lead-form/survey.md в репо ЕРП («Публичная страница»). Квиз-поля (`correct`/`accepted`/`score`)
// сервер на страницу не отдаёт, здесь их нет и быть не должно.

export type SurveyQuestionType = 'single' | 'multi' | 'rating' | 'nps' | 'text' | 'textarea' | 'number';

export interface SurveyOption { id: string; label: string }

export interface SurveyQuestion {
    id: string;
    type: SurveyQuestionType;
    title: string;
    hint?: string;
    required: boolean;
    options?: SurveyOption[];
    max_len?: number;
    min?: number;
    max?: number;
}

export interface Survey {
    id: string;
    v: number;
    anonymous: boolean;
    questions: SurveyQuestion[];
}

/** Ответ гостя на вопрос в состоянии формы: строка (single/text/textarea/number — как набрано), массив id (multi), число (rating/nps). */
export type SurveyValue = string | string[] | number | undefined;
export type SurveyDraft = Record<string, SurveyValue>;

/** Что вернул сервер при `survey_incomplete`: id вопросов без ответа и с неверным ответом. */
export interface SurveyServerErrors { missing: string[]; bad: string[]; n: number }

const TYPES: SurveyQuestionType[] = ['single', 'multi', 'rating', 'nps', 'text', 'textarea', 'number'];
const ID_RE = /^[a-z0-9_-]{1,40}$/;

export const defaultMaxLen = (q: Pick<SurveyQuestion, 'type' | 'max_len'>): number =>
    q.max_len && q.max_len > 0 ? q.max_len : q.type === 'textarea' ? 500 : 120;

const num = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);

/** Привести ответ сервера (или черновик превью) к безопасному виду. null — анкеты нет: страница как раньше. */
export function normalizeSurvey(raw: unknown): Survey | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (!Array.isArray(r.questions)) return null;
    const seen = new Set<string>();
    const questions: SurveyQuestion[] = [];
    for (const item of r.questions.slice(0, 15)) {
        if (!item || typeof item !== 'object') continue;
        const q = item as Record<string, unknown>;
        const id = typeof q.id === 'string' ? q.id : '';
        const type = q.type as SurveyQuestionType;
        const title = typeof q.title === 'string' ? q.title.trim() : '';
        if (!ID_RE.test(id) || seen.has(id) || !TYPES.includes(type) || !title) continue;
        const out: SurveyQuestion = { id, type, title, required: q.required === true };
        if (typeof q.hint === 'string' && q.hint.trim()) out.hint = q.hint.trim();
        if (type === 'single' || type === 'multi') {
            const opts = Array.isArray(q.options)
                ? q.options.flatMap((o): SurveyOption[] => {
                    const oo = o as Record<string, unknown> | null;
                    return oo && typeof oo.id === 'string' && typeof oo.label === 'string' && oo.label.trim()
                        ? [{ id: oo.id, label: oo.label.trim() }] : [];
                })
                : [];
            if (opts.length < 2) continue; // вопрос без выбора показать нечем
            out.options = opts;
        }
        if (type === 'text' || type === 'textarea') {
            const m = num(q.max_len);
            if (m && m > 0) out.max_len = m;
        }
        if (type === 'number') {
            const mn = num(q.min); const mx = num(q.max);
            if (mn !== undefined) out.min = mn;
            if (mx !== undefined) out.max = mx;
        }
        seen.add(id);
        questions.push(out);
    }
    if (!questions.length) return null;
    return {
        id: typeof r.id === 'string' ? r.id : '',
        v: num(r.v) ?? 1,
        anonymous: r.anonymous === true,
        questions,
    };
}

/** Число из набранного текста: запятая и пробелы допустимы. NaN — не число. */
export const parseNumber = (s: string): number => {
    const t = s.replace(/\s/g, '').replace(',', '.');
    return t === '' ? NaN : Number(t);
};

export type QuestionProblem = 'missing' | 'bad';

/** Проверить один вопрос. null — всё в порядке (или необязательный и пустой). */
export function checkQuestion(q: SurveyQuestion, v: SurveyValue): QuestionProblem | null {
    switch (q.type) {
        case 'single': {
            if (typeof v !== 'string' || !v) return q.required ? 'missing' : null;
            return q.options?.some(o => o.id === v) ? null : 'bad';
        }
        case 'multi': {
            if (!Array.isArray(v) || !v.length) return q.required ? 'missing' : null;
            return v.every(x => q.options?.some(o => o.id === x)) ? null : 'bad';
        }
        case 'rating':
        case 'nps': {
            if (typeof v !== 'number') return q.required ? 'missing' : null;
            const [lo, hi] = q.type === 'rating' ? [1, 5] : [0, 10];
            return Number.isInteger(v) && v >= lo && v <= hi ? null : 'bad';
        }
        case 'text':
        case 'textarea': {
            const s = typeof v === 'string' ? v.trim() : '';
            if (!s) return q.required ? 'missing' : null;
            return s.length <= defaultMaxLen(q) ? null : 'bad';
        }
        case 'number': {
            const s = typeof v === 'string' ? v.trim() : '';
            if (!s) return q.required ? 'missing' : null;
            const n = parseNumber(s);
            if (!Number.isFinite(n)) return 'bad';
            if (q.min !== undefined && n < q.min) return 'bad';
            if (q.max !== undefined && n > q.max) return 'bad';
            return null;
        }
    }
}

/** Проверить всю анкету: id вопросов без ответа и с неверным ответом (в порядке вопросов). */
export function checkSurvey(survey: Survey, draft: SurveyDraft): { missing: string[]; bad: string[] } {
    const missing: string[] = []; const bad: string[] = [];
    for (const q of survey.questions) {
        const p = checkQuestion(q, draft[q.id]);
        if (p === 'missing') missing.push(q.id);
        else if (p === 'bad') bad.push(q.id);
    }
    return { missing, bad };
}

/** Тело `answers` для `submit_lead`: single — id строкой, multi — массив id, rating/nps/number — число, text — строка.
 *  Пропущенные необязательные не шлём. Вызывать после успешной checkSurvey. */
export function buildAnswers(survey: Survey, draft: SurveyDraft): Record<string, string | string[] | number> {
    const out: Record<string, string | string[] | number> = {};
    for (const q of survey.questions) {
        const v = draft[q.id];
        if (checkQuestion(q, v) !== null) continue;
        if (q.type === 'single' && typeof v === 'string' && v) out[q.id] = v;
        else if (q.type === 'multi' && Array.isArray(v) && v.length) out[q.id] = v;
        else if ((q.type === 'rating' || q.type === 'nps') && typeof v === 'number') out[q.id] = v;
        else if ((q.type === 'text' || q.type === 'textarea') && typeof v === 'string' && v.trim()) out[q.id] = v.trim();
        else if (q.type === 'number' && typeof v === 'string' && v.trim()) out[q.id] = parseNumber(v);
    }
    return out;
}
