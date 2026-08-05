import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react'
import { theme } from '../../styles/theme'
import Container from './Container'
import { cn } from '../../utils/cn'

const navLinks = [
  { label: 'Home', to: '/' },
  { label: 'Shop', to: '/shop' },
  { label: 'Categories', to: '/categories' },
  { label: 'Become Seller', to: '/become-seller' },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
]

function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  const linkClassName = ({ isActive }) =>
    cn(
      'text-sm font-medium transition-colors duration-200',
      isActive ? 'text-primary' : 'text-text-secondary hover:text-primary',
    )

  return (
    <header className="sticky top-0 z-50 border-b border-secondary/40 bg-background/95 backdrop-blur-md">
      <Container>
        <div className="flex h-16 items-center justify-between gap-4 lg:h-20">
          {/* Logo */}
          <Link
            to="/"
            className="shrink-0"
            onClick={() => setIsMenuOpen(false)}
          >
            <span className="font-heading text-2xl tracking-wide text-primary sm:text-[1.75rem]">
              {theme.brand.name}
            </span>
            <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-[0.16em] text-text-secondary sm:text-xs">
              {theme.brand.tagline}
            </span>
          </Link>

          {/* Desktop nav */}
          <nav
            className="hidden items-center gap-6 xl:gap-8 lg:flex"
            aria-label="Primary"
          >
            {navLinks.map((link) => (
              <NavLink key={link.to} to={link.to} className={linkClassName} end={link.to === '/'}>
                {link.label}
              </NavLink>
            ))}
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-1 sm:gap-2">
            <IconButton label="Search">
              <Search className="h-5 w-5" />
            </IconButton>
            <IconButton label="Wishlist" className="hidden sm:inline-flex">
              <Heart className="h-5 w-5" />
            </IconButton>
            <IconButton label="Cart">
              <ShoppingBag className="h-5 w-5" />
            </IconButton>
            <IconButton label="Profile" className="hidden sm:inline-flex">
              <User className="h-5 w-5" />
            </IconButton>

            <button
              type="button"
              className="inline-flex items-center justify-center rounded-lg p-2 text-text-primary transition-colors hover:bg-secondary/40 lg:hidden"
              aria-expanded={isMenuOpen}
              aria-controls="mobile-nav"
              aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setIsMenuOpen((open) => !open)}
            >
              {isMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </Container>

      {/* Mobile menu */}
      {isMenuOpen && (
        <div
          id="mobile-nav"
          className="border-t border-secondary/40 bg-background lg:hidden"
        >
          <Container>
            <nav className="flex flex-col gap-1 py-4" aria-label="Mobile">
              {navLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    cn(
                      'rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary/5 text-primary'
                        : 'text-text-secondary hover:bg-secondary/30 hover:text-primary',
                    )
                  }
                  end={link.to === '/'}
                  onClick={() => setIsMenuOpen(false)}
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
          </Container>
        </div>
      )}
    </header>
  )
}

function IconButton({ children, label, className = '' }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        'inline-flex items-center justify-center rounded-lg p-2 text-text-primary transition-colors duration-200 hover:bg-secondary/40 hover:text-primary',
        className,
      )}
    >
      {children}
    </button>
  )
}

export default Navbar
