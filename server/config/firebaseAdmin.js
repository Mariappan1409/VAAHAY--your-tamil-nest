import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

export function isFirebaseAdminConfigured() {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY,
  )
}

export function getFirebaseAuthAdmin() {
  if (!isFirebaseAdminConfigured()) {
    const err = new Error('Firebase Admin is not configured on the server.')
    err.status = 503
    err.code = 'firebase_admin_unconfigured'
    throw err
  }

  if (!getApps().length) {
    const privateKey = process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey,
      }),
    })
  }

  return getAuth()
}

export async function verifyFirebaseIdToken(token) {
  return getFirebaseAuthAdmin().verifyIdToken(token)
}
