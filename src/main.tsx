import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AppErrorBoundary } from './components/layout/AppErrorBoundary.tsx'
import { PersonalMigrationGate } from './components/pwa/PersonalMigrationGate.tsx'
import { pwaManager } from './utils/pwaManager'

// Inicia o registro seguro do Service Worker do CalisteFlow
pwaManager.register()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <PersonalMigrationGate>
        <App />
      </PersonalMigrationGate>
    </AppErrorBoundary>
  </StrictMode>,
)
