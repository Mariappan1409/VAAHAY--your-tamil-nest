import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Baby,
  BookOpen,
  CookingPot,
  Flame,
  Hammer,
  HeartPulse,
  Leaf,
  Recycle,
  Shirt,
  Sofa,
  Sprout,
  Star,
  Store,
  Timer,
  Utensils,
} from 'lucide-react'
import { Container } from '../../components/layout'
import { Banner, Button, Card, Input } from '../../components/ui'
import ProductCard from '../../components/products/ProductCard'
import { products } from '../../data/products'
import {
  heroBanners,
  popularCollections,
  quickCategories,
  vendors,
} from '../../data/marketplace'
import { shuffle } from '../../utils/shuffle'
import { cn } from '../../utils/cn'

const iconMap = {
  Utensils,
  HeartPulse,
  Leaf,
  Sofa,
  Hammer,
  BookOpen,
  Shirt,
  Sprout,
  CookingPot,
  Flame,
  Recycle,
  Baby,
}

function Home() {
  // Shuffle once per mount so trending changes on refresh
  const trending = useMemo(() => shuffle(products).slice(0, 8), [])
  const todaysPicks = useMemo(() => shuffle(products).slice(0, 8), [])
  const flashDeals = useMemo(
    () => products.filter((item) => item.flashDeal),
    [],
  )
  const newArrivals = useMemo(
    () => products.filter((item) => item.newArrival).slice(0, 8),
    [],
  )
  const bestSellers = useMemo(
    () => products.filter((item) => item.bestSeller).slice(0, 8),
    [],
  )
  const recentlyViewed = useMemo(() => shuffle(products).slice(0, 4), [])

  return (
    <div className="pb-8">
      {/* Hero Banner Slider */}
      <section className="pt-3 sm:pt-4">
        <Container>
          <Banner slides={heroBanners} />
        </Container>
      </section>

      {/* Quick Categories */}
      <section className="section-marketplace">
        <Container>
          <SectionHeader
            title="Shop by category"
            actionLabel="All categories"
            actionTo="/categories"
          />
          <div className="scroll-rail lg:grid lg:grid-cols-6 lg:gap-3 lg:overflow-visible">
            {quickCategories.map((category) => {
              const Icon = iconMap[category.icon] || Store
              return (
                <Link
                  key={category.id}
                  to={category.to}
                  className="w-[104px] rounded-xl bg-white p-3 text-center shadow-soft transition duration-200 hover:-translate-y-0.5 hover:shadow-card sm:w-[118px] lg:w-auto"
                >
                  <div className="placeholder-media mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-xl text-primary sm:h-16 sm:w-16">
                    <Icon className="h-6 w-6 sm:h-7 sm:w-7" />
                  </div>
                  <p className="text-xs font-medium text-text-primary sm:text-sm">
                    {category.name}
                  </p>
                </Link>
              )
            })}
          </div>
        </Container>
      </section>

      {/* Today's Picks */}
      <section className="section-marketplace bg-white/50">
        <Container>
          <SectionHeader
            title="Today's picks"
            actionLabel="View all"
            actionTo="/shop"
          />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {todaysPicks.slice(0, 4).map((product) => (
              <ProductCard key={`pick-${product.id}`} product={product} />
            ))}
          </div>
        </Container>
      </section>

      {/* Flash Deals */}
      <section className="section-marketplace">
        <Container>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="mb-1 inline-flex items-center gap-2 rounded-md bg-accent/15 px-2.5 py-1 text-xs font-medium text-accent">
                <Timer className="h-3.5 w-3.5" />
                Flash deals
              </div>
              <h2 className="font-heading text-2xl text-text-primary sm:text-3xl">
                Limited-time offers
              </h2>
            </div>
            <CountdownPlaceholder />
          </div>
          <div className="scroll-rail">
            {flashDeals.map((product) => (
              <ProductCard
                key={`flash-${product.id}`}
                product={product}
                compact
              />
            ))}
          </div>
        </Container>
      </section>

      {/* Trending */}
      <ProductGridSection
        title="Trending products"
        actionTo="/shop?sort=rating"
        products={trending.slice(0, 4)}
        tinted
      />

      {/* New Arrivals */}
      <ProductGridSection
        title="New arrivals"
        actionTo="/shop"
        products={newArrivals.slice(0, 4)}
      />

      {/* Best Sellers */}
      <ProductGridSection
        title="Best sellers"
        actionTo="/shop?sort=rating"
        products={bestSellers.slice(0, 4)}
        tinted
      />

      {/* Featured Vendors — marketplace signal */}
      <section className="section-marketplace">
        <Container>
          <SectionHeader
            title="Featured vendors"
            subtitle="Independent stores selling on VAAHAY"
            actionLabel="Become a seller"
            actionTo="/become-seller"
          />
          <div className="scroll-rail md:grid md:grid-cols-2 md:gap-4 md:overflow-visible lg:grid-cols-3">
            {vendors.map((vendor) => (
              <Card
                key={vendor.id}
                className="w-[260px] sm:w-[280px] md:w-auto"
              >
                <div className="flex items-start gap-3">
                  <div className="placeholder-media flex h-14 w-14 shrink-0 items-center justify-center rounded-xl font-heading text-lg text-primary">
                    {vendor.initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-heading text-xl text-text-primary">
                      {vendor.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      {vendor.location}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
                      <span className="inline-flex items-center gap-1 text-accent">
                        <Star className="h-3.5 w-3.5 fill-accent" />
                        {vendor.rating} store rating
                      </span>
                      <span>{vendor.products} products</span>
                    </div>
                  </div>
                </div>
                <Button
                  to={`/shop?q=${encodeURIComponent(vendor.name)}`}
                  variant="outline"
                  className="mt-4 min-h-11 w-full"
                  size="sm"
                >
                  <Store className="h-4 w-4" />
                  Visit store
                </Button>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* Popular Collections */}
      <section className="section-marketplace bg-white/50">
        <Container>
          <SectionHeader title="Popular collections" actionTo="/categories" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {popularCollections.map((collection, index) => (
              <Link key={collection.id} to={collection.to} className="group">
                <div
                  className={cn(
                    'relative overflow-hidden rounded-xl px-5 py-8 text-white shadow-soft transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-card sm:min-h-[140px]',
                    index % 3 === 0 && 'bg-primary',
                    index % 3 === 1 && 'bg-accent',
                    index % 3 === 2 && 'bg-[#3d6b5d]',
                  )}
                >
                  <div
                    className="pointer-events-none absolute inset-0 opacity-25"
                    style={{
                      backgroundImage:
                        'radial-gradient(circle at 85% 20%, rgba(255,255,255,0.35), transparent 40%)',
                    }}
                    aria-hidden="true"
                  />
                  <p className="relative text-xs uppercase tracking-[0.16em] text-secondary">
                    Collection
                  </p>
                  <h3 className="relative mt-2 font-heading text-2xl">
                    {collection.name}
                  </h3>
                  <p className="relative mt-1 text-sm text-white/85">
                    {collection.subtitle}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* Recently Viewed Placeholder */}
      <section className="section-marketplace">
        <Container>
          <SectionHeader
            title="Recently viewed"
            subtitle="Placeholder — based on your browsing soon"
          />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {recentlyViewed.map((product) => (
              <ProductCard key={`recent-${product.id}`} product={product} />
            ))}
          </div>
        </Container>
      </section>

      {/* Simple Newsletter */}
      <section className="section-marketplace pb-2">
        <Container>
          <Card className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-heading text-2xl text-text-primary">
                Stay in the loop
              </h2>
              <p className="mt-1 text-sm text-text-secondary">
                New drops from independent sellers, weekly.
              </p>
            </div>
            <form
              className="flex w-full flex-col gap-2 sm:max-w-md sm:flex-row"
              onSubmit={(event) => event.preventDefault()}
            >
              <Input
                type="email"
                name="home-newsletter"
                placeholder="Email address"
                aria-label="Email for newsletter"
                containerClassName="flex-1"
              />
              <Button type="submit" variant="secondary" className="min-h-11">
                Subscribe
              </Button>
            </form>
          </Card>
        </Container>
      </section>
    </div>
  )
}

function SectionHeader({ title, subtitle, actionLabel = 'See all', actionTo }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3 sm:mb-5">
      <div>
        <h2 className="font-heading text-2xl text-text-primary sm:text-3xl">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>
        ) : null}
      </div>
      {actionTo ? (
        <Link
          to={actionTo}
          className="shrink-0 text-sm font-medium text-primary transition hover:underline"
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  )
}

function ProductGridSection({ title, products: list, actionTo, tinted = false }) {
  return (
    <section className={cn('section-marketplace', tinted && 'bg-white/50')}>
      <Container>
        <SectionHeader title={title} actionTo={actionTo} />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {list.map((product) => (
            <ProductCard key={`${title}-${product.id}`} product={product} />
          ))}
        </div>
      </Container>
    </section>
  )
}

function CountdownPlaceholder() {
  const [time] = useState({ h: '08', m: '42', s: '15' })

  return (
    <div className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-white">
      <Timer className="h-4 w-4 text-secondary" />
      <span className="text-xs uppercase tracking-wide text-secondary">Ends in</span>
      <span className="font-medium tabular-nums">
        {time.h}:{time.m}:{time.s}
      </span>
    </div>
  )
}

export default Home
