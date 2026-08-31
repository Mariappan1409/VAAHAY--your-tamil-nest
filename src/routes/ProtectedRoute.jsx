import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { LoadingSpinner } from '../components/common'

function ProtectedRoute({ children, roles, requireSellerApproved = false }) {
  const { user, loading, isAuthenticated } = useAuth()
  const location = useLocation()

  if (loading) {
    return <LoadingSpinner className="min-h-[40vh]" label="Checking session" />
  }

  if (!isAuthenticated) {
    const loginPath =
      roles?.length === 1 && roles[0] === 'admin'
        ? '/admin/login'
        : roles?.length === 1 && roles[0] === 'seller'
          ? '/seller/login'
          : '/login'
    return <Navigate to={loginPath} replace state={{ from: location.pathname }} />
  }

  if (roles?.length && !roles.includes(user.role)) {
    return <Navigate to="/" replace />
  }

  if (requireSellerApproved && user.role === 'seller' && user.sellerStatus !== 'approved') {
    return <Navigate to="/seller/status" replace />
  }

  return children
}

export default ProtectedRoute
