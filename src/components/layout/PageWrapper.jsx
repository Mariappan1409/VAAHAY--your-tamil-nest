import { cn } from '../../utils/cn'
import Container from './Container'

function PageWrapper({
  children,
  title,
  description,
  className = '',
  contentClassName = '',
  narrow = false,
}) {
  return (
    <div className={cn('section-spacing', className)}>
      <Container className={cn(narrow && 'max-w-3xl', contentClassName)}>
        {(title || description) && (
          <header className="mb-10 max-w-2xl">
            {title && (
              <h1 className="font-heading text-3xl text-text-primary sm:text-4xl md:text-5xl">
                {title}
              </h1>
            )}
            {description && (
              <p className="mt-3 text-base text-text-secondary sm:text-lg">
                {description}
              </p>
            )}
          </header>
        )}
        {children}
      </Container>
    </div>
  )
}

export default PageWrapper
