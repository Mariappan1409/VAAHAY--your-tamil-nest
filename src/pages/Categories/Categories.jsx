import { PageWrapper } from '../../components/layout'
import { Card } from '../../components/ui'

const categories = [
  { name: 'Home & Living', description: 'Soft textiles, tableware, and everyday objects.' },
  { name: 'Wellness', description: 'Rituals, oils, and calm self-care essentials.' },
  { name: 'Artisan Craft', description: 'Handmade pieces with heritage techniques.' },
  { name: 'Pantry', description: 'Pantry staples and thoughtful edible gifts.' },
  { name: 'Apparel', description: 'Relaxed silhouettes with timeless craft.' },
  { name: 'Gifting', description: 'Ready-to-give collections for every occasion.' },
]

function Categories() {
  return (
    <PageWrapper
      title="Categories"
      description="Explore the collections that shape the VAAHAY marketplace experience."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((category) => (
          <Card key={category.name} className="overflow-hidden p-0" padding={false}>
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
        ))}
      </div>
    </PageWrapper>
  )
}

export default Categories
