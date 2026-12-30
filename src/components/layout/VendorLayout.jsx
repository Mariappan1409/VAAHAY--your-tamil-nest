import { Suspense, useMemo, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import VendorSidebar from './VendorSidebar'
import VendorHeader from './VendorHeader'
import { useAuth } from '../../context/AuthContext'
import { LoadingSpinner } from '../common'
import { cn } from '../../utils/cn'
import Seo from '../seo/Seo'

const titles = {
  '/vendor': 'Dashboard',
  '/vendor/store': 'Store Profile',
  '/vendor/products': 'Products',
  '/vendor/inventory': 'Inventory',
  '/vendor/orders': 'Orders',
  '/vendor/customers': 'Customers',
  '/vendor/reviews': 'Reviews',
  '/vendor/coupons': 'Coupons',
  '/vendor/analytics': 'Analytics',
  '/vendor/earnings': 'Earnings',
  '/vendor/payouts': 'Payouts',
  '/vendor/notifications': 'Notifications',
  '/vendor/settings': 'Settings',
}

function VendorLayout() {
  const location = useLocation()
  const { user, loading } = useAuth()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const title = useMemo(() => {
    const exact = titles[location.pathname]
    if (exact) return exact
    if (location.pathname.startsWith('/vendor/orders/')) return 'Order Details'
    if (location.pathname.startsWith('/vendor/products/')) return 'Product'
    return 'Vendor'
  }, [location.pathname])

  if (loading) {
    return <LoadingSpinner className="min-h-screen" label="Loading vendor panel" />
  }

  // Only APPROVED vendors may use seller dashboard features (fail closed)
  const vendorStatus = (user?.sellerStatus || user?.vendor_status || '').toUpperCase()
  if (user?.role === 'vendor' && vendorStatus !== 'APPROVED') {
    return <Navigate to="/seller/status" replace />
  }

  return (
    <div className="min-h-screen bg-[#F8F5EF] font-body text-text-primary">
      <Seo title="Seller dashboard" description="Private VAAHAY seller area." noindex />
      <VendorSidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((value) => !value)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div
        className={cn(
          'min-h-screen transition-[padding] duration-200',
          collapsed ? 'lg:pl-[76px]' : 'lg:pl-[260px]',
        )}
      >
        <VendorHeader title={title} onMenuClick={() => setMobileOpen(true)} />
        <main className="px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          <Suspense fallback={<LoadingSpinner className="min-h-[40vh]" label="Loading page" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

export default VendorLayout
