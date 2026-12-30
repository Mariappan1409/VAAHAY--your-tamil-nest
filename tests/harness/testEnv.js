/**
 * Shared test environment bootstrapper.
 * Starts the schema-enforcing local Supabase server, local Firebase Auth emulator,
 * and real Express API app on ephemeral localhost ports.
 *
 * IMPORTANT: Call bootTestEnv() BEFORE importing server modules that cache Supabase config.
 */

import { startMockSupabaseServer } from './mockSupabaseServer.js'
import { startMockFirebaseAuth } from './mockFirebaseAuth.js'

let singleton = null

export async function bootTestEnv() {
  if (singleton) return singleton

  const mockSupabase = await startMockSupabaseServer()
  const mockFirebase = await startMockFirebaseAuth('vaahay-test-project')

  process.env.SUPABASE_URL = mockSupabase.url
  process.env.SUPABASE_SECRET_KEY = 'test-service-role-secret-key'
  process.env.CLIENT_URL = 'http://localhost:5173'
  process.env.FIREBASE_AUTH_EMULATOR_HOST = mockFirebase.host
  process.env.FIREBASE_PROJECT_ID = mockFirebase.projectId
  process.env.FIREBASE_CLIENT_EMAIL = mockFirebase.clientEmail
  process.env.FIREBASE_PRIVATE_KEY = mockFirebase.privateKey
  process.env.NODE_ENV = 'test'
  delete process.env.PAYMENTS_MODE
  delete process.env.SITE_URL

  const [{ createApp }, { resetRateLimits }, { clearPlatformVendorCache }] = await Promise.all([
    import('../../server/app.js'),
    import('../../server/middleware/security.js'),
    import('../../server/utils/ownership.js'),
  ])

  const app = createApp()
  const apiServer = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  const { port } = apiServer.address()
  const apiBase = `http://127.0.0.1:${port}/api`

  async function request(method, path, { token, body, rawBody, headers = {} } = {}) {
    const reqHeaders = { ...headers }
    if (token) reqHeaders.Authorization = `Bearer ${token}`
    if (body !== undefined && rawBody === undefined) {
      reqHeaders['Content-Type'] = 'application/json'
    }
    const res = await fetch(`${apiBase}${path}`, {
      method,
      headers: reqHeaders,
      body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
    })
    const text = await res.text()
    let json
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = null
    }
    return { status: res.status, headers: res.headers, json, text }
  }

  function resetAll() {
    mockSupabase.reset()
    resetRateLimits()
    clearPlatformVendorCache()
    process.env.NODE_ENV = 'test'
    delete process.env.PAYMENTS_MODE
    delete process.env.SITE_URL
  }

  singleton = {
    apiBase,
    apiUrl: `http://127.0.0.1:${port}`,
    supabase: mockSupabase,
    firebase: mockFirebase,
    request,
    resetAll,
    async teardown() {
      await new Promise((resolve) => apiServer.close(resolve))
      await mockSupabase.close()
      await mockFirebase.close()
      singleton = null
    },
  }

  return singleton
}

/** Minimal valid 1x1 PNG buffer for real upload tests */
export const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
