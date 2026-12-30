import { useEffect, useMemo, useState } from 'react'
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
  Store,
  Timer,
  Utensils,
} from 'lucide-react'
import Container from '../../components/layout/Container'
import Banner from '../../components/ui/Banner'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import ProductCard from '../../components/products/ProductCard'
import Skeleton from '../../components/common/Skeleton'
import {
  getBanners,
  getCategories,
  getCategoryName,
  getProducts,
  isAbortError,
} from '../../services/productService'
import { shuffle } from '../../utils/shuffle'
import { cn } from '../../utils/cn'
import Seo from '../../components/seo/Seo'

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

const tones = ['heritage', 'wellness', 'eco', 'market']

function mapBanner(b, index) {
  return {
    id: b.id,
    title: b.title,
    subtitle: b.description || b.subtitle || '',
    cta: b.cta_text || 'Shop Now',
    to: b.cta_link || '/shop',
    image: b.image_url,
    tone: tones[index % tones.length],
    label: 'VAAHAY Collection',
    alt: b.title,
  }
}

function Home() {
  const [products, setProducts] = useState([])
  const [banners, setBanners] = useState([])
  const [categories, setCategories] = useState([])
  const [bannerStatus, setBannerStatus] = useState('loading')
  const [categoryStatus, setCategoryStatus] = useState('loading')
  const [productStatus, setProductStatus] = useState('loading')
  const [productError, setProductError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    getBanners({ signal })
      .then((bannerRes) => {
        if (signal.aborted) return
        setBanners((bannerRes || []).map(mapBanner))
        setBannerStatus('ready')
      })
      .catch((err) => {
        if (signal.aborted || isAbortError(err)) return
        setBanners([])
        setBannerStatus('error')
      })

    getCategories({ signal })
      .then((categoryRes) => {
        if (signal.aborted) return
        setCategories(categoryRes || [])
        setCategoryStatus('ready')
      })
      .catch((err) => {
        if (signal.aborted || isAbortError(err)) return
        setCategories([])
        setCategoryStatus('error')
      })

    getProducts({ limit: 12, sort: 'newest', fields: 'card', count: false, signal })
      .then((productRes) => {
        if (signal.aborted) return
        setProducts(productRes.items || [])
        setProductError('')
        setProductStatus('ready')
      })
      .catch((err) => {
        if (signal.aborted || isAbortError(err)) return
        setProducts([])
        setProductError(err.message || 'Failed to load products')
        setProductStatus('error')
      })

    return () => controller.abort()
  }, [])

  const featured = useMemo(
    () => products.filter((p) => p.is_featured).slice(0, 8),
    [products],
  )
  const trending = useMemo(() => shuffle([...products]).slice(0, 8), [products])
  const todaysPicks = useMemo(() => shuffle([...products]).slice(0, 8), [products])
  const newArrivals = useMemo(() => products.slice(0, 8), [products])
  const bestSellers = useMemo(
    () => [...products].sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0)).slice(0, 8),
    [products],
  )
  const wellness = useMemo(
    () =>
      products
        .filter((p) =>
          String(p.category?.name || p.categoryName || getCategoryName(p.category_id, categories) || '')
            .toLowerCase()
            .includes('wellness'),
        )
        .slice(0, 8),
    [products, categories],
  )
  const heritage = useMemo(
    () =>
      products
        .filter((p) =>
          /heritage|traditional|tamil/i.test(
            `${p.name} ${p.category?.name || getCategoryName(p.category_id, categories) || ''} ${p.short_description || ''}`,
          ),
        )
        .slice(0, 8),
    [products, categories],
  )

  const categoryCards = categories.slice(0, 10).map((c, i) => ({
    id: c.id || c.slug || i,
    name: c.name,
    to: c.slug ? `/shop?category=${c.id || c.slug}` : c.to || '/shop',
    icon: Object.keys(iconMap)[i % Object.keys(iconMap).length],
  }))

  return (
    <div className="pb-8">
      <Seo
        title="Your Tamil nest"
        description="Shop Tamil heritage, eco-friendly, traditional, and wellness products from VAAHAY vendors and the VAAHAY platform."
        path="/"
      />
      <section className="pt-3 sm:pt-4">
        <Container>
          {bannerStatus === 'loading' ? (
            <Skeleton className="h-[200px] w-full rounded-xl sm:h-[240px] md:h-[440px] lg:h-[500px]" />
          ) : banners.length > 0 ? (
            <Banner slides={banners} />
          ) : (
            <Banner
              slides={[
                {
                  id: 'fallback',
                  title: 'Your Tamil Nest',
                  subtitle: 'Heritage products from independent Indian vendors.',
                  cta: 'Shop Now',
                  to: '/shop',
                  tone: 'heritage',
                  label: 'VAAHAY',
                },
              ]}
            />
          )}
        </Container>
      </section>

      {productError && (
        <Container>
          <p className="mt-4 rounded-lg bg-error/10 px-4 py-3 text-sm text-error">{productError}</p>
        </Container>
      )}

      <section className="section-marketplace">
        <Container>
          <SectionHeader title="Shop by category" actionLabel="All categories" actionTo="/categories" />
          {categoryStatus === 'loading' ? (
            <div className="scroll-rail lg:grid lg:grid-cols-6 lg:gap-3 lg:overflow-visible">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-[104px] w-[104px] shrink-0 sm:w-[118px] lg:w-auto" />
              ))}
            </div>
          ) : categoryCards.length === 0 ? (
            <p className="rounded-xl bg-white px-4 py-8 text-center text-sm text-text-secondary shadow-soft">
              No categories yet.
            </p>
          ) : (
          <div className="scroll-rail lg:grid lg:grid-cols-6 lg:gap-3 lg:overflow-visible">
            {categoryCards.map((category) => {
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
                  <p className="text-xs font-medium text-text-primary sm:text-sm">{category.name}</p>
                </Link>
              )
            })}
          </div>
          )}
        </Container>
      </section>

      {productStatus === 'loading' ? (
        <section className="section-marketplace bg-white/50">
          <Container>
            <SectionHeader title="Featured products" actionLabel="View all" actionTo="/shop" />
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-[340px]" />
              ))}
            </div>
          </Container>
        </section>
      ) : (
        <>
      <ProductGridSection
        title="Featured products"
        actionTo="/shop"
        products={(featured.length ? featured : todaysPicks).slice(0, 4)}
        categories={categories}
        tinted
      />

      <ProductGridSection
        title="Today's picks"
        actionTo="/shop"
        products={todaysPicks.slice(0, 4)}
        categories={categories}
      />

      <section className="section-marketplace">
        <Container>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="mb-1 inline-flex items-center gap-2 rounded-md bg-accent/15 px-2.5 py-1 text-xs font-medium text-accent">
                <Timer className="h-3.5 w-3.5" />
                Discover more
              </div>
              <h2 className="font-heading text-2xl text-text-primary sm:text-3xl">
                Fresh from our vendors
              </h2>
            </div>
          </div>
          <div className="scroll-rail">
            {trending.map((product) => (
              <ProductCard key={`trend-${product.id}`} product={product} compact categories={categories} />
            ))}
          </div>
        </Container>
      </section>

      <ProductGridSection
        title="New arrivals"
        actionTo="/shop"
        products={newArrivals.slice(0, 4)}
        categories={categories}
        tinted
      />

      <ProductGridSection
        title="Best sellers"
        actionTo="/shop"
        products={bestSellers.slice(0, 4)}
        categories={categories}
      />

      {(heritage.length > 0 || wellness.length > 0) && (
        <>
          {heritage.length > 0 && (
            <ProductGridSection
              title="Tamil heritage"
              actionTo="/shop"
              products={heritage.slice(0, 4)}
              categories={categories}
              tinted
            />
          )}
          {wellness.length > 0 && (
            <ProductGridSection
              title="Wellness"
              actionTo="/shop"
              products={wellness.slice(0, 4)}
              categories={categories}
            />
          )}
        </>
      )}
        </>
      )}

      {productStatus !== 'loading' && !products.length && (
        <Container>
          <Card className="mt-6 p-8 text-center" hover={false}>
            <Store className="mx-auto h-10 w-10 text-primary" />
            <h3 className="mt-3 font-heading text-2xl">No products available yet.</h3>
            <p className="mt-2 text-sm text-text-secondary">
              Approved products from vendors and Super Admin will appear here.
            </p>
            <Button to="/shop" className="mt-4">
              Open shop
            </Button>
          </Card>
        </Container>
      )}
    </div>
  )
}

function SectionHeader({ title, subtitle, actionLabel, actionTo }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="font-heading text-2xl text-text-primary sm:text-3xl">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>}
      </div>
      {actionLabel && actionTo && (
        <Button to={actionTo} variant="outline" size="sm">
          {actionLabel}
        </Button>
      )}
    </div>
  )
}

function ProductGridSection({ title, actionTo, products, categories, tinted }) {
  if (!products?.length) return null
  return (
    <section className={cn('section-marketplace', tinted && 'bg-white/50')}>
      <Container>
        <SectionHeader title={title} actionLabel="View all" actionTo={actionTo} />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={`${title}-${product.id}`} product={product} categories={categories} />
          ))}
        </div>
      </Container>
    </section>
  )
}

export default Home
