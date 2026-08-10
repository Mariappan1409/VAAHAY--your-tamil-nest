import { TrendingDown, TrendingUp } from 'lucide-react'
import { cn } from '../../utils/cn'
import Card from '../ui/Card'

function StatCard({ label, value, change, hint, className = '' }) {
  const isUp = typeof change === 'number' ? change >= 0 : null

  return (
    <Card className={cn('p-4 sm:p-5', className)} hover={false}>
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-text-secondary">
        {label}
      </p>
      <p className="mt-2 font-heading text-2xl text-text-primary sm:text-3xl">
        {value}
      </p>
      {(change != null || hint) && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          {change != null && (
            <span
              className={cn(
                'inline-flex items-center gap-1 font-medium',
                isUp ? 'text-success' : 'text-error',
              )}
            >
              {isUp ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
              {isUp ? '+' : ''}
              {change}%
            </span>
          )}
          {hint && <span className="text-text-secondary">{hint}</span>}
        </div>
      )}
    </Card>
  )
}

export default StatCard
