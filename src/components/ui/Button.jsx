import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { cn } from '../../utils/cn'

const variants = {
  primary:
    'bg-accent text-white hover:bg-accent/90 focus-visible:ring-accent/40',
  secondary:
    'bg-primary text-white hover:bg-primary/90 focus-visible:ring-primary/40',
  ghost:
    'bg-transparent text-primary hover:bg-primary/5 focus-visible:ring-primary/30',
  outline:
    'bg-transparent border border-primary/25 text-primary hover:border-primary hover:bg-primary/5 focus-visible:ring-primary/30',
}

const sizes = {
  sm: 'px-4 py-2 text-sm',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-7 py-3 text-base',
}

function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  disabled = false,
  type = 'button',
  to,
  ...props
}) {
  const isDisabled = disabled || loading

  const classes = cn(
    'inline-flex items-center justify-center gap-2 rounded-lg font-body font-medium',
    'transition-all duration-200 ease-out',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:pointer-events-none disabled:opacity-50',
    variants[variant],
    sizes[size],
    className,
  )

  const content = (
    <>
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </>
  )

  // Support navigation without nesting interactive elements
  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {content}
      </Link>
    )
  }

  return (
    <button type={type} disabled={isDisabled} className={classes} {...props}>
      {content}
    </button>
  )
}

export default Button
