import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, LogOut, Menu, Search, Settings, Store } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getNotifications } from '../../services/vendorService'
import { vendorStore } from '../../data/vendor'
import { cn } from '../../utils/cn'

function VendorHeader({ title, onMenuClick }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [profileOpen, setProfileOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const displayName = user?.name || vendorStore.ownerName

  useEffect(() => {
    let cancelled = false
    getNotifications()
      .then((r) => {
        if (!cancelled) setUnread(r.unreadCount || 0)
      })
      .catch(() => {
        if (!cancelled) setUnread(0)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <header className="sticky top-0 z-30 border-b border-secondary/40 bg-[#F8F5EF]/95 backdrop-blur">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-text-primary hover:bg-white lg:hidden"
          onClick={onMenuClick}
          aria-label="Open sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="truncate font-heading text-xl text-text-primary sm:text-2xl">
            {title}
          </h1>
        </div>

        <div className="relative hidden max-w-xs flex-1 md:block lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
          <input
            type="search"
            placeholder="Search orders, products, SKUs..."
            className="h-11 w-full rounded-lg border border-secondary/50 bg-white pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </div>

        <Link
          to="/vendor/notifications"
          className="relative inline-flex h-11 w-11 items-center justify-center rounded-lg text-text-primary hover:bg-white"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
              {unread}
            </span>
          )}
        </Link>

        <div className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((open) => !open)}
            className="inline-flex h-11 items-center gap-2 rounded-lg px-2 text-sm hover:bg-white"
            aria-expanded={profileOpen}
            aria-haspopup="menu"
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-white">
              {displayName
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </span>
            <span className="hidden text-left lg:block">
              <span className="block max-w-[140px] truncate font-medium text-text-primary">
                {displayName}
              </span>
              <span className="block max-w-[140px] truncate text-xs text-text-secondary">
                {vendorStore.storeName}
              </span>
            </span>
          </button>

          {profileOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-secondary/40 bg-white py-1 shadow-card"
            >
              <Link
                to="/vendor/store"
                className={cn(
                  'flex min-h-11 items-center gap-2 px-3 text-sm text-text-secondary hover:bg-background hover:text-primary',
                )}
                onClick={() => setProfileOpen(false)}
              >
                <Store className="h-4 w-4" />
                Store profile
              </Link>
              <Link
                to="/vendor/settings"
                className={cn(
                  'flex min-h-11 items-center gap-2 px-3 text-sm text-text-secondary hover:bg-background hover:text-primary',
                )}
                onClick={() => setProfileOpen(false)}
              >
                <Settings className="h-4 w-4" />
                Settings
              </Link>
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-2 px-3 text-sm text-error hover:bg-error/5"
                onClick={() => {
                  logout()
                  navigate('/seller/login')
                }}
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export default VendorHeader
