import { Loader2 } from 'lucide-react'
import { cn } from '../../utils/cn'

function LoadingSpinner({ size = 'md', className = '', label = 'Loading' }) {
  const sizes = {
    sm: 'h-4 w-4',
    md: 'h-8 w-8',
    lg: 'h-12 w-12',
  }

  return (
    <div
      className={cn('flex items-center justify-center py-8', className)}
      role="status"
      aria-live="polite"
    >
      <Loader2
        className={cn('animate-spin text-primary', sizes[size])}
        aria-hidden="true"
      />
      <span className="sr-only">{label}</span>
    </div>
  )
}

export default LoadingSpinner
