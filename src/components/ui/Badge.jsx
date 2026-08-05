import { cn } from '../../utils/cn'

const variants = {
  primary: 'bg-primary/10 text-primary',
  secondary: 'bg-secondary/60 text-text-primary',
  accent: 'bg-accent/15 text-accent',
  success: 'bg-success/15 text-success',
  error: 'bg-error/10 text-error',
}

function Badge({ children, variant = 'primary', className = '' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium',
        variants[variant],
        className,
      )}
    >
      {children}
    </span>
  )
}

export default Badge
