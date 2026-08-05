import { cn } from '../../utils/cn'

function Card({ children, className = '', hover = true, padding = true, ...props }) {
  return (
    <div
      className={cn(
        'rounded-lg bg-white shadow-soft',
        hover && 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card',
        padding && 'p-5 sm:p-6',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export default Card
