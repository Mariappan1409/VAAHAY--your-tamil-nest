import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { LoadingSpinner } from '../components/common'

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

  // Wrong role: do NOT dump customers/sellers on Home — send to the matching login
  // so checkout return path is preserved after the correct account signs in.
  if (allowed.length && !allowed.includes(userRole)) {
    const loginPath = allowed.includes('customer')
      ? '/login'
      : allowed.includes('vendor')
        ? '/seller/login'
        : allowed.includes('super_admin')
          ? '/admin/login'
          : '/login'
    return (
      <Navigate
        to={loginPath}
        replace
        state={{
          from: `${location.pathname}${location.search || ''}`,
          authMessage: 'Please sign in with a customer account to continue checkout.',
        }}
      />
    )
  }

  if (
    requireSellerApproved &&
    userRole === 'vendor' &&
    user.sellerStatus &&
    !['APPROVED', 'approved'].includes(user.sellerStatus)
  ) {
    return <Navigate to="/seller/status" replace />
  }

  return children
}

export default ProtectedRoute
