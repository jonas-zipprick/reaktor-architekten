import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { bleibeAktuell } from './aktualitaet.ts'
import './index.css'
import { App } from './ui/App.tsx'
import { ErrorBoundary } from './ui/ErrorBoundary.tsx'

bleibeAktuell()

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )
}
