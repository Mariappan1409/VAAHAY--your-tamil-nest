import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { EmptyState, LoadingSpinner } from '../../components/common'
import { Card } from '../../components/ui'
import { getCategories, isAbortError } from '../../services/productService'

function Categories() {
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    getCategories({ signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setCategories(data || [])
      })
      .catch((err) => {
        if (!isAbortError(err)) setCategories([])
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  return (
    <PageWrapper
      title="Categories"
      description="Explore collections and jump straight into filtered shopping."
    >
      {loading ? (
        <LoadingSpinner label="Loading categories" />
      ) : categories.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Categories will appear here once published."
          actionLabel="Open shop"
          actionTo="/shop"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <Link
              key={category.id}
              to={`/shop?category=${category.id}`}
              className="block h-full"
            >
              <Card className="h-full overflow-hidden p-0" padding={false}>
                {category.image_url ? (
                  <img
                    src={category.image_url}
                    alt={category.name}
                    loading="lazy"
                    decoding="async"
                    className="h-40 w-full rounded-none rounded-t-lg object-cover"
                  />
                ) : (
                  <div className="placeholder-media h-40 rounded-none rounded-t-lg">
                    <span className="text-sm">{category.name}</span>
                  </div>
                )}
                <div className="p-5">
                  <h2 className="font-heading text-2xl text-text-primary">
                    {category.name}
                  </h2>
                  <p className="mt-2 text-sm text-text-secondary">
                    {category.description}
                  </p>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </PageWrapper>
  )
}

export default Categories
