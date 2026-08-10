import { Link, useParams } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import { StatusBadge } from '../../components/common'
import { formatINR, vendors } from '../../data/admin'

function VendorDetail() {
  const { vendorId } = useParams()
  const vendor = vendors.find((v) => v.id === vendorId)

  if (!vendor) {
    return (
      <Card className="p-6" hover={false}>
        <p>Vendor not found.</p>
        <Button to="/admin/vendors" className="mt-4" variant="outline">
          Back to vendors
        </Button>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/admin/vendors" className="text-sm text-primary hover:underline">
            ← All vendors
          </Link>
          <h2 className="mt-1 font-heading text-3xl">{vendor.store}</h2>
          <p className="text-sm text-text-secondary">
            {vendor.owner} · {vendor.location}
          </p>
        </div>
        <StatusBadge status={vendor.status} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Sales', formatINR(vendor.sales)],
          ['Orders', vendor.orders],
          ['Products', vendor.products],
          ['Commission', formatINR(vendor.commission)],
        ].map(([label, value]) => (
          <Card key={label} className="p-4" hover={false}>
            <p className="text-xs text-text-secondary">{label}</p>
            <p className="mt-1 text-xl font-semibold text-primary">{value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-5" hover={false}>
          <h3 className="font-heading text-xl">Business information</h3>
          <Info label="Store name" value={vendor.store} />
          <Info label="Owner" value={vendor.owner} />
          <Info label="Email" value={vendor.email} />
          <Info label="Phone" value={vendor.phone} />
          <Info label="Country" value={vendor.country} />
          <Info label="Category" value={vendor.category} />
          <Info label="Joined" value={vendor.joined} />
        </Card>

        <Card className="space-y-3 p-5" hover={false}>
          <h3 className="font-heading text-xl">Verification & documents</h3>
          <Info label="Verification status" value={vendor.status} />
          <div className="rounded-lg border border-dashed border-secondary/60 bg-background px-4 py-8 text-center text-sm text-text-secondary">
            Document placeholders — GST, ID proof, bank proof
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button size="sm">Approve</Button>
            <Button size="sm" variant="outline">
              Suspend
            </Button>
            <Button size="sm" variant="ghost">
              Reject
            </Button>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {['Products', 'Orders', 'Payouts', 'Reviews'].map((section) => (
          <Card key={section} className="p-5" hover={false}>
            <h3 className="font-heading text-xl">{section}</h3>
            <p className="mt-2 text-sm text-text-secondary">
              Placeholder panel for vendor {section.toLowerCase()}.
            </p>
          </Card>
        ))}
      </div>
    </div>
  )
}

function Info({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-secondary/30 pb-2 text-sm last:border-0">
      <span className="text-text-secondary">{label}</span>
      <span className="text-right font-medium text-text-primary">{value}</span>
    </div>
  )
}

export default VendorDetail
