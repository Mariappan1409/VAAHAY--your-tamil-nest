import { Suspense, useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { LoadingSpinner } from '../common'
import AdminSidebar from './AdminSidebar'
import AdminHeader from './AdminHeader'
import { cn } from '../../utils/cn'
import Seo from '../seo/Seo'

const titles = {
  '/admin': 'Overview',
  '/admin/vendors': 'Vendors',
  '/admin/vendor-applications': 'Vendor Applications',
  '/admin/products': 'Products',
  '/admin/inventory': 'Inventory',
  '/admin/categories': 'Categories',
  '/admin/orders': 'Orders',
  '/admin/commissions': 'Commissions',
  '/admin/withdrawals': 'Withdrawals',
  '/admin/customers': 'Customers',
  '/admin/analytics': 'Analytics',
  '/admin/reviews': 'Reviews',
  '/admin/coupons': 'Coupons & Promotions',
  '/admin/banners': 'Banner Management',
  '/admin/content': 'Content',
  '/admin/notifications': 'Notifications',
  '/admin/reports': 'Reports',
  '/admin/settings': 'Settings',
}

function AdminLayout() {
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const title = useMemo(() => {
    const exact = titles[location.pathname]
    if (exact) return exact
    if (location.pathname.startsWith('/admin/vendors/')) return 'Vendor Details'
    if (location.pathname.startsWith('/admin/vendor-applications/')) {
      return 'Application Details'
    }
    if (location.pathname.startsWith('/admin/orders/')) return 'Order Details'
    if (location.pathname.startsWith('/admin/customers/')) return 'Customer Details'
    if (location.pathname.startsWith('/admin/products/')) return 'Product Review'
    return 'Admin'
  }, [location.pathname])

  return (
    <div className="min-h-screen bg-[#F8F5EF] font-body text-text-primary">
      <Seo title={title} description="Private VAAHAY super admin area." noindex />
      <AdminSidebar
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
        <AdminHeader title={title} onMenuClick={() => setMobileOpen(true)} />
        <main className="px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          <Suspense fallback={<LoadingSpinner className="min-h-[40vh]" label="Loading page" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

export default AdminLayout
