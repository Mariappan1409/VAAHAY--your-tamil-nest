import { useState, useEffect } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { Bell, Heart, Menu, ShoppingBag, User, X } from 'lucide-react'
import { theme } from '../../styles/theme'
import Container from './Container'
import SearchBar from '../common/SearchBar'
import { cn } from '../../utils/cn'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { useWishlist } from '../../context/WishlistContext'
import { getNotifications } from '../../services/orderService'

const navLinks = [
  { label: 'Categories', to: '/categories' },
  { label: 'Shop', to: '/shop' },
  { label: 'Become Seller', to: '/become-seller' },
]

function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [notifUnread, setNotifUnread] = useState(0)
  const navigate = useNavigate()
  const { isAuthenticated, user, logout } = useAuth()
  const { count: cartCount } = useCart()
  const { count: wishlistCount } = useWishlist()

  useEffect(() => {
    if (!isAuthenticated || user?.role !== 'customer') {
      setNotifUnread(0)
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      getNotifications()
        .then((r) => {
          if (!cancelled) setNotifUnread(r.unreadCount || 0)
        })
        .catch(() => {
          if (!cancelled) setNotifUnread(0)
        })
    }, 1200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isAuthenticated, user?.role])

  const linkClassName = ({ isActive }) =>
    cn(
      'inline-flex min-h-11 items-center text-sm font-medium transition-colors duration-200',
      isActive ? 'text-primary' : 'text-text-secondary hover:text-primary',
    )

  return (
    <header className="sticky top-0 z-50 border-b border-secondary/40 bg-background/95 backdrop-blur-md">
      <Container>
        {/* Row 1: brand + search + actions */}
        <div className="flex items-center gap-3 py-3 lg:gap-5">
          <Link
            to="/"
            className="shrink-0"
            onClick={() => setIsMenuOpen(false)}
          >
            <span className="font-heading text-2xl tracking-wide text-primary sm:text-[1.75rem]">
              {theme.brand.name}
            </span>
            <span className="mt-0.5 hidden text-[10px] font-medium uppercase tracking-[0.16em] text-text-secondary sm:block sm:text-xs">
              {theme.brand.tagline}
            </span>
          </Link>

          {/* Desktop / tablet search — highly visible */}
          <div className="mx-auto hidden min-w-0 flex-1 md:block md:max-w-xl lg:max-w-2xl xl:max-w-3xl">
            <SearchBar />
          </div>

          <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
            <nav className="mr-1 hidden items-center gap-4 xl:gap-5 lg:flex" aria-label="Primary">
              {navLinks.map((link) => (
                <NavLink key={link.to} to={link.to} className={linkClassName}>
                  {link.label}
                </NavLink>
              ))}
            </nav>

            <IconLink to="/wishlist" label="Wishlist" className="hidden sm:inline-flex">
              <Heart className="h-5 w-5" />
              {wishlistCount > 0 && <CountBadge value={wishlistCount} />}
            </IconLink>

            <IconLink to="/cart" label="Cart">
              <ShoppingBag className="h-5 w-5" />
              {cartCount > 0 && <CountBadge value={cartCount} />}
            </IconLink>

            {isAuthenticated && user?.role === 'customer' && (
              <IconLink
                to="/notifications"
                label="Notifications"
                className="hidden sm:inline-flex"
              >
                <Bell className="h-5 w-5" />
                {notifUnread > 0 && <CountBadge value={notifUnread} />}
              </IconLink>
            )}

            <IconLink
              to={isAuthenticated ? '/profile' : '/login'}
              label="Profile"
            >
              <User className="h-5 w-5" />
            </IconLink>

            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-text-primary transition-colors hover:bg-secondary/40 lg:hidden"
              aria-expanded={isMenuOpen}
              aria-controls="mobile-nav"
              aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setIsMenuOpen((open) => !open)}
            >
              {isMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile search — always visible under brand row */}
        <div className="pb-3 md:hidden">
          <SearchBar onNavigate={() => setIsMenuOpen(false)} />
        </div>
      </Container>

      {isMenuOpen && (
        <div
          id="mobile-nav"
          className="border-t border-secondary/40 bg-background lg:hidden"
        >
          <Container>
            <nav className="flex flex-col gap-1 py-3" aria-label="Mobile">
              <NavLink
                to="/"
                className="rounded-lg px-3 py-3 text-sm font-medium text-text-secondary"
                onClick={() => setIsMenuOpen(false)}
              >
                Home
              </NavLink>
              {navLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    cn(
                      'rounded-lg px-3 py-3 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary/5 text-primary'
                        : 'text-text-secondary hover:bg-secondary/30 hover:text-primary',
                    )
                  }
                  onClick={() => setIsMenuOpen(false)}
                >
                  {link.label}
                </NavLink>
              ))}
              <NavLink
                to="/wishlist"
                className="rounded-lg px-3 py-3 text-sm font-medium text-text-secondary sm:hidden"
                onClick={() => setIsMenuOpen(false)}
              >
                Wishlist
              </NavLink>
              <NavLink
                to={isAuthenticated ? '/profile' : '/login'}
                className="rounded-lg px-3 py-3 text-sm font-medium text-text-secondary"
                onClick={() => setIsMenuOpen(false)}
              >
                {isAuthenticated ? 'Profile' : 'Login'}
              </NavLink>
              {isAuthenticated && (
                <button
                  type="button"
                  className="rounded-lg px-3 py-3 text-left text-sm font-medium text-error"
                  onClick={() => {
                    logout()
                    setIsMenuOpen(false)
                    navigate('/')
                  }}
                >
                  Logout
                </button>
              )}
            </nav>
          </Container>
        </div>
      )}
    </header>
  )
}

function IconLink({ children, label, to, className = '' }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={cn(
        'relative inline-flex h-11 w-11 items-center justify-center rounded-lg text-text-primary transition-colors duration-200 hover:bg-secondary/40 hover:text-primary',
        className,
      )}
    >
      {children}
    </Link>
  )
}

function CountBadge({ value }) {
  return (
    <span className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-medium text-white">
      {value}
    </span>
  )
}

export default Navbar
