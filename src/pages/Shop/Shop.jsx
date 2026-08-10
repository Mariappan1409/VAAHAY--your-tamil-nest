import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { EmptyState, LoadingSpinner } from '../../components/common'
import { Card, Input } from '../../components/ui'
import ProductCard from '../../components/products/ProductCard'
import { getCategories, getProducts } from '../../services/productService'
import { PackageSearch } from 'lucide-react'

function Shop() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)

  const search = searchParams.get('q') || ''
  const category = searchParams.get('category') || ''
  const sort = searchParams.get('sort') || 'featured'
  const inStockOnly = searchParams.get('inStock') === '1'
  const maxPrice = Number(searchParams.get('maxPrice') || 200)

  useEffect(() => {
    getCategories().then(setCategories)
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    getProducts({ search, category, maxPrice, inStockOnly, sort }).then((data) => {
      if (active) {
        setProducts(data)
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [search, category, maxPrice, inStockOnly, sort])

  function updateParam(key, value) {
    const next = new URLSearchParams(searchParams)
    if (!value || value === 'featured' || value === '0' || value === 200) {
      if (key === 'maxPrice' && Number(value) === 200) next.delete(key)
      else if (!value || value === 'featured') next.delete(key)
      else next.set(key, value)
    } else {
      next.set(key, value)
    }
    setSearchParams(next)
  }

  return (
    <PageWrapper
      title="Shop"
      description="Browse curated products. Search, filter, and sort — all powered by mock catalog data."
    >
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <Card className="h-fit space-y-5">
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
              Max price: ${maxPrice}
            </label>
            <input
              type="range"
              min="20"
              max="200"
              step="2"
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

        <div>
          {loading ? (
            <LoadingSpinner label="Loading products" />
          ) : products.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="No products found"
              description="Try adjusting your search or filters."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>
    </PageWrapper>
  )
}

export default Shop
