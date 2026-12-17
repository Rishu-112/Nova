import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'sonner'
import App from './App'
import { TooltipProvider } from './components/ui/primitives'
import { API_URL } from './lib/config'
import './index.css'
import { applyTheme, useUI } from './store/ui'

applyTheme(useUI.getState().theme)

// Wake the API early: the free Render plan sleeps when idle and takes ~50 s to start.
// Fire-and-forget, so the server is usually warm by the time an interview begins.
fetch(`${API_URL}/health`, { mode: 'cors', cache: 'no-store' }).catch(() => {})

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <TooltipProvider>
          <App />
          <Toaster position="bottom-right" theme={useUI.getState().theme} toastOptions={{ className: '!bg-card !border-line !text-fg !rounded-xl' }} />
        </TooltipProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
