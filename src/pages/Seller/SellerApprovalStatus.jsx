import { Badge, Button, Card } from '../../components/ui'
import { PageWrapper } from '../../components/layout'
import { useAuth } from '../../context/AuthContext'

const statusCopy = {
  PENDING: {
    label: 'Pending review',
    variant: 'accent',
    message:
      'Registration successful. Your seller account is waiting for approval. You’ll be notified once approved.',
  },
  APPROVED: {
    label: 'Approved',
    variant: 'success',
    message: 'Your seller account is approved. You can access your Vendor Dashboard.',
  },
  REJECTED: {
    label: 'Rejected',
    variant: 'error',
    message: 'Your application needs updates. Please contact support for next steps.',
  },
  SUSPENDED: {
    label: 'Suspended',
    variant: 'error',
    message: 'Your seller account is suspended. Contact VAAHAY support for assistance.',
  },
  BLOCKED: {
    label: 'Blocked',
    variant: 'error',
    message: 'Your seller account is blocked and cannot access the vendor panel.',
  },
}

function SellerApprovalStatus() {
  const { user, logout } = useAuth()
  const raw = user?.sellerStatus || user?.vendor_status || 'PENDING'
  const status = String(raw).toUpperCase()
  const copy = statusCopy[status] || statusCopy.PENDING

  return (
    <PageWrapper
      title="Seller approval status"
      description="Track the current state of your seller onboarding."
      narrow
    >
      <Card className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-heading text-2xl text-text-primary">
            {user?.name || 'Seller application'}
          </h2>
          <Badge variant={copy.variant}>{copy.label}</Badge>
        </div>

        <p className="text-sm text-text-secondary">
          {user?.registrationMessage || copy.message}
        </p>

        <div className="rounded-lg bg-background px-4 py-3 text-sm text-text-secondary">
          <p>
            <span className="font-medium text-text-primary">Seller:</span> {user?.name}
          </p>
          <p className="mt-1">
            <span className="font-medium text-text-primary">Email:</span> {user?.email}
          </p>
          <p className="mt-1">
            <span className="font-medium text-text-primary">Status:</span> {status}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {status === 'APPROVED' && <Button to="/vendor">Open Vendor Dashboard</Button>}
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
