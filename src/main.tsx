import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from './contexts/ThemeContext.tsx'
import { handleStaleBuilds } from './lib/staleBuild'
import { startErrorTracking } from './lib/errorTracking'
import { Analytics } from '@vercel/analytics/react'
import { beforeSend } from './lib/analyticsRedact'
import { loadQuestionPages } from './pages/questions/loadQuestionPages'
import { initSpotlight } from './hooks/useMotion'

// Apply theme before first render to prevent FOUC
;(function () {
  try {
    const stored = localStorage.getItem('theme')
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    if (stored === 'dark' || ((!stored || stored === 'system') && prefersDark)) {
      document.documentElement.classList.add('dark')
    }
  } catch {}
})()

// A tab still on the previous deploy that opens a page it has not loaded yet
// moves to the new build instead of crashing (src/lib/staleBuild.ts).
handleStaleBuilds()

// Errors in this browser reach the admin (src/lib/errorTracking.ts).
startErrorTracking()

// Cards marked .spotlight light their border under the pointer (src/hooks/useMotion.ts).
initSpotlight()

function start() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ThemeProvider>
        <App />
      </ThemeProvider>
      {/* Vercel Web Analytics: page views, no cookies. Private parts of addresses are hidden first (src/lib/analyticsRedact.ts). */}
      <Analytics beforeSend={beforeSend} />
    </StrictMode>,
  )
}

// See src/pages/questions/loadQuestionPages.ts. A failed download still starts the app.
if (window.location.pathname.startsWith('/questions')) void loadQuestionPages().then(start, start)
else start()
