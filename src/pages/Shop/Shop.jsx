import { useEffect, useState, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { Alert, EmptyState, LoadingSpinner } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import ProductCard from '../../components/products/ProductCard'
import { getCategories, getProducts, isAbortError } from '../../services/productService'
import { PackageSearch, Sparkles, Clock } from 'lucide-react'

function normalizeProduct(p) {
  const compare = Number(p.compare_price || p.compare_at_price || p.originalPrice) || 0
  const price = Number(p.price ?? p.price_inr ?? 0)
  return {
    ...p,
    seller: p.seller || p.vendor?.store_name || p.vendor_id?.slice?.(0, 8) || 'Vendor',
    price,
    compare_price: compare > 0 ? compare : undefined,
    originalPrice: compare > 0 ? compare : undefined,
    discount:
      p.discount ||
      (compare > price && compare > 0 ? Math.round(((compare - price) / compare) * 100) : undefined),
    inStock: (p.stock ?? -1) > 0,
    rating: p.average_rating ?? p.rating ?? 0,
    reviews: p.review_count ?? p.reviews ?? 0,
    delivery: p.delivery_days ? `${p.delivery_days} days` : undefined,
  }
}

function Shop() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [total, setTotal] = useState(0)

  const limit = 20
  const search = searchParams.get('q') || ''
  const category = searchParams.get('category') || ''
  const sort = searchParams.get('sort') || 'featured'
  const inStockOnly = searchParams.get('inStock') === '1'
  const maxPrice = Number(searchParams.get('maxPrice') || 20000)
  const page = Math.max(parseInt(searchParams.get('page') || '1', 10) || 1, 1)

  const normalizedProducts = useMemo(() => products.map(normalizeProduct), [products])

  const hasActiveFilters = search || category || sort !== 'featured' || inStockOnly || maxPrice < 20000 || page > 1

  const featuredProducts = useMemo(() => {
    if (hasActiveFilters) return []
    return [...normalizedProducts]
      .filter((p) => p.is_featured || p.tag === 'featured' || (p.rating >= 4.5 && p.reviews >= 10))
      .slice(0, 6)
  }, [normalizedProducts, hasActiveFilters])

  const newestProducts = useMemo(() => {
    if (hasActiveFilters) return []
    return [...normalizedProducts]
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .slice(0, 6)
  }, [normalizedProducts, hasActiveFilters])

  const totalPages = Math.max(1, Math.ceil(total / limit))

  useEffect(() => {
    const controller = new AbortController()
    getCategories({ signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setCategories(data || [])
      })
      .catch((err) => {
        if (!isAbortError(err)) setCategories([])
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    Promise.resolve().then(() => {
      if (active) {
        setLoading(true)
        setError('')
      }
    })
    getProducts({
      search,
      category,
      maxPrice: maxPrice < 20000 ? maxPrice : undefined,
      inStockOnly,
      sort,
      page,
      limit,
      fields: 'card',
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted) return
        setProducts(result.items)
        setTotal(result.total)
      })
      .catch((err) => {
        if (isAbortError(err) || controller.signal.aborted) return
        setProducts([])
        setTotal(0)
        setError(err.message || 'Failed to load products')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [search, category, maxPrice, inStockOnly, sort, page])

  function updateParam(key, value) {
    const next = new URLSearchParams(searchParams)
    if (!value || value === 'featured' || value === '0' || (key === 'maxPrice' && Number(value) === 20000)) {
      next.delete(key)
    } else {
      next.set(key, String(value))
    }
    if (key !== 'page') next.delete('page')
    setSearchParams(next)
  }

  return (
    <PageWrapper
      title="Shop"
      description="Browse curated products from Tamil Nadu vendors."
    >
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <Card className="h-fit space-y-5" hover={false}>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">
              Search
            </label>
            <Input
              name="q"
              value={search}
              placeholder="Search products..."
              onChange={(event) => updateParam('q', event.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">
              Category
            </label>
            <select
              className="w-full rounded-lg border border-secondary/70 bg-white px-4 py-2.5 text-sm"
              value={category}
              onChange={(event) => updateParam('category', event.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">
              Max price: ₹{maxPrice.toLocaleString('en-IN')}
            </label>
            <input
              type="range"
              min="100"
              max="20000"
              step="100"
              value={maxPrice}
              onChange={(event) => updateParam('maxPrice', event.target.value)}
              className="w-full accent-primary"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">
              Sort by
            </label>
            <select
              className="w-full rounded-lg border border-secondary/70 bg-white px-4 py-2.5 text-sm"
              value={sort}
              onChange={(event) => updateParam('sort', event.target.value)}
            >
              <option value="featured">Featured</option>
              <option value="price-asc">Price: Low to high</option>
              <option value="price-desc">Price: High to low</option>
              <option value="rating">Top rated</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-sm text-text-secondary">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(event) =>
                updateParam('inStock', event.target.checked ? '1' : '')
              }
              className="accent-primary"
            />
            In stock only
          </label>
        </Card>

        <div className="space-y-10">
          <Alert variant="error">{error}</Alert>

          {/* Featured */}
          {featuredProducts.length > 0 && (
            <section>
              <div className="mb-4 flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-accent" />
                <h2 className="font-heading text-2xl text-text-primary">Featured picks</h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {featuredProducts.map((product) => (
                  <ProductCard key={`featured-${product.id}`} product={product} categories={categories} />
                ))}
              </div>
            </section>
          )}

          {/* Newest */}
          {newestProducts.length > 0 && (
            <section>
              <div className="mb-4 flex items-center gap-2">
                <Clock className="h-5 w-5 text-primary" />
                <h2 className="font-heading text-2xl text-text-primary">New arrivals</h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {newestProducts.map((product) => (
                  <ProductCard key={`newest-${product.id}`} product={product} categories={categories} />
                ))}
              </div>
            </section>
          )}

          {/* All / filtered */}
          {(hasActiveFilters || normalizedProducts.length > 6 || (!featuredProducts.length && !newestProducts.length)) && (
            <section>
              {!loading && (
                <p className="mb-4 text-sm text-text-secondary">
                  {total} product{total !== 1 ? 's' : ''} found
                </p>
              )}
              {loading ? (
                <LoadingSpinner label="Loading products" />
              ) : products.length === 0 ? (
                <EmptyState
                  icon={PackageSearch}
                  title="No products found"
                  description="Try adjusting your search or filters."
                />
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {normalizedProducts.map((product) => (
                      <ProductCard key={product.id} product={product} categories={categories} />
                    ))}
                  </div>
                  {totalPages > 1 && (
                    <div className="mt-6 flex items-center justify-between text-sm text-text-secondary">
                      <span>
                        Page {page} of {totalPages}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={page <= 1}
                          onClick={() => updateParam('page', page - 1 > 1 ? page - 1 : '')}
                        >
                          Previous
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={page >= totalPages}
                          onClick={() => updateParam('page', page + 1)}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      </div>
    </PageWrapper>
  )
}

export default Shop
