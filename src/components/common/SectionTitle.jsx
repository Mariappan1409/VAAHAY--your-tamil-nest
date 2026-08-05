import { cn } from '../../utils/cn'

function SectionTitle({
  eyebrow,
  title,
  description,
  align = 'center',
  className = '',
}) {
  return (
    <div
      className={cn(
        'mb-10 max-w-2xl sm:mb-12',
        align === 'center' && 'mx-auto text-center',
        align === 'left' && 'mr-auto text-left',
        className,
      )}
    >
      {eyebrow && (
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-accent">
          {eyebrow}
        </p>
      )}
      <h2 className="font-heading text-3xl text-text-primary sm:text-4xl">
        {title}
      </h2>
      {description && (
        <p className="mt-3 text-sm leading-relaxed text-text-secondary sm:text-base">
          {description}
        </p>
      )}
    </div>
  )
}

export default SectionTitle
