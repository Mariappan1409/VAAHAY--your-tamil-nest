import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/globals.css'
import App from './App.jsx'
import { testSupabaseClientConnection } from './services/supabase.js'

// Temporary development-only Supabase client check (no tables / no marketplace logic)
if (import.meta.env.DEV) {
  testSupabaseClientConnection().then((result) => {
    if (result.ok) {
      console.info('[VAAHAY] Supabase client:', result.message)
    } else {
      console.warn('[VAAHAY] Supabase client:', result.message)
    }
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
