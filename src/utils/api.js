import { getFirebaseIdToken, signOutFirebase } from '../lib/firebase'

/** Dev falls back to the local API. Production must set VITE_API_URL or serve /api on the same origin. */
const BASE =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api')

function normalizeEndpoint(endpoint) {
  if (!endpoint) return '/'
  // Allow callers to pass "/api/..." or "/products" — both become relative to BASE.
  const cleaned = endpoint.startsWith('/api/')
    ? endpoint.slice(4)
    : endpoint.startsWith('api/')
      ? `/${endpoint.slice(4)}`
      : endpoint
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`
}

export async function api(endpoint, options = {}) {
  const token = await getFirebaseIdToken()
  const url = `${BASE}${normalizeEndpoint(endpoint)}`

  const config = {
    method: options.method || 'GET',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  }

  if (options.body instanceof FormData) {
    config.body = options.body
  } else if (options.body && typeof options.body === 'object') {
    config.body = JSON.stringify(options.body)
    config.headers['Content-Type'] = 'application/json'
  } else if (typeof options.body === 'string') {
    config.body = options.body
  }

  const response = await fetch(url, {
    ...config,
    signal: options.signal,
  })
  const parsed = await response.json().catch(() => ({}))

  // Only clear session on 401 for authenticated endpoints — never for public browse
  // (products/banners/categories), otherwise a stale token nukes the marketplace.
  if (response.status === 401) {
    const pathOnly = normalizeEndpoint(endpoint).split('?')[0]
    const isPublicGet =
      (config.method || 'GET').toUpperCase() === 'GET' &&
      (pathOnly === '/products' ||
        pathOnly.startsWith('/products/') ||
        pathOnly === '/banners' ||
        pathOnly.startsWith('/banners/') ||
        pathOnly === '/health')

    const hadToken = Boolean(token)
    if (hadToken && !isPublicGet && pathOnly !== '/auth/sync') {
      await signOutFirebase()
      const path = window.location.pathname
      if (!path.includes('/login')) {
        window.location.href = path.startsWith('/admin')
          ? '/admin/login'
          : path.startsWith('/vendor') || path.startsWith('/seller')
            ? '/seller/login'
            : '/login'
      }
    }
  }

  if (!response.ok || parsed.success === false) {
    const message = parsed.message || parsed.error || `Request failed (${response.status})`
    const err = new Error(message)
    err.status = response.status
    err.payload = parsed.data ?? parsed
    throw err
  }

  return {
    data: parsed.data ?? parsed,
    pagination: parsed.pagination,
    unreadCount: parsed.unreadCount,
    total: parsed.total,
    message: parsed.message,
    success: true,
  }
}

export const get = (endpoint, options) => api(endpoint, options)
export const post = (endpoint, body) => api(endpoint, { method: 'POST', body })
export const put = (endpoint, body) => api(endpoint, { method: 'PUT', body })
export const del = (endpoint) => api(endpoint, { method: 'DELETE' })
export const upload = (endpoint, formData) =>
  api(endpoint, { method: 'POST', body: formData })
