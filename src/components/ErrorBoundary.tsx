import React from 'react';
import { isChunkError, reloadOnce } from '../utils/recovery';
import { clearLandingCache } from '../utils/landingCache';
import { reportBoundaryError } from '../utils/clientErrors';

// Границы ошибок рендера. Без них любая ошибка в любом блоке (неожиданное поле в ответе, недоехавший чанк)
// стирает React-дерево целиком — гость видит пустой чёрный экран и уходит.

/**
 * Граница всей страницы: понятный экран с кнопкой «Обновить». Недоехавший файл сборки (релиз, обрыв) —
 * сначала тихая перезагрузка раз в минуту (`reloadOnce`), экран — если не помогло.
 */
export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
    state = { error: null as Error | null };

    static getDerivedStateFromError(error: Error) {
        return { error };
    }

    componentDidCatch(error: Error, info?: React.ErrorInfo) {
        console.error('[clubform] render error:', error);
        if (isChunkError(error)) { reloadOnce('boundary'); return; }
        reportBoundaryError(error, info?.componentStack ?? undefined, 'AppErrorBoundary');
        // Страница упала на данных: кэш прошлого визита мог их и принести — стираем, иначе «Обновить» и повторный
        // вход по ссылке из СМС падали бы снова из кэша до 3 суток (ревью 18.12.2026).
        clearLandingCache();
    }

    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className="min-h-screen flex items-center justify-center px-6">
                <div className="text-center">
                    <h2 className="text-xl font-black text-white mb-2">Страница не открылась</h2>
                    <p className="text-sm text-white/35 max-w-[300px] mx-auto">
                        Чаще всего связь оборвалась на середине загрузки. Обновите страницу — обычно это помогает
                    </p>
                    <button type="button" className="lf-retry" onClick={() => window.location.reload()}>
                        Обновить
                    </button>
                </div>
            </div>
        );
    }
}

/**
 * Граница одного блока страницы (цены, акции, схема зала…): ошибка в блоке убирает только этот блок,
 * оффер и форма заявки остаются. Недоехавший чанк блока — тихая перезагрузка, как у всей страницы.
 */
export class BlockBoundary extends React.Component<{ name: string; resetKey?: unknown; children: React.ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    // Пришли новые данные страницы (свежий ответ поверх кэша) — даём блоку ещё одну попытку.
    componentDidUpdate(prev: { resetKey?: unknown }) {
        if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
    }

    componentDidCatch(error: Error, info?: React.ErrorInfo) {
        console.error(`[clubform] block «${this.props.name}» failed:`, error);
        if (isChunkError(error)) { reloadOnce('block'); return; }
        reportBoundaryError(error, info?.componentStack ?? undefined, `BlockBoundary:${this.props.name}`);
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}
