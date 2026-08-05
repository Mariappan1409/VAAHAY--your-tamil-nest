import { PageWrapper } from '../../components/layout'
import { EmptyState } from '../../components/common'
import { Badge, Card } from '../../components/ui'
import { ShoppingBag } from 'lucide-react'

const placeholders = [
  'Soft Linen Cushion',
  'Clay Dinner Set',
  'Ayurvedic Body Oil',
  'Woven Storage Basket',
  'Spice Gift Trio',
  'Handcarved Tray',
]

function Shop() {
  return (
    <PageWrapper
      title="Shop"
      description="Browse curated products from independent makers. Product data and filters will arrive in a later phase."
    >
      <div className="mb-8 flex flex-wrap gap-2">
        <Badge>All</Badge>
        <Badge variant="secondary">New Arrivals</Badge>
        <Badge variant="secondary">Bestsellers</Badge>
        <Badge variant="secondary">Under $50</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {placeholders.map((name) => (
          <Card key={name} className="overflow-hidden p-0" padding={false}>
            <div className="placeholder-media h-48 rounded-none rounded-t-lg">
              <span className="text-sm">Product image</span>
            </div>
            <div className="p-5">
              <h2 className="font-heading text-xl text-text-primary">{name}</h2>
              <p className="mt-2 text-sm text-text-secondary">Placeholder item</p>
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-10">
        <EmptyState
          icon={ShoppingBag}
          title="Catalog coming soon"
          description="This is a UI placeholder. Real products, filters, and cart actions will be added later."
        />
      </div>
    </PageWrapper>
  )
}

export default Shop
