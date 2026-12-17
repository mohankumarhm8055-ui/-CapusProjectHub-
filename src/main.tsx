import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/globals.css'
import App from './App.tsx'
import { applyTheme, getThemePreference, subscribeThemeChanges } from './services/themeService'

applyTheme(getThemePreference())
subscribeThemeChanges(() => {
  // Keeps OS system theme changes synced globally across all routes
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
