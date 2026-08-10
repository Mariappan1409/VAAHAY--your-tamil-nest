import { cn } from '../../utils/cn'

const variants = {
  error: 'border-error/30 bg-error/5 text-error',
  success: 'border-success/30 bg-success/5 text-success',
  info: 'border-primary/20 bg-primary/5 text-primary',
}

function Alert({ children, variant = 'info', className = '' }) {
  if (!children) return null

  return (
    <div
      className={cn(
        'rounded-lg border px-4 py-3 text-sm',
        variants[variant],
        className,
      )}
      role="alert"
    >
      {children}
    </div>
  )
}

export default Alert
