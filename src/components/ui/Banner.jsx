import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../utils/cn'
import Button from './Button'

/** Visual tone for the lifestyle / product panel (CSS placeholders — no image assets). */
const visualTones = {
  heritage: {
    panel: 'from-[#2F5D50] via-[#3d6f60] to-[#D9C7A3]',
    accent: 'bg-accent/30',
  },
  wellness: {
    panel: 'from-[#3a6b5c] via-[#2F5D50] to-[#8f9e6a]',
    accent: 'bg-secondary/40',
  },
  eco: {
    panel: 'from-[#2F5D50] via-[#4a7a68] to-[#B68C3A]/70',
    accent: 'bg-white/15',
  },
  market: {
    panel: 'from-[#244a40] via-[#2F5D50] to-[#D9C7A3]',
    accent: 'bg-accent/25',
  },
}

/**
 * Premium marketplace hero carousel.
 * Desktop: content + visual split. Mobile: stacked image then content + full-width CTAs.
 */
function Banner({
  slides = [],
  autoPlay = true,
  interval = 5500,
  className = '',
}) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [animKey, setAnimKey] = useState(0)
  const touchStartX = useRef(null)
  const total = slides.length

  const goTo = useCallback(
    (next) => {
      if (!total) return
      setIndex(((next % total) + total) % total)
      setAnimKey((key) => key + 1)
      setPaused(true)
    },
    [total],
  )

  useEffect(() => {
    const first = slides[0]?.image
    if (!first) return undefined
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'image'
    link.href = first
    document.head.appendChild(link)
    return () => link.remove()
  }, [slides])

  useEffect(() => {
    if (total <= 1) return undefined
    const next = slides[(index + 1) % total]?.image
    if (!next) return undefined
    const img = new Image()
    img.decoding = 'async'
    img.src = next
    return undefined
  }, [index, slides, total])

  useEffect(() => {
    if (!autoPlay || paused || total <= 1) return undefined
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % total)
      setAnimKey((key) => key + 1)
    }, interval)
    return () => clearInterval(timer)
  }, [autoPlay, paused, interval, total])

  // Resume autoplay after user interaction pause
  useEffect(() => {
    if (!paused) return undefined
    const resume = setTimeout(() => setPaused(false), 8000)
    return () => clearTimeout(resume)
  }, [paused, index])

  if (!total) return null

  const slide = slides[index]
  const tone = visualTones[slide.tone] || visualTones.heritage

  function onTouchStart(event) {
    touchStartX.current = event.changedTouches[0].clientX
  }

  function onTouchEnd(event) {
    if (touchStartX.current == null) return
    const delta = event.changedTouches[0].clientX - touchStartX.current
    touchStartX.current = null
    if (Math.abs(delta) < 40) return
    if (delta > 0) goTo(index - 1)
    else goTo(index + 1)
  }

  return (
    <section
      className={cn(
        'relative w-full overflow-hidden rounded-xl bg-white shadow-card',
        className,
      )}
      aria-roledescription="carousel"
      aria-label="Featured marketplace collections"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setPaused(false)
        }
      }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div
        key={animKey}
        className="grid animate-[heroFade_420ms_ease] md:grid-cols-[minmax(0,0.42fr)_minmax(0,0.58fr)] md:min-h-[440px] lg:min-h-[500px]"
      >
        {/* ---------- Visual panel (top on mobile, right on desktop) ---------- */}
        <div
          className="relative order-1 h-[200px] overflow-hidden sm:h-[240px] md:order-2 md:h-auto md:min-h-full"
          role="img"
          aria-label={slide.alt || slide.title}
        >
          {slide.image ? (
            <img
              src={slide.image}
              alt=""
              width={1280}
              height={720}
              decoding="async"
              fetchPriority={index === 0 ? 'high' : 'auto'}
              loading="eager"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className={cn('absolute inset-0 bg-gradient-to-br', tone.panel)} />
          )}

          {/* Soft lifestyle composition (placeholder product imagery) */}
          <div className="absolute inset-0" aria-hidden="true">
            <div
              className={cn(
                'absolute -right-6 top-8 h-40 w-40 rounded-full blur-2xl sm:h-52 sm:w-52 md:top-16 md:h-64 md:w-64',
                tone.accent,
              )}
            />
            <div className="absolute bottom-0 left-0 right-0 h-1/2 bg-gradient-to-t from-black/45 via-black/15 to-transparent md:hidden" />
            <div className="absolute inset-y-0 left-0 hidden w-28 bg-gradient-to-r from-white via-white/70 to-transparent md:block" />

            {/* Product card placeholders */}
            <div className="absolute right-[12%] top-[18%] hidden h-[52%] w-[38%] rotate-3 rounded-xl border border-white/25 bg-white/15 shadow-card backdrop-blur-[2px] md:block" />
            <div className="absolute bottom-[14%] left-[18%] hidden h-[40%] w-[34%] -rotate-2 rounded-xl border border-white/20 bg-secondary/25 shadow-soft md:block" />
            <div className="absolute inset-0 flex items-center justify-center md:hidden">
              <div className="h-[70%] w-[58%] rounded-xl border border-white/25 bg-white/10 shadow-soft backdrop-blur-[1px]" />
            </div>
          </div>
        </div>

        {/* ---------- Content panel ---------- */}
        <div className="relative order-2 flex flex-col justify-center bg-[#F8F5EF] px-5 py-6 sm:px-7 sm:py-8 md:order-1 md:bg-white md:px-8 md:py-10 lg:px-12 lg:py-12">
          <div className="relative z-10 max-w-md">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent sm:text-xs">
              {slide.label || 'Marketplace collection'}
            </p>

            <h2 className="mt-3 font-hero text-[1.85rem] uppercase leading-[1.05] tracking-wide text-text-primary sm:text-4xl lg:text-[2.75rem]">
              {slide.title}
            </h2>

            <p className="mt-3 max-w-sm font-body text-sm leading-relaxed text-text-secondary sm:mt-4 sm:text-[0.95rem] lg:text-base">
              {slide.subtitle}
            </p>

            <div className="mt-5 flex flex-col gap-3 sm:mt-7 sm:flex-row sm:flex-wrap sm:items-center">
              {/* Primary CTA — Temple Gold on clean panel for guaranteed contrast */}
              <Button
                to={slide.to}
                className={cn(
                  'min-h-11 w-full px-6 text-sm font-bold sm:min-h-12 sm:w-auto sm:px-7 sm:text-base',
                  '!bg-[#B68C3A] !text-white shadow-soft',
                  'hover:!bg-[#a07a32] hover:shadow-card hover:-translate-y-0.5',
                  'active:translate-y-0 active:scale-[0.98]',
                  'focus-visible:ring-2 focus-visible:ring-[#B68C3A] focus-visible:ring-offset-2',
                  'disabled:pointer-events-none disabled:!bg-[#B68C3A]/50 disabled:!text-white/80',
                )}
              >
                {slide.cta || 'Shop Now'}
              </Button>

              {slide.ctaSecondary && (
                <Button
                  to={slide.toSecondary || slide.to}
                  variant="outline"
                  className={cn(
                    'min-h-11 w-full px-6 text-sm font-semibold sm:min-h-12 sm:w-auto sm:px-7 sm:text-base',
                    'border-primary/35 bg-white text-primary',
                    'hover:border-primary hover:bg-primary/5',
                    'active:scale-[0.98]',
                    'focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2',
                  )}
                >
                  {slide.ctaSecondary}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Carousel controls — arrows sit on the visual panel; dots never cover CTAs */}
      {total > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous banner"
            onClick={() => goTo(index - 1)}
            className="absolute left-2 top-[92px] z-20 flex h-10 w-10 items-center justify-center rounded-lg border border-white/50 bg-white/90 text-primary shadow-soft transition hover:bg-white hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:left-3 sm:top-[110px] md:top-1/2 md:-translate-y-1/2 md:h-11 md:w-11"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next banner"
            onClick={() => goTo(index + 1)}
            className="absolute right-2 top-[92px] z-20 flex h-10 w-10 items-center justify-center rounded-lg border border-white/50 bg-white/90 text-primary shadow-soft transition hover:bg-white hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:right-3 sm:top-[110px] md:top-1/2 md:-translate-y-1/2 md:h-11 md:w-11"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <div
            className="absolute left-1/2 top-[178px] z-20 flex -translate-x-1/2 gap-2 sm:top-[214px] md:top-auto md:bottom-5"
            role="tablist"
            aria-label="Banner slides"
          >
            {slides.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Go to slide ${i + 1}: ${item.label || item.title}`}
                onClick={() => goTo(i)}
                className={cn(
                  'h-2.5 rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 md:focus-visible:ring-primary/40',
                  i === index
                    ? 'w-7 bg-white shadow-soft md:bg-accent'
                    : 'w-2.5 bg-white/55 hover:bg-white/80 md:bg-primary/25 md:hover:bg-primary/45',
                )}
              />
            ))}
          </div>
        </>
      )}

      {/* Local keyframes for soft slide fade */}
      <style>{`
        @keyframes heroFade {
          from { opacity: 0.72; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </section>
  )
}

export default Banner
