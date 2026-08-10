import { PageWrapper } from '../../components/layout'
import { Button, Card } from '../../components/ui'

const steps = [
  {
    title: 'Create seller account',
    description: 'Register with your contact details and secure credentials.',
  },
  {
    title: 'Add business details',
    description: 'Share your brand name, category, tax ID, and address.',
  },
  {
    title: 'Upload KYC documents',
    description: 'Submit ID, address, and bank proofs for approval review.',
  },
]

function BecomeSeller() {
  return (
    <PageWrapper
      title="Become a Seller"
      description="Join VAAHAY and present your craft to a modern global audience."
    >
      <div className="mb-10 overflow-hidden rounded-lg bg-primary px-6 py-10 text-white sm:px-10">
        <h2 className="font-hero text-3xl uppercase tracking-wide sm:text-4xl">
          Built for makers
        </h2>
        <p className="mt-3 max-w-2xl text-sm text-white/85 sm:text-base">
          Complete registration, business details, and KYC to submit your seller
          application for approval.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button to="/seller/register" size="lg">
            Start seller registration
          </Button>
          <Button to="/seller/login" size="lg" variant="outline" className="border-white/30 text-white hover:bg-white/10 hover:text-white">
            Seller login
          </Button>
        </div>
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
