import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock3, Search, TrendingUp, X } from 'lucide-react'
import { cn } from '../../utils/cn'
import {
  popularSearches,
  searchSuggestions,
} from '../../data/marketplace'

/**
 * Marketplace search with suggestion dropdown (dummy data).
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

  const filtered = query.trim()
    ? searchSuggestions.filter((item) =>
        item.toLowerCase().includes(query.trim().toLowerCase()),
      )
    : searchSuggestions.slice(0, 5)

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
          <div className="max-h-80 overflow-y-auto p-2">
            {filtered.length > 0 && (
              <div className="mb-2">
                <p className="px-2 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-text-secondary">
                  Suggestions
                </p>
                {filtered.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => submitSearch(item)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm text-text-primary transition hover:bg-background"
                  >
                    <Search className="h-4 w-4 shrink-0 text-text-secondary" />
                    <span>{item}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="border-t border-secondary/40 pt-2">
              <p className="flex items-center gap-1.5 px-2 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-text-secondary">
                <TrendingUp className="h-3.5 w-3.5" />
                Popular searches
              </p>
              <div className="flex flex-wrap gap-2 px-2 pb-2 pt-1">
                {popularSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => submitSearch(term)}
                    className="min-h-9 rounded-md bg-background px-3 text-xs text-text-secondary transition hover:bg-secondary/50 hover:text-primary"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-secondary/40 pt-2">
              <p className="flex items-center gap-1.5 px-2 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-text-secondary">
                <Clock3 className="h-3.5 w-3.5" />
                Recent searches
              </p>
              <p className="px-3 pb-3 text-xs text-text-secondary">
                Your recent searches will appear here.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default SearchBar
