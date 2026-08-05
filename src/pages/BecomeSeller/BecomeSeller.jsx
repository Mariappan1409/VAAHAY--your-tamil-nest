import { PageWrapper } from '../../components/layout'
import { Button, Card } from '../../components/ui'

const steps = [
  {
    title: 'Create your storefront',
    description: 'Set up a clean brand presence that feels premium from day one.',
  },
  {
    title: 'List your products',
    description: 'Share artisan stories, details, and imagery that convert with calm clarity.',
  },
  {
    title: 'Reach global shoppers',
    description: 'Connect with customers looking for authentic, well-made Tamil goods.',
  },
]

function BecomeSeller() {
  return (
    <PageWrapper
      title="Become a Seller"
      description="Partner with VAAHAY and present your craft to a modern global audience."
    >
      <div className="mb-10 overflow-hidden rounded-lg bg-primary px-6 py-10 text-white sm:px-10">
        <h2 className="font-hero text-3xl uppercase tracking-wide sm:text-4xl">
          Built for makers
        </h2>
        <p className="mt-3 max-w-2xl text-sm text-white/85 sm:text-base">
          This page is a structural placeholder. Seller onboarding and dashboards
          will be introduced in future phases.
        </p>
        <Button className="mt-6" size="lg">
          Apply as Seller
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {steps.map((step, index) => (
          <Card key={step.title}>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-accent">
              Step {index + 1}
            </p>
            <h3 className="mt-3 font-heading text-2xl text-text-primary">
              {step.title}
            </h3>
            <p className="mt-2 text-sm text-text-secondary">{step.description}</p>
          </Card>
        ))}
      </div>
    </PageWrapper>
  )
}

export default BecomeSeller
