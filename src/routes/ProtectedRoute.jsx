import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import LoadingSpinner from '../components/common/LoadingSpinner'

/**
 * roles use DB values: customer | vendor | super_admin
 * Aliases accepted for older route config: seller→vendor, admin→super_admin
 */
function normalizeRoles(roles = []) {
  return roles.map((role) => {
    if (role === 'seller') return 'vendor'
    if (role === 'admin') return 'super_admin'
    return String(role || '').toLowerCase()
  })
}

function ProtectedRoute({ children, roles, requireSellerApproved = false }) {
  const { user, loading, isAuthenticated } = useAuth()
  const location = useLocation()
  const allowed = normalizeRoles(roles || [])
  const userRole = String(user?.role || '').toLowerCase()

  // Distinguish loading vs logged-out — never treat "still loading" as unauthenticated
  if (loading) {
    return <LoadingSpinner className="min-h-[40vh]" label="Checking session" />
  }

  if (!isAuthenticated) {
    const loginPath =
      allowed.length === 1 && allowed[0] === 'super_admin'
        ? '/admin/login'
        : allowed.length === 1 && allowed[0] === 'vendor'
          ? '/seller/login'
          : '/login'
    return (
      <Navigate
        to={loginPath}
        replace
        state={{ from: `${location.pathname}${location.search || ''}` }}
      />
    )
  }

  // Wrong role: redirect to the matching login with a role-appropriate message
  if (allowed.length && !allowed.includes(userRole)) {
    const loginPath = allowed.includes('customer')
      ? '/login'
      : allowed.includes('vendor')
        ? '/seller/login'
        : allowed.includes('super_admin')
          ? '/admin/login'
          : '/login'
    const authMessage = allowed.includes('super_admin')
      ? 'Please sign in with a Super Admin account to access this area.'
      : allowed.includes('vendor')
        ? 'Please sign in with an approved seller account to access the vendor panel.'
        : location.pathname.startsWith('/checkout')
          ? 'Please sign in with a customer account to continue checkout.'
          : 'Please sign in with a customer account to access this page.'
    return (
      <Navigate
        to={loginPath}
        replace
        state={{
          from: `${location.pathname}${location.search || ''}`,
          authMessage,
        }}
      />
    )
  }

  if (
    requireSellerApproved &&
    userRole === 'vendor' &&
    !['APPROVED', 'approved'].includes(user?.sellerStatus || user?.vendor_status || '')
  ) {
    return <Navigate to="/seller/status" replace />
  }

  return children
}

export default ProtectedRoute
