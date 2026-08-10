import { Badge, Button, Card } from '../../components/ui'
import { PageWrapper } from '../../components/layout'
import { useAuth } from '../../context/AuthContext'

const statusCopy = {
  pending: {
    label: 'Pending review',
    variant: 'accent',
    message:
      'Your seller application is under review. You’ll be notified once approved.',
  },
  approved: {
    label: 'Approved',
    variant: 'success',
    message:
      'Your seller account is approved. A full seller dashboard will arrive in a later phase.',
  },
  rejected: {
    label: 'Rejected',
    variant: 'error',
    message: 'Your application needs updates. Please contact support for next steps.',
  },
}

function SellerApprovalStatus() {
  const { user, logout } = useAuth()
  const status = user?.sellerStatus || 'pending'
  const copy = statusCopy[status] || statusCopy.pending

  return (
    <PageWrapper
      title="Seller approval status"
      description="Track the current state of your seller onboarding."
      narrow
    >
      <Card className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-heading text-2xl text-text-primary">
            {user?.business?.businessName || 'Seller application'}
          </h2>
          <Badge variant={copy.variant}>{copy.label}</Badge>
        </div>

        <p className="text-sm text-text-secondary">{copy.message}</p>

        <div className="rounded-lg bg-background px-4 py-3 text-sm text-text-secondary">
          <p>
            <span className="font-medium text-text-primary">Seller:</span> {user?.name}
          </p>
          <p className="mt-1">
            <span className="font-medium text-text-primary">Email:</span> {user?.email}
          </p>
          <p className="mt-1">
            <span className="font-medium text-text-primary">Business type:</span>{' '}
            {user?.business?.businessType || '—'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button to="/become-seller" variant="outline">
            Back to become seller
          </Button>
          <Button variant="ghost" onClick={logout}>
            Logout
          </Button>
        </div>
      </Card>
    </PageWrapper>
  )
}

export default SellerApprovalStatus
