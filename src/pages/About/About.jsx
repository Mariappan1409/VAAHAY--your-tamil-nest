import { PageWrapper } from '../../components/layout'
import { Card } from '../../components/ui'

const values = [
  {
    title: 'Premium',
    description: 'Quiet luxury in every interaction — from typography to product presentation.',
  },
  {
    title: 'Authentic',
    description: 'Celebrating Tamil heritage with honesty, craftsmanship, and cultural care.',
  },
  {
    title: 'Minimal',
    description: 'A calm interface with generous space, clarity, and no visual noise.',
  },
]

function About() {
  return (
    <PageWrapper
      title="About VAAHAY"
      description="Your Tamil Nest — a modern marketplace where heritage living meets global design sensibility."
    >
      <div className="placeholder-media mb-10 h-56 w-full sm:h-72" aria-hidden="true">
        <span className="text-sm">About page visual placeholder</span>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {values.map((value) => (
          <Card key={value.title}>
            <h2 className="font-heading text-2xl text-text-primary">{value.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-text-secondary">
              {value.description}
            </p>
          </Card>
        ))}
      </div>
    </PageWrapper>
  )
}

export default About
