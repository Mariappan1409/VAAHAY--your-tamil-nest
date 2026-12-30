import { initializeApp } from 'firebase/app'
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  signOut,
} from 'firebase/auth'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

let app = null
let auth = null
let persistenceReady = null

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId)
}

export function getFirebaseAuth() {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase is not configured. Add the VITE_FIREBASE_* variables and reload.')
  }

  if (!app) {
    app = initializeApp(firebaseConfig)
    auth = getAuth(app)
    persistenceReady = setPersistence(auth, browserLocalPersistence)
  }

  return auth
}

export function ensureFirebasePersistence() {
  getFirebaseAuth()
  return persistenceReady
}

export async function getFirebaseIdToken() {
  if (!isFirebaseConfigured()) return null
  const current = getFirebaseAuth().currentUser
  if (!current) return null
  return current.getIdToken()
}

export async function signOutFirebase() {
  if (!isFirebaseConfigured()) return
  const current = getFirebaseAuth()
  if (current.currentUser) await signOut(current)
}
