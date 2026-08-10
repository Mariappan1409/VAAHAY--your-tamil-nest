import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import { StatusBadge } from '../../components/common'
import { vendorApplications } from '../../data/admin'

function VendorApplicationDetail() {
  const { applicationId } = useParams()
  const navigate = useNavigate()
  const app = vendorApplications.find((item) => item.id === applicationId)

  if (!app) {
    return (
      <Card className="p-6" hover={false}>
        Application not found.
        <Button to="/admin/vendor-applications" className="mt-4" variant="outline">
          Back
        </Button>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to="/admin/vendor-applications"
            className="text-sm text-primary hover:underline"
          >
            ← Applications
          </Link>
          <h2 className="mt-1 font-heading text-3xl">{app.store}</h2>
          <p className="text-sm text-text-secondary">
            {app.seller} · Applied {app.appliedAt}
          </p>
        </div>
        <StatusBadge status={app.status} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-5" hover={false}>
          <h3 className="font-heading text-xl">Seller information</h3>
          <Row label="Seller name" value={app.seller} />
          <Row label="Email" value={app.email} />
          <Row label="Phone" value={app.phone} />
          <Row label="Country" value={app.country} />
          <Row label="Address" value={app.address} />
        </Card>

        <Card className="space-y-3 p-5" hover={false}>
          <h3 className="font-heading text-xl">Store information</h3>
          <Row label="Store name" value={app.store} />
          <Row label="Business type" value={app.businessType} />
          <Row label="Category" value={app.category} />
          <Row label="Location" value={app.location} />
          <div className="rounded-lg bg-background px-3 py-3 text-sm text-text-secondary">
            Bank / payout details placeholder — account name, IFSC / SWIFT, payout currency.
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5" hover={false}>
          <h3 className="font-heading text-xl">Documents</h3>
          <ul className="mt-3 space-y-2">
            {app.documents.map((doc) => (
              <li
                key={doc}
                className="rounded-lg border border-secondary/40 bg-background px-3 py-3 text-sm"
              >
                {doc} — placeholder file
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-5" hover={false}>
          <h3 className="font-heading text-xl">Verification checklist</h3>
          <ul className="mt-3 space-y-2">
            {app.checklist.map((item) => (
              <li key={item.label} className="flex items-center gap-2 text-sm">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    item.done ? 'bg-success' : 'bg-secondary'
                  }`}
                />
                {item.label}
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              onClick={() => navigate('/admin/vendor-applications')}
            >
              Approve
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => navigate('/admin/vendor-applications')}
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
    <div className="flex justify-between gap-3 border-b border-secondary/30 pb-2 text-sm last:border-0">
      <span className="text-text-secondary">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  )
}

export default VendorApplicationDetail
