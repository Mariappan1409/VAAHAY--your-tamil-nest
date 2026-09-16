/**
 * Server-side environment validation.
 * Never log secret values — only variable names.
 */

import './loadEnv.js'

const required = [
  'SUPABASE_URL',
  'SUPABASE_SECRET_KEY',
  'CLIENT_URL',
]

export function validateEnv() {
  const missing = required.filter((key) => {
    const value = process.env[key]
    return !value || value.startsWith('YOUR_')
  })

  if (missing.length > 0) {
    console.error(
      '[VAAHAY] Missing or placeholder environment variables:\n' +
        missing.map((key) => `  - ${key}`).join('\n') +
        '\n\nCopy .env.example to .env and fill in real values. ' +
        'Never commit secrets or expose SUPABASE_SECRET_KEY to the frontend.',
    )
    process.exit(1)
  }
}

export function getPort() {
  const port = Number(process.env.PORT)
  return Number.isFinite(port) && port > 0 ? port : 5000
}
