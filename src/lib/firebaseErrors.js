const MESSAGES = {
  'auth/invalid-email': 'That email address is not valid.',
  'auth/user-not-found': 'No account found for that email.',
  'auth/wrong-password': 'Wrong password.',
  'auth/invalid-credential': 'Invalid email or password.',
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.',
  'auth/cancelled-popup-request': 'Google sign-in was cancelled.',
  'auth/popup-blocked': 'The Google window was blocked. Allow popups, or try again to continue in the same tab.',
  'auth/unauthorized-domain': 'This domain is not authorized for sign-in. Add it in the Firebase console.',
  'auth/operation-not-supported-in-this-environment': 'This browser blocked the Google window. Trying the redirect sign-in instead.',
  'auth/account-exists-with-different-credential':
    'An account already exists for this email. Sign in with email and password, then you can use Google next time.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/invalid-api-key': 'Firebase configuration is invalid. Check the VITE_FIREBASE_* variables.',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
    'Firebase configuration is invalid. Check the VITE_FIREBASE_* variables.',
  'auth/expired-action-code': 'This reset link has expired. Request a new one.',
  'auth/invalid-action-code': 'This reset link is invalid. Request a new one.',
  'auth/missing-email': 'Enter the email address for this account.',
}

export function mapFirebaseError(error) {
  const code = String(error?.code || '')
  if (MESSAGES[code]) return new Error(MESSAGES[code])
  if (code.startsWith('auth/')) return new Error('Authentication failed. Try again.')
  if (error instanceof Error && error.message) return error
  return new Error('Authentication failed. Try again.')
}
