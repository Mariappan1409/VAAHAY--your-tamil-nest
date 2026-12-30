/**
 * VAAHAY Express API
 *
 * React Frontend → Express Backend → Supabase → PostgreSQL
 *
 * Privileged Supabase credentials stay on the server only.
 */

import './config/loadEnv.js'
import { validateEnv, getPort } from './config/env.js'
import { createApp, getAllowedOrigins } from './app.js'

validateEnv()

const app = createApp()
const port = getPort()
const allowedOrigins = getAllowedOrigins()

app.listen(port, () => {
  console.log(`[VAAHAY] API listening on http://localhost:${port}`)
  console.log(`[VAAHAY] CORS origins: ${allowedOrigins.join(', ') || '(none)'}`)
})
