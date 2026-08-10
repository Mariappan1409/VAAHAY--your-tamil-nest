import { cn } from '../../utils/cn'

function Skeleton({ className = '' }) {
  return (
    <div
      className={cn('animate-pulse rounded-lg bg-secondary/40', className)}
      aria-hidden="true"
    />
  )
}

export function SkeletonCards({ count = 4 }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-28" />
      ))}
    </div>
  )
}

export function SkeletonTable({ rows = 5 }) {
  return (
    <div className="space-y-2 rounded-xl border border-secondary/40 bg-white p-4">
      <Skeleton className="h-8 w-1/3" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  )
}

export default Skeleton
