/**
 * Server-only Supabase clients.
 *
 * Uses SUPABASE_URL + SUPABASE_SECRET_KEY from process.env.
 * NEVER import this file into React / Vite / src/.
 *
 * IMPORTANT: Never call signInWithPassword / signUp on the data (admin) client.
 * That replaces the service-role Authorization header with the user JWT and
 * causes RLS recursion / broken public product queries until process restart.
 */

import './loadEnv.js'
import { createClient } from '@supabase/supabase-js'

let dataClient = null

function getSecretKey() {
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY

  if (
    !supabaseUrl ||
    !supabaseSecretKey ||
    supabaseUrl.startsWith('YOUR_') ||
    supabaseSecretKey.startsWith('YOUR_')
  ) {
    throw new Error(
      '[VAAHAY] SUPABASE_URL and SUPABASE_SECRET_KEY must be set to real values on the server.',
    )
  }

  return { supabaseUrl, supabaseSecretKey }
}

function getDataClient() {
  if (dataClient) return dataClient

  const { supabaseUrl, supabaseSecretKey } = getSecretKey()

  dataClient = createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })

  return dataClient
}

/**
 * Ephemeral client for password auth only.
 * Never reuse for table queries — keeps the service-role data client clean.
 */
export function createAuthClient() {
  const { supabaseUrl, supabaseSecretKey } = getSecretKey()
  return createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

/** Server Supabase client (secret key). Do not use in frontend. */
export const supabase = new Proxy(
  {},
  {
    get(_target, prop) {
      const value = getDataClient()[prop]
      return typeof value === 'function' ? value.bind(getDataClient()) : value
    },
  },
)

/**
 * Lightweight connectivity check — does not query marketplace tables.
 */
export async function testSupabaseConnection() {
  const { error } = await getDataClient().from('profiles').select('id').limit(1)
  if (error) {
    throw new Error(error.message || 'Supabase connection failed')
  }
  return true
}

export default supabase
