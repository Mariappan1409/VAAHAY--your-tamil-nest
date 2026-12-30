import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import { LoadingSpinner, StatusBadge } from '../../components/common'
import { formatINR, getAdminProductById, updateProductStatus } from '../../services/adminService'

function ProductReview() {
  const { productId } = useParams()
  const [product, setProduct] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    getAdminProductById(productId)
      .then((data) => {
        if (active) setProduct(data)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Product not found')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [productId])

  async function decide(status) {
    setBusy(true)
    setError('')
    try {
      const updated = await updateProductStatus(productId, status)
      setProduct((prev) => ({ ...prev, ...updated, status }))
    } catch (err) {
      setError(err.message || 'Could not update product status')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingSpinner label="Loading product" />

  if (!product) {
    return (
      <Card className="p-6" hover={false}>
        {error || 'Product not found.'}
        <Button to="/admin/products" className="mt-4" variant="outline">
          Back
        </Button>
      </Card>
    )
  }

  const images = [...(product.product_images || [])].sort(
    (a, b) => (a.sort_order || 0) - (b.sort_order || 0),
  )
  const primary = images.find((img) => img.is_primary)?.image_url || images[0]?.image_url

  return (
    <div className="space-y-4">
      <Link to="/admin/products" className="text-sm text-primary hover:underline">
        ← Products
      </Link>

      {error ? <p className="text-sm text-error">{error}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="p-0" padding={false} hover={false}>
          {primary ? (
            <img
              src={primary}
              alt={product.name}
              width={640}
              height={480}
              decoding="async"
              className="h-64 w-full object-cover md:h-80"
            />
          ) : (
            <div className="placeholder-media flex h-64 items-center justify-center rounded-none rounded-t-xl md:h-80">
              No image uploaded
            </div>
          )}
        </Card>

        <Card className="space-y-3 p-5" hover={false}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="font-heading text-3xl">{product.name}</h2>
            <StatusBadge status={product.status} />
          </div>
          <Row label="Vendor" value={product.vendors?.store_name || 'VAAHAY'} />
          <Row label="Category" value={product.categories?.name || '—'} />
          <Row label="Price" value={formatINR(product.price)} />
          <Row label="Stock" value={product.stock ?? 0} />
          <Row
            label="Created"
            value={product.created_at ? new Date(product.created_at).toLocaleDateString('en-IN') : '—'}
          />
          <p className="pt-2 text-sm leading-relaxed text-text-secondary">
            {product.description || product.short_description || 'No description provided.'}
          </p>
          <div className="flex flex-wrap gap-2 pt-3">
            <Button className="min-h-11" disabled={busy} onClick={() => decide('APPROVED')}>
              Approve
            </Button>
            <Button
              variant="ghost"
              className="min-h-11"
              disabled={busy}
              onClick={() => decide('REJECTED')}
            >
              Reject
            </Button>
          </div>
        </Card>
      </div>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-text-secondary">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
}

export default ProductReview
