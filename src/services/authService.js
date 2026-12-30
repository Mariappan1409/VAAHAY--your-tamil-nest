import {
  GoogleAuthProvider,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile as updateFirebaseProfile,
} from 'firebase/auth'
import { post, get, put } from '../utils/api'
import { removeStorage } from '../utils/storage'
import {
  ensureFirebasePersistence,
  getFirebaseAuth,
  signOutFirebase,
} from '../lib/firebase'
import { mapFirebaseError } from '../lib/firebaseErrors'

const POPUP_FALLBACK = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
  'auth/cancelled-popup-request',
])

function buildSession(profile) {
  const role = profile?.role
  if (!role) {
    throw new Error('No role was returned for this account.')
  }

  const sellerStatus = profile.vendor_status || (role === 'vendor' ? 'PENDING' : null)

  return {
    id: profile.id,
    email: profile.email,
    name: profile.full_name || profile.email,
    full_name: profile.full_name,
    phone: profile.phone,
    role,
    sellerStatus,
    vendor_status: sellerStatus,
    vendorId: profile.vendor_id,
    store_name: profile.store_name,
    store_city: profile.store_city,
    store_country: profile.store_country,
  }
}

export async function syncCurrentUser({ name, phone } = {}) {
  const body = {}
  if (name) body.name = name
  if (phone !== undefined && phone !== null) body.phone = phone
  const { data } = await post('/auth/sync', body)
  return buildSession(data)
}

async function finishSignIn(extra) {
  try {
    return await syncCurrentUser(extra)
  } catch (error) {
    if (error.status !== 403) await signOutFirebase()
    throw error
  }
}

export async function login({ email, password }) {
  try {
    await ensureFirebasePersistence()
    const auth = getFirebaseAuth()
    await signInWithEmailAndPassword(auth, email.trim(), password)
    return finishSignIn()
  } catch (error) {
    throw mapFirebaseError(error)
  }
}

export async function loginWithGoogle() {
  try {
    await ensureFirebasePersistence()
    const auth = getFirebaseAuth()
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })

    try {
      await signInWithPopup(auth, provider)
    } catch (error) {
      if (error?.code === 'auth/popup-closed-by-user') throw error
      if (POPUP_FALLBACK.has(error?.code)) {
        await signInWithRedirect(auth, provider)
        const redirecting = new Error('Redirecting to Google…')
        redirecting.code = 'auth/redirect-started'
        throw redirecting
      }
      throw error
    }

    return finishSignIn()
  } catch (error) {
    if (error?.code === 'auth/redirect-started') throw error
    throw mapFirebaseError(error)
  }
}

export async function registerCustomer({ name, email, password, phone }) {
  try {
    await ensureFirebasePersistence()
    const auth = getFirebaseAuth()
    const credential = await createUserWithEmailAndPassword(auth, email.trim(), password)
    if (name?.trim()) {
      await updateFirebaseProfile(credential.user, { displayName: name.trim() })
    }
    await sendEmailVerification(credential.user)
    return finishSignIn({ name: name?.trim(), phone: phone || null })
  } catch (error) {
    throw mapFirebaseError(error)
  }
}

export async function registerSeller({ name, email, password, phone, business, kyc }) {
  try {
    await ensureFirebasePersistence()
    const auth = getFirebaseAuth()
    let current = auth.currentUser

    if (!current) {
      if (!password) {
        throw new Error('Your sign-in expired. Start seller registration again.')
      }
      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password)
      current = credential.user
      if (name?.trim()) await updateFirebaseProfile(current, { displayName: name.trim() })
      await sendEmailVerification(current)
    } else if (
      email &&
      current.email &&
      current.email.toLowerCase() !== String(email).toLowerCase()
    ) {
      throw new Error('The signed-in email does not match this registration.')
    }

    await syncCurrentUser({ name: name?.trim(), phone: phone || null })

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

    const me = await get('/auth/me')
    const session = buildSession({
      ...(me.data || {}),
      vendor_id: vendor?.id || me.data?.vendor_id,
      vendor_status: vendor?.status || me.data?.vendor_status || 'PENDING',
    })
    session.registrationMessage =
      message || 'Registration successful. Your seller account is waiting for approval.'
    return session
  } catch (error) {
    throw mapFirebaseError(error)
  }
}

export async function resendVerification() {
  try {
    const auth = getFirebaseAuth()
    const current = auth.currentUser
    if (!current) throw new Error('Sign in to resend the verification email.')
    const googleVerified = current.providerData?.some((entry) => entry.providerId === 'google.com')
    if (current.emailVerified || googleVerified) {
      return { message: 'This account is already verified.' }
    }
    await sendEmailVerification(current)
    return { message: 'Verification email sent.' }
  } catch (error) {
    throw mapFirebaseError(error)
  }
}

export async function requestPasswordReset({ email }) {
  try {
    await ensureFirebasePersistence()
    const auth = getFirebaseAuth()
    await sendPasswordResetEmail(auth, email.trim(), {
      url: `${window.location.origin}/login`,
      handleCodeInApp: false,
    })
    return { message: 'Password reset email sent. Check your inbox.' }
  } catch (error) {
    throw mapFirebaseError(error)
  }
}

export async function resetPassword({ oobCode, password }) {
  try {
    await ensureFirebasePersistence()
    const auth = getFirebaseAuth()
    if (!oobCode) {
      throw new Error('Open the reset link in your email to choose a new password.')
    }
    await confirmPasswordReset(auth, oobCode, password)
    return { message: 'Password updated. You can sign in now.' }
  } catch (error) {
    throw mapFirebaseError(error)
  }
}

export async function updateProfile(current, updates) {
  const { data } = await put('/auth/me', {
    name: updates.name || updates.full_name,
    phone: updates.phone,
  })
  return buildSession({ ...current, ...data })
}

export async function logout() {
  removeStorage('vaahay_session')
  removeStorage('vaahay_token')
  await signOutFirebase()
}
