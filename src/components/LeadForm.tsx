import React, { useState } from 'react';
import { getPhoneFormat, applyMask, phoneDigits, isValidPhone } from '../utils/phone';
import ConsentSheet from './ConsentSheet';
import { PRIVACY_URL, type ForeignTracker } from '../utils/consent';
import type { LandingOperator } from '../utils/api';
import SurveyBlock, { type QuestionErrors } from './SurveyBlock';
import { checkSurvey, buildAnswers, type Survey, type SurveyDraft, type SurveyServerErrors, type SurveyValue } from '../utils/survey';
// Превью ЕРП (/__preview) — без автофокуса; модуль превью сюда не тянем (стартовый чанк).
const IS_PREVIEW = typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/__preview';

interface LeadFormProps {
    brandColor: string;
    /** Валюта клуба — задаёт формат телефона: RUB → +7, BYN → +375, UZS → +998. */
    currency?: string;
    clubAddress?: string;
    onSubmit: (data: { name: string; phone: string; telegram?: string; hp?: string; formMs?: number; answers?: Record<string, string | string[] | number>; surveyAnonymous?: boolean }) => Promise<void>;
    /** Анкета формы (`form.survey`): блок вопросов над полем телефона. null/нет — форма как раньше. */
    survey?: Survey | null;
    /** Отказ сервера `survey_incomplete`: подсветить эти вопросы, введённое не терять. */
    surveyServerErrors?: SurveyServerErrors | null;
    isLoading?: boolean;
    /** Текст CTA-кнопки (из настроек формы) */
    ctaText?: string;
    /** Поведенческие события «кто что тыкает» */
    onEvent?: (type: string, meta?: Record<string, any>) => void;
    /** Десктопный стиль — крупнее */
    isDesktop?: boolean;
    /** Внешняя ошибка отправки (лимит запросов, отказ капчи) — показывается под полем */
    submitError?: string;
    /** Отправка невозможна, пока не выполнено требование выше по странице (выбор филиала).
     *  Кнопку при этом НЕ гасим: `disabled` без объяснения читается как «сломалось»,
     *  а требование на телефоне не видно — оно выше по скроллу. */
    blocked?: boolean;
    blockReason?: string;
    onBlocked?: () => void;
    /** Клуб, куда оставляют заявку: оператор данных в тексте согласия. */
    clubName?: string;
    /** Юрлицо этого клуба — оператор данных (у сетевой формы до выбора филиала его нет). */
    operator?: LandingOperator | null;
    /** Зарубежные счётчики формы — называем их в тексте согласия. */
    foreignTrackers?: ForeignTracker[];
}

