import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { LoadingSpinner } from '../../components/common'
import { Card } from '../../components/ui'
import { getCategories } from '../../services/productService'

function Categories() {
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getCategories().then((data) => {
      setCategories(data)
      setLoading(false)
    })
  }, [])

  return (
    <PageWrapper
      title="Categories"
      description="Explore collections and jump straight into filtered shopping."
    >
      {loading ? (
        <LoadingSpinner label="Loading categories" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <Link
              key={category.id}
              to={`/shop?category=${category.id}`}
              className="block h-full"
            >
              <Card className="h-full overflow-hidden p-0" padding={false}>
                <div className="placeholder-media h-40 rounded-none rounded-t-lg">
                  <span className="text-sm">Category visual</span>
                </div>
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
