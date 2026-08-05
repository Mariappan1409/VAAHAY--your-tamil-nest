import { Link } from 'react-router-dom'
import { AtSign, Globe2, Mail, MessageCircle, Share2 } from 'lucide-react'
import { theme } from '../../styles/theme'
import Button from '../ui/Button'
import Input from '../ui/Input'
import Container from './Container'

const footerColumns = [
  {
    title: 'About',
    links: [
      { label: 'Our Story', to: '/about' },
      { label: 'Brand Values', to: '/about' },
      { label: 'Contact', to: '/contact' },
    ],
  },
  {
    title: 'Quick Links',
    links: [
      { label: 'Home', to: '/' },
      { label: 'Shop', to: '/shop' },
      { label: 'Categories', to: '/categories' },
    ],
  },
  {
    title: 'Categories',
    links: [
      { label: 'Home & Living', to: '/categories' },
      { label: 'Wellness', to: '/categories' },
      { label: 'Artisan Craft', to: '/categories' },
    ],
  },
  {
    title: 'Seller Links',
    links: [
      { label: 'Become a Seller', to: '/become-seller' },
      { label: 'Seller Guidelines', to: '/become-seller' },
      { label: 'Support', to: '/contact' },
    ],
  },
]

const socialLinks = [
  { label: 'Instagram', icon: AtSign },
  { label: 'Facebook', icon: Share2 },
  { label: 'X / Twitter', icon: MessageCircle },
  { label: 'YouTube', icon: Globe2 },
]

function Footer() {
  const year = new Date().getFullYear()

  return (
    <footer className="mt-auto border-t border-secondary/40 bg-white">
      <Container>
        <div className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-6 lg:gap-8 lg:py-16">
          {/* Brand + newsletter */}
          <div className="sm:col-span-2 lg:col-span-2">
            <Link to="/" className="inline-block">
              <span className="font-heading text-2xl text-primary">
                {theme.brand.name}
              </span>
              <span className="mt-1 block text-xs uppercase tracking-[0.16em] text-text-secondary">
                {theme.brand.tagline}
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-text-secondary">
              A modern marketplace for curated Tamil heritage, wellness, and
              artisan goods — designed for a global audience.
            </p>

            <form
              className="mt-6 space-y-3"
              onSubmit={(event) => event.preventDefault()}
            >
              <p className="text-sm font-medium text-text-primary">
                Newsletter
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  type="email"
                  name="newsletter"
                  placeholder="Enter your email"
                  aria-label="Email for newsletter"
                  containerClassName="flex-1"
                />
                <Button type="submit" variant="secondary" className="shrink-0">
                  <Mail className="h-4 w-4" />
                  Join
                </Button>
              </div>
            </form>
          </div>

          {/* Link columns */}
          {footerColumns.map((column) => (
            <div key={column.title}>
              <h3 className="font-heading text-lg text-text-primary">
                {column.title}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={`${column.title}-${link.label}`}>
                    <Link
                      to={link.to}
                      className="text-sm text-text-secondary transition-colors hover:text-primary"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex flex-col items-start justify-between gap-4 border-t border-secondary/40 py-6 sm:flex-row sm:items-center">
          <p className="text-sm text-text-secondary">
            &copy; {year} {theme.brand.name}. All rights reserved.
          </p>

          <div className="flex items-center gap-2">
            {socialLinks.map(({ label, icon: Icon }) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-secondary/40 hover:text-primary"
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>
      </Container>
    </footer>
  )
}

export default Footer
