import { verifyFirebaseIdToken } from '../config/firebaseAdmin.js'

/**
 * Read Authorization: Bearer <firebase_id_token> and verify it with Firebase Admin.
 * Returns the decoded token. Does not trust a role sent by the client.
 */
export async function verifyFirebaseRequest(req) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    const err = new Error('Missing or invalid authorization header')
    err.status = 401
    throw err
  }

  const token = header.slice('Bearer '.length).trim()
  if (!token || token === 'undefined' || token === 'null') {
    const err = new Error('Missing or invalid authorization header')
    err.status = 401
    throw err
  }

  try {
    return await verifyFirebaseIdToken(token)
  } catch (err) {
    if (err.code === 'firebase_admin_unconfigured' || err.status === 503) {
      const wrapped = new Error('Firebase Admin is not configured on the server.')
      wrapped.status = 503
      throw wrapped
    }
    const wrapped = new Error('Invalid or expired token')
    wrapped.status = 401
    throw wrapped
  }
}
