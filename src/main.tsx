import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { AppErrorBoundary } from './components/ErrorBoundary'
import { installClientErrors } from './utils/clientErrors'

declare const __APP_VERSION__: string

// Ошибки у гостя на странице формы → реестр инцидентов Loot Arena (Дежурство). Адрес страницы не уходит:
// экран — только «tournament» или slug формы (без кода канала и меток), см. utils/clientErrors.ts.
installClientErrors({
  client: 'clubform',
  version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev',
  screen: () => {
    const first = window.location.pathname.split('/').filter(Boolean)[0] || 'home'
    return /^[0-9a-f]{32}$/i.test(first) ? 'tournament' : first
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)
// Бандл живой: инлайн-спасатель в index.html больше не показывает «страница не загрузилась».
const bootFlag = window as Window & { __cfBooted?: boolean }
bootFlag.__cfBooted = true
