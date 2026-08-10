import { cn } from '../../utils/cn'

function Textarea({
  label,
  id,
  error,
  className = '',
  containerClassName = '',
  rows = 4,
  ...props
}) {
  const fieldId = id || props.name

  return (
    <div className={cn('flex w-full flex-col gap-1.5', containerClassName)}>
      {label && (
        <label htmlFor={fieldId} className="text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <textarea
        id={fieldId}
        rows={rows}
        className={cn(
          'w-full rounded-lg border bg-white px-4 py-2.5 text-sm text-text-primary',
          'placeholder:text-text-secondary/60',
          'transition-all duration-200',
          'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15',
          error ? 'border-error' : 'border-secondary/70',
          className,
        )}
        {...props}
      />
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  )
}

export default Textarea
