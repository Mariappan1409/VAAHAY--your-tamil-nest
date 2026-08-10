import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import { StatusBadge } from '../../components/common'
import { formatINR, products } from '../../data/admin'

function ProductReview() {
  const { productId } = useParams()
  const navigate = useNavigate()
  const product = products.find((p) => p.id === productId)

  if (!product) {
    return (
      <Card className="p-6" hover={false}>
        Product not found.
        <Button to="/admin/products" className="mt-4" variant="outline">
          Back
        </Button>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Link to="/admin/products" className="text-sm text-primary hover:underline">
        ← Products
      </Link>

      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="p-0" padding={false} hover={false}>
          <div className="placeholder-media h-64 rounded-none rounded-t-xl md:h-80">
            Product image placeholder
          </div>
          <div className="grid grid-cols-3 gap-2 p-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="placeholder-media h-20 rounded-lg text-xs">
                Img {i}
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3 p-5" hover={false}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="font-heading text-3xl">{product.name}</h2>
            <StatusBadge status={product.status} />
          </div>
          <Row label="Vendor" value={product.vendor} />
          <Row label="Category" value={product.category} />
          <Row label="Price" value={formatINR(product.price)} />
          <Row label="Stock" value={product.stock} />
          <Row label="Created" value={product.created} />
          <p className="pt-2 text-sm leading-relaxed text-text-secondary">
            Premium marketplace listing pending Super Admin review. Description,
            attributes, and compliance checks are UI placeholders for this phase.
          </p>
          <div className="flex flex-wrap gap-2 pt-3">
            <Button className="min-h-11" onClick={() => navigate('/admin/products')}>
              Approve
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => navigate('/admin/products')}
            >
              Request changes
            </Button>
            <Button
              variant="ghost"
              className="min-h-11"
              onClick={() => navigate('/admin/products')}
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
    <div className="flex justify-between gap-3 border-b border-secondary/30 pb-2 text-sm">
      <span className="text-text-secondary">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
}

export default ProductReview
