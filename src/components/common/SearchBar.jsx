import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { cn } from '../../utils/cn'

/**
 * Marketplace search. Suggestions come from the query the shopper types.
 */
function SearchBar({
  className = '',
  inputClassName = '',
  placeholder = 'Search products, brands, and sellers',
  autoFocus = false,
  onNavigate,
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  const trimmed = query.trim()

  useEffect(() => {
    function handleClick(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function submitSearch(value = query) {
    const next = value.trim()
    navigate(next ? `/shop?q=${encodeURIComponent(next)}` : '/shop')
    setOpen(false)
    onNavigate?.()
  }

  return (
    <div ref={rootRef} className={cn('relative w-full', className)}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submitSearch()
        }}
        className="relative"
      >
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary sm:left-4 sm:h-5 sm:w-5" />
        <input
          value={query}
          autoFocus={autoFocus}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
          }}
          placeholder={placeholder}
          aria-label="Search marketplace"
          className={cn(
            'h-11 w-full rounded-lg border border-secondary/70 bg-white pl-10 pr-11 text-sm text-text-primary shadow-soft outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 sm:h-12 sm:pl-12 sm:pr-12 sm:text-base',
            inputClassName,
          )}
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery('')}
            className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-text-secondary hover:bg-secondary/40"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </form>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+0.4rem)] z-50 overflow-hidden rounded-lg border border-secondary/50 bg-white shadow-card">
          <div className="p-2">
            {trimmed ? (
              <button
                type="button"
                onClick={() => submitSearch(trimmed)}
                className="flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm text-text-primary transition hover:bg-background"
              >
                <Search className="h-4 w-4 shrink-0 text-text-secondary" />
                <span>Search for “{trimmed}”</span>
              </button>
            ) : (
              <p className="px-3 py-3 text-sm text-text-secondary">
                Type a product, brand, or seller name.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default SearchBar
