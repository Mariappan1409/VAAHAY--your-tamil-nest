import { cn } from '../../utils/cn'

function Select({
  label,
  id,
  error,
  options,
  className = '',
  containerClassName = '',
  children,
  ...props
}) {
  const selectId = id || props.name

  return (
    <div className={cn('flex w-full flex-col gap-1.5', containerClassName)}>
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={cn(
          'w-full rounded-lg border bg-white px-4 py-2.5 text-sm text-text-primary',
          'transition-all duration-200',
          'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15',
          error ? 'border-error' : 'border-secondary/70',
          className,
        )}
        {...props}
      >
        {Array.isArray(options)
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  )
}

export default Select
