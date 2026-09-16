import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import * as authService from '../services/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setUser(authService.getSession())
    setLoading(false)
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      isCustomer: user?.role === 'customer',
      isSeller: user?.role === 'vendor',
      isAdmin: user?.role === 'super_admin',
      async login(credentials) {
        const session = await authService.login(credentials)
        setUser(session)
        return session
      },
      async registerCustomer(payload) {
        return authService.registerCustomer(payload)
      },
      async verifyEmail(payload) {
        return authService.verifyEmail(payload)
      },
      async requestPasswordReset(payload) {
        return authService.requestPasswordReset(payload)
      },
      async resetPassword(payload) {
        return authService.resetPassword(payload)
      },
      async registerSeller(payload) {
        const session = await authService.registerSeller(payload)
        setUser(session)
        return session
      },
      async updateProfile(updates) {
        const session = await authService.updateProfile(user.id, updates)
        setUser(session)
        return session
      },
      logout() {
        authService.logout()
        setUser(null)
      },
    }),
    [user, loading],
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
