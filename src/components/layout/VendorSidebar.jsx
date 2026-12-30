import { NavLink } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingBag,
  Star,
  Store,
  Tags,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { theme } from '../../styles/theme'
import { cn } from '../../utils/cn'
import { useAuth } from '../../context/AuthContext'

const navSections = [
  {
    title: 'Overview',
    items: [{ label: 'Dashboard', to: '/vendor', icon: LayoutDashboard, end: true }],
  },
  {
    title: 'Store',
    items: [
      { label: 'Store', to: '/vendor/store', icon: Store },
      { label: 'Products', to: '/vendor/products', icon: Package },
      { label: 'Inventory', to: '/vendor/inventory', icon: Boxes },
    ],
  },
  {
    title: 'Sales',
    items: [
      { label: 'Orders', to: '/vendor/orders', icon: ShoppingBag },
      { label: 'Customers', to: '/vendor/customers', icon: Users },
      { label: 'Reviews', to: '/vendor/reviews', icon: Star },
      { label: 'Coupons', to: '/vendor/coupons', icon: Tags },
    ],
  },
  {
    title: 'Finance',
    items: [
      { label: 'Earnings', to: '/vendor/earnings', icon: Wallet },
      { label: 'Payouts', to: '/vendor/payouts', icon: Wallet },
    ],
  },
  {
    title: 'Insights',
    items: [
      { label: 'Analytics', to: '/vendor/analytics', icon: BarChart3 },
      { label: 'Notifications', to: '/vendor/notifications', icon: Bell },
    ],
  },
  {
    title: 'Account',
    items: [{ label: 'Settings', to: '/vendor/settings', icon: Settings }],
  },
]

function VendorSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) {
  const { user } = useAuth()
  const storeName = user?.store_name || user?.name || 'Your store'
  const place = [user?.store_city, user?.store_country].filter(Boolean).join(', ')

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-text-primary/40 lg:hidden"
          aria-label="Close sidebar"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-secondary/40 bg-white transition-all duration-200',
          collapsed ? 'lg:w-[76px]' : 'lg:w-[260px]',
          'w-[280px] max-w-[85vw]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-secondary/40 px-4">
          <div className={cn('min-w-0', collapsed && 'lg:hidden')}>
            <p className="truncate font-heading text-xl text-primary">
              {theme.brand.name}
            </p>
            <p className="truncate text-[10px] uppercase tracking-[0.14em] text-text-secondary">
              Vendor Panel
            </p>
          </div>
          {collapsed && (
            <span className="hidden font-heading text-lg text-primary lg:inline">
              V
            </span>
          )}
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-text-secondary hover:bg-background lg:hidden"
            onClick={onCloseMobile}
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!collapsed && (
          <div className="hidden border-b border-secondary/40 px-4 py-3 lg:block">
            <p className="truncate text-sm font-medium text-text-primary">
              {storeName}
            </p>
            <p className="truncate text-xs text-text-secondary">
              {place || 'Store profile'}
            </p>
          </div>
        )}

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
          {navSections.map((section) => (
            <div key={section.title}>
              {!collapsed && (
                <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-text-secondary">
                  {section.title}
                </p>
              )}
              <ul className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={`${section.title}-${item.label}`}>
                      <NavLink
                        to={item.to}
                        end={item.end}
                        onClick={onCloseMobile}
                        title={item.label}
                        className={({ isActive }) =>
                          cn(
                            'flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-primary/10 text-primary'
                              : 'text-text-secondary hover:bg-background hover:text-primary',
                            collapsed && 'lg:justify-center lg:px-2',
                          )
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className={cn(collapsed && 'lg:hidden')}>
                          {item.label}
                        </span>
                      </NavLink>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="hidden border-t border-secondary/40 p-3 lg:block">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg text-sm text-text-secondary hover:bg-background hover:text-primary"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>
    </>
  )
}

export default VendorSidebar
