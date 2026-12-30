/**
 * Test-only local Firebase Auth Emulator + RS256 credential generator.
 * Uses firebase-admin's native FIREBASE_AUTH_EMULATOR_HOST protocol so
 * server/config/firebaseAdmin.js and server/middleware/firebaseAuth.js
 * execute 100% unmodified during automated testing.
 */

import http from 'http'
import crypto from 'crypto'

function b64url(input) {
  return Buffer.from(typeof input === 'string' ? input : JSON.stringify(input))
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

export async function startMockFirebaseAuth(projectId = 'vaahay-test-project') {
  const users = new Map() // uid -> { localId, email, emailVerified, displayName, disabled }

  // Generate an ephemeral valid RSA private key for cert() initialization
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })

  const server = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    let json
    try {
      json = body ? JSON.parse(body) : {}
    } catch {
      json = {}
    }

    // Handle Identity Toolkit accounts:lookup (used by firebase-admin getUser(uid))
    if (req.url?.includes('accounts:lookup')) {
      const requestedIds = json.localId || []
      const requestedEmails = (json.email || []).map((e) => e.toLowerCase())
      const found = []
      for (const user of users.values()) {
        if (
          requestedIds.includes(user.localId) ||
          (user.email && requestedEmails.includes(user.email.toLowerCase()))
        ) {
          found.push(user)
        }
      }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ users: found }))
    }

    res.writeHead(200, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({}))
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  const host = `127.0.0.1:${port}`

  function registerUser({ uid, email, emailVerified = true, name = '', disabled = false }) {
    const record = {
      localId: uid,
      email,
      emailVerified,
      displayName: name,
      disabled,
      validSince: String(Math.floor(Date.now() / 1000) - 60),
    }
    users.set(uid, record)
    return record
  }

  /**
   * Mint a Firebase Auth Emulator ID token (accepted natively by firebase-admin
   * when FIREBASE_AUTH_EMULATOR_HOST is configured).
   */
  function mintToken({
    uid,
    email,
    emailVerified = true,
    name = '',
    expiresInSeconds = 3600,
    audience = projectId,
  }) {
    if (!users.has(uid)) {
      registerUser({ uid, email, emailVerified, name })
    }
    const now = Math.floor(Date.now() / 1000)
    const header = { alg: 'none', typ: 'JWT' }
    const payload = {
      iss: `https://securetoken.google.com/${projectId}`,
      aud: audience,
      auth_time: now,
      user_id: uid,
      sub: uid,
      iat: now,
      exp: now + expiresInSeconds,
      email,
      email_verified: emailVerified,
      name,
      firebase: {
        identities: { email: [email] },
        sign_in_provider: 'password',
      },
    }
    return `${b64url(header)}.${b64url(payload)}.`
  }

  return {
    host,
    projectId,
    clientEmail: `firebase-adminsdk@${projectId}.iam.gserviceaccount.com`,
    privateKey,
    registerUser,
    mintToken,
    async close() {
      await new Promise((resolve) => server.close(resolve))
    },
  }
}