const LeadForm: React.FC<LeadFormProps> = ({ brandColor, currency, onSubmit, isLoading, isDesktop, ctaText, onEvent, submitError, blocked, blockReason, onBlocked, clubName, operator, foreignTrackers, survey, surveyServerErrors }) => {
    const [consentOpen, setConsentOpen] = useState(false);
    const fmt = getPhoneFormat(currency);
    const [phone, setPhone] = useState('');
    const [error, setError] = useState('');
    const inputFired = React.useRef(false);
    // Ловушка для ботов: поле скрыто от глаз и от скринридеров, человек его не заполнит
    // ни при каких обстоятельствах, а автозаполнялки ботов бьют по всем input'ам подряд.
    const [hp, setHp] = useState('');
    // Момент показа формы. Сервер отбраковывает отправку быстрее 1.5 с — руками так не успеть.
    const mountedAt = React.useRef(Date.now());

    // Анкета: ответы гостя и подсветка вопросов. Ввод сохраняется при любых отказах — гость ничего не набирает заново.
    const [draft, setDraft] = useState<SurveyDraft>({});
    const [qErrors, setQErrors] = useState<QuestionErrors>({});
    const scrollToQuestion = (id: string) => {
        window.setTimeout(() => {
            try { document.getElementById(`sq-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch { /* старый браузер */ }
        }, 0);
    };
    const handleSurveyChange = (id: string, value: SurveyValue) => {
        setDraft(d => ({ ...d, [id]: value }));
        setQErrors(e => { if (!e[id]) return e; const rest = { ...e }; delete rest[id]; return rest; });
    };
    // Ответ сервера `survey_incomplete`: отметить названные вопросы и прокрутить к первому (в порядке анкеты).
    React.useEffect(() => {
        if (!surveyServerErrors || !survey) return;
        const errs: QuestionErrors = {};
        surveyServerErrors.missing.forEach(id => { errs[id] = 'missing'; });
        surveyServerErrors.bad.forEach(id => { errs[id] = 'bad'; });
        setQErrors(errs);
        const first = survey.questions.find(q => errs[q.id]);
        if (first) scrollToQuestion(first.id);
    }, [surveyServerErrors, survey]);

    const inputRef = React.useRef<HTMLInputElement>(null);
    // Куда вернуть курсор после того, как маска перепишет значение. Без этого он прыгает
    // в конец, и исправить цифру в середине номера невозможно — а одна лишняя цифра
    // бронирует подарок на чужой телефон.
    const caretRef = React.useRef<number | null>(null);

    const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const el = e.target;
        const next = applyMask(el.value, el.selectionStart ?? el.value.length, phone, fmt);

        if (next.value === phone) {
            // Значение не изменилось (лишняя цифра сверх маски, правка внутри кода страны) —
            // перерисовки не будет, поэтому возвращаем поле в исходный вид сами.
            el.value = next.value;
            el.setSelectionRange(next.caret, next.caret);
        } else {
            caretRef.current = next.caret;
            setPhone(next.value);
        }

        if (error) setError('');
        if (!inputFired.current) { inputFired.current = true; onEvent?.('field_input', { field: 'phone' }); }
    };

    React.useLayoutEffect(() => {
        if (caretRef.current === null) return;
        inputRef.current?.setSelectionRange(caretRef.current, caretRef.current);
        caretRef.current = null;
    }, [phone]);

    const handlePhoneFocus = () => {
        // Клик по пустому полю ставит курсор в позицию 0, и подставленный код страны
        // оказывается ПРАВЕЕ курсора: первая цифра уезжала перед «+7» и номер перемешивался.
        if (!phone) { setPhone(`+${fmt.code}`); caretRef.current = fmt.code.length + 1; }
        onEvent?.('field_focus', { field: 'phone' });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        onEvent?.('cta_click');
        // Гард обязателен даже при «живой» кнопке: она кликается, просто ведёт к требованию.
        if (blocked) { onEvent?.('submit_blocked', { reason: 'club_required' }); onBlocked?.(); return; }
        // Анкета выше телефона — её и проверяем первой: обязательные заполнены, длина, диапазон числа.
        if (survey) {
            const { missing, bad } = checkSurvey(survey, draft);
            if (missing.length || bad.length) {
                const errs: QuestionErrors = {};
                missing.forEach(id => { errs[id] = 'missing'; });
                bad.forEach(id => { errs[id] = 'bad'; });
                setQErrors(errs);
                const first = survey.questions.find(q => errs[q.id]);
                if (first) scrollToQuestion(first.id);
                onEvent?.('submit_error', { error: 'survey_invalid' });
                return;
            }
        }
        const digits = phoneDigits(phone, fmt);
        if (digits.length < fmt.total) { setError('Введите номер телефона'); return; }
        // Маска принимала любую цифру после кода страны, поэтому опечатка в одну позицию
        // давала «валидный» +7 (798) 185-04-15 — система считала его НОВЫМ номером и
        // бронировала подарок на телефон, которым гость не владеет (29 таких заявок).
        if (!isValidPhone(phone, fmt)) {
            setError(fmt.hint);
            onEvent?.('submit_error', { error: 'phone_not_mobile' });
            return;
        }
        onEvent?.('phone_valid');
        await onSubmit({
            name: '', phone: `+${digits}`, hp, formMs: Date.now() - mountedAt.current,
            ...(survey ? { answers: buildAnswers(survey, draft), surveyAnonymous: survey.anonymous } : {}),
        });
    };

    const inputClass = (hasError: boolean) =>
        `w-full rounded-2xl text-white placeholder:text-white/20 font-medium transition-all input-apple text-center tracking-wide ${isDesktop ? 'px-5 py-5 text-lg' : 'px-4 py-4 text-base'
        } ${hasError ? 'input-error' : ''}`;

    return (
        <form onSubmit={handleSubmit} noValidate={!!survey} className="space-y-4 animate-slide-up-delay-2">
            <div className={`glass rounded-[28px] ${isDesktop ? 'p-8' : 'p-6'}`}>
                <h3 className={`font-black text-white mb-1 ${isDesktop ? 'text-2xl' : 'text-xl'}`}>
                    Забери подарок
                </h3>
                <p className="text-sm text-white/35 mb-5">
                    Введите номер — подарок придёт в приложение после регистрации
                </p>

                {survey && (
                    <SurveyBlock survey={survey} brandColor={brandColor} draft={draft} errors={qErrors}
                        onChange={handleSurveyChange} isDesktop={isDesktop} />
                )}

                <input
                    ref={inputRef}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder={fmt.placeholder}
                    required
                    // В превью ЕРП (/__preview) без автофокуса: фрейм иначе прокручивает страницу к полю и забирает фокус у мастера.
                    autoFocus={!IS_PREVIEW}
                    value={phone}
                    onChange={handlePhoneChange}
                    onFocus={handlePhoneFocus}
                    className={inputClass(!!error)}
                />
                {(error || submitError) && <p className="text-xs text-red-400 mt-2 text-center">{error || submitError}</p>}

                {/* Honeypot. Не `display:none` — часть ботов такие поля пропускает; уводим за
                    пределы экрана, закрываем от табуляции, автозаполнения и скринридеров. */}
                <div aria-hidden="true" className="absolute w-px h-px -left-[9999px] overflow-hidden">
                    <label htmlFor="cf-company">Не заполняйте это поле</label>
                    <input
                        id="cf-company"
                        name="company"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={hp}
                        onChange={(e) => setHp(e.target.value)}
                    />
                </div>
            </div>

            {/* CTA-кнопка */}
            {blocked && blockReason && (
                <p className="text-[13px] text-center font-medium -mb-1" style={{ color: brandColor }}>{blockReason}</p>
            )}

            <button
                type="submit"
                disabled={isLoading}
                aria-disabled={blocked || undefined}
                className={`w-full rounded-2xl font-bold text-black btn-apple disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none ${isDesktop ? 'py-[18px] text-[17px]' : 'py-4 text-base'
                    } ${blocked ? 'opacity-50' : ''}`}
                style={{
                    backgroundColor: brandColor,
                }}
            >
                {isLoading ? (
                    <span className="flex items-center justify-center gap-2">
                        <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Отправляем...
                    </span>
                ) : (
                    ctaText || 'Забрать оффер'
                )}
            </button>

            {survey?.anonymous && (
                <p className="text-[12px] text-white/35 text-center -mt-1">Клуб не увидит ваше имя</p>
            )}

            {/* Дисклеймер. Упоминание SmartCaptcha обязательно: значок капчи мы прячем
                (hideShield), а условия сервиса требуют уведомить о её использовании. */}
            <p className="text-[11px] text-white/15 text-center leading-relaxed px-6">
                Нажимая кнопку, вы даёте{' '}
                <button type="button" onClick={() => { setConsentOpen(true); onEvent?.('consent_open'); }}
                    className="underline decoration-white/10 hover:text-white/30 transition-colors">согласие на обработку персональных данных</button>{' '}
                и принимаете{' '}
                <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer"
                    onClick={() => onEvent?.('privacy_open')}
                    className="underline decoration-white/10 hover:text-white/30 transition-colors">политику конфиденциальности</a>.<br />
                Форма защищена{' '}
                <a href="https://yandex.ru/legal/smartcaptcha_termsofuse/" target="_blank" rel="noopener noreferrer"
                    className="underline decoration-white/10 hover:text-white/30 transition-colors">Yandex SmartCaptcha</a>
            </p>
            {consentOpen && <ConsentSheet clubName={clubName || ''} operator={operator} foreign={foreignTrackers} onClose={() => setConsentOpen(false)} />}
        </form>
    );
};

export default LeadForm;
