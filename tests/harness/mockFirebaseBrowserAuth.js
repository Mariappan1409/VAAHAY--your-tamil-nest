/**
 * Test-only browser shim for `firebase/auth` used ONLY by tests/harness/vite.test.config.js.
 * Talks to the local test Firebase Auth emulator over HTTP so real Chrome E2E tests
 * exercise the unmodified React AuthContext, authService, ProtectedRoute, and Express
 * firebase-admin verification end-to-end.
 */

const STORAGE_KEY = '__vaahay_test_fb_user__'
const listeners = new Set()

const authInstance = {
  currentUser: null,
}

function hydrateUser(raw) {
  if (!raw) return null
  return {
    uid: raw.uid,
    email: raw.email,
    displayName: raw.displayName || '',
    emailVerified: Boolean(raw.emailVerified),
    providerData: raw.providerData || [{ providerId: 'password' }],
    async getIdToken() {
      return raw.token
    },
  }
}

function loadStored() {
  try {
    const text = localStorage.getItem(STORAGE_KEY)
    if (!text) return null
    return hydrateUser(JSON.parse(text))
  } catch {
    return null
  }
}

function persistAndNotify(raw) {
  if (raw) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(raw))
    authInstance.currentUser = hydrateUser(raw)
  } else {
    localStorage.removeItem(STORAGE_KEY)
    authInstance.currentUser = null
  }
  for (const cb of listeners) {
    try {
      cb(authInstance.currentUser)
    } catch {
      /* ignore */
    }
  }
  return authInstance.currentUser
}

async function callAuthEmulator(endpoint, payload) {
  const res = await fetch(`/__test_auth${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(json.message || 'Authentication failed')
    err.code = json.code || 'auth/invalid-credential'
    throw err
  }
  return json
}

export const browserLocalPersistence = 'LOCAL'

export function getAuth() {
  if (!authInstance.currentUser) {
    authInstance.currentUser = loadStored()
  }
  return authInstance
}

export async function setPersistence() {
  return undefined
}

export async function getRedirectResult() {
  return null
}

export function onAuthStateChanged(_auth, callback) {
  listeners.add(callback)
  const current = loadStored()
  authInstance.currentUser = current
  Promise.resolve().then(() => callback(current))
  return () => listeners.delete(callback)
}

export async function signInWithEmailAndPassword(_auth, email, password) {
  const data = await callAuthEmulator('/signin', { email, password })
  const user = persistAndNotify(data)
  return { user }
}

export async function createUserWithEmailAndPassword(_auth, email, password) {
  const data = await callAuthEmulator('/signup', { email, password })
  const user = persistAndNotify(data)
  return { user }
}

export class GoogleAuthProvider {
  setCustomParameters() {}
}

export async function signInWithPopup() {
  const data = await callAuthEmulator('/google', {})
  const user = persistAndNotify(data)
  return { user }
}

export async function signInWithRedirect() {
  return signInWithPopup()
}

export async function updateProfile(user, updates) {
  if (!user) return
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  stored.displayName = updates?.displayName || stored.displayName
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
  authInstance.currentUser = hydrateUser(stored)
}

export async function sendEmailVerification() {
  return undefined
}

export async function sendPasswordResetEmail(_auth, email) {
  await callAuthEmulator('/reset-request', { email })
}

export async function confirmPasswordReset(_auth, oobCode, password) {
  await callAuthEmulator('/reset-confirm', { oobCode, password })
}

export async function signOut() {
  persistAndNotify(null)
}
