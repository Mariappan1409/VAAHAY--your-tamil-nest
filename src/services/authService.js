import { get, post, put } from '../utils/api'
import { setStorage, removeStorage, getStorage } from '../utils/storage'

const SESSION_KEY = 'vaahay_session'
const TOKEN_KEY = 'vaahay_token'

function buildSession(loginData, profile) {
  return {
    id: profile?.id || loginData?.user?.id,
    authUserId: loginData?.user?.id,
    email: loginData?.user?.email || profile?.email,
    name: profile?.full_name || profile?.name || loginData?.user?.email,
    full_name: profile?.full_name,
    phone: profile?.phone,
    role: profile?.role || 'customer',
    token: loginData?.token,
    refreshToken: loginData?.refreshToken,
    sellerStatus: profile?.vendor_status || profile?.sellerStatus,
    vendor_status: profile?.vendor_status,
    vendorId: profile?.vendor_id,
  }
}

export async function login({ email, password }) {
  const { data: loginData } = await post('/auth/login', { email, password })

  if (!loginData?.token) {
    throw new Error('Login failed — no token returned.')
  }

  // Persist token before /me so the Authorization header is available.
  setStorage(TOKEN_KEY, loginData.token)

  let profile
  try {
    const me = await get('/auth/me')
    profile = me.data || {}
  } catch (err) {
    removeStorage(TOKEN_KEY)
    removeStorage(SESSION_KEY)
    throw new Error(
      err.message || 'Login succeeded but profile could not be loaded. Account may be incomplete.',
    )
  }

  if (!profile?.role) {
    removeStorage(TOKEN_KEY)
    removeStorage(SESSION_KEY)
    throw new Error('Login succeeded but no role was returned for this account.')
  }

  const session = buildSession(loginData, profile)
  setStorage(SESSION_KEY, session)
  return session
}

export async function registerCustomer({ name, email, password, phone }) {
  const { data } = await post('/auth/register', {
    name,
    email,
    password,
    phone,
    role: 'customer',
  })
  return data
}

export async function registerSeller({ name, email, password, phone, business, kyc }) {
  await post('/auth/register', {
    name,
    email,
    password,
    phone,
    role: 'vendor',
  })

  // Auto-login so vendor registration can continue authenticated
  const session = await login({ email, password })

  const storeName = business?.businessName || business?.store_name || name
  const { data: vendor, message } = await post('/vendors/register', {
    store_name: storeName,
    business_name: storeName,
    business_type: business?.businessType || business?.business_type,
    description: business?.description || null,
    gst_number: business?.gstNumber || business?.gst_number,
    tax_number: business?.gstNumber || business?.gst_number || business?.tax_number,
    address: business?.address,
    city: business?.city,
    state: business?.state,
    country: business?.country || 'India',
    pincode: business?.pincode,
    kyc,
  })

  // Refresh session with PENDING vendor status
  const me = await get('/auth/me')
  const profile = me.data || {}
  const updated = buildSession(
    {
      user: { id: session.authUserId, email: session.email },
      token: session.token,
      refreshToken: session.refreshToken,
    },
    {
      ...profile,
      vendor_id: vendor?.id || profile.vendor_id,
      vendor_status: vendor?.status || profile.vendor_status || 'PENDING',
    },
  )
  updated.registrationMessage =
    message || 'Registration successful. Your seller account is waiting for approval.'
  setStorage(SESSION_KEY, updated)
  return updated
}

export async function verifyEmail({ email, code }) {
  return post('/auth/verify-email', { email, code })
}

export async function requestPasswordReset({ email }) {
  return post('/auth/forgot-password', { email })
}

export async function resetPassword({ email, token, password }) {
  return post('/auth/reset-password', { email, token, password })
}

export async function updateProfile(_userId, updates) {
  const { data } = await put('/auth/me', {
    name: updates.name || updates.full_name,
    phone: updates.phone,
  })
  const session = {
    ...getStorage(SESSION_KEY),
    ...buildSession(
      { user: { id: getStorage(SESSION_KEY)?.authUserId }, token: getStorage(TOKEN_KEY) },
      data,
    ),
  }
  setStorage(SESSION_KEY, session)
  return session
}

export function getSession() {
  return getStorage(SESSION_KEY)
}

export function logout() {
  removeStorage(SESSION_KEY)
  removeStorage(TOKEN_KEY)
}
