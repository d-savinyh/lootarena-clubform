import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { AppErrorBoundary } from './components/ErrorBoundary'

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
