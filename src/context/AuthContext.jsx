import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { getRedirectResult, onAuthStateChanged } from 'firebase/auth'
import { getFirebaseAuth, isFirebaseConfigured } from '../lib/firebase'
import { mapFirebaseError } from '../lib/firebaseErrors'
import { removeStorage } from '../utils/storage'
import * as authService from '../services/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const generation = useRef(0)

  useEffect(() => {
    removeStorage('vaahay_token')
    removeStorage('vaahay_session')

    if (!isFirebaseConfigured()) {
      setLoading(false)
      setAuthError('Firebase is not configured. Add the VITE_FIREBASE_* variables.')
      return undefined
    }

    const auth = getFirebaseAuth()
    let active = true

    getRedirectResult(auth).catch((error) => {
      if (!active) return
      const mapped = mapFirebaseError(error)
      if (mapped.message) setAuthError(mapped.message)
    })

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const ticket = ++generation.current
      if (!firebaseUser) {
        if (active && ticket === generation.current) {
          setUser(null)
          setLoading(false)
        }
        return
      }

      try {
        const session = await authService.syncCurrentUser()
        if (!active || ticket !== generation.current) return
        setUser(session)
        setAuthError('')
      } catch (error) {
        if (!active || ticket !== generation.current) return
        setUser(null)
        setAuthError(error.message || 'Could not load your account.')
      } finally {
        if (active && ticket === generation.current) setLoading(false)
      }
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  function commitSession(session) {
    generation.current += 1
    setUser(session)
    setAuthError('')
    setLoading(false)
    return session
  }

  const value = useMemo(
    () => ({
      user,
      loading,
      authError,
      isAuthenticated: Boolean(user),
      isCustomer: user?.role === 'customer',
      isSeller: user?.role === 'vendor',
      isAdmin: user?.role === 'super_admin',
      async login(credentials) {
        const session = await authService.login(credentials)
        return commitSession(session)
      },
      async loginWithGoogle() {
        const session = await authService.loginWithGoogle()
        return commitSession(session)
      },
      async registerCustomer(payload) {
        const session = await authService.registerCustomer(payload)
        return commitSession(session)
      },
      async resendVerification() {
        return authService.resendVerification()
      },
      async requestPasswordReset(payload) {
        return authService.requestPasswordReset(payload)
      },
      async resetPassword(payload) {
        return authService.resetPassword(payload)
      },
      async registerSeller(payload) {
        const session = await authService.registerSeller(payload)
        return commitSession(session)
      },
      async updateProfile(updates) {
        const session = await authService.updateProfile(user, updates)
        return commitSession(session)
      },
      logout() {
        generation.current += 1
        setUser(null)
        setAuthError('')
        return authService.logout()
      },
    }),
    [user, loading, authError],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
