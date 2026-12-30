import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import { LoadingSpinner, StatusBadge } from '../../components/common'
import { formatINR, getVendorById, updateVendorStatus } from '../../services/adminService'

function VendorDetail() {
  const { vendorId } = useParams()
  const [vendor, setVendor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getVendorById(vendorId)
      .then((data) => {
        if (active) setVendor(data)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Vendor not found')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [vendorId])

  async function changeStatus(status) {
    const updated = await updateVendorStatus(vendorId, status)
    setVendor((prev) => ({ ...prev, ...updated, status }))
  }

  if (loading) return <LoadingSpinner label="Loading vendor" />

  if (!vendor) {
    return (
      <Card className="p-6" hover={false}>
        <p>{error || 'Vendor not found.'}</p>
        <Button to="/admin/vendors" className="mt-4" variant="outline">
          Back to vendors
        </Button>
      </Card>
    )
  }

  const productCount = vendor.products?.length || 0
  const orderCount = vendor.orders?.length || 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/admin/vendors" className="text-sm text-primary hover:underline">
            ← All vendors
          </Link>
          <h2 className="mt-1 font-heading text-3xl">{vendor.store_name}</h2>
          <p className="text-sm text-text-secondary">
            {[vendor.city, vendor.country].filter(Boolean).join(', ') || 'Location not set'}
          </p>
        </div>
        <StatusBadge status={vendor.status} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Sales', formatINR(vendor.grossSales ?? vendor.totalEarnings ?? 0)],
          ['Orders', orderCount],
          ['Products', productCount],
          ['Earnings', formatINR(vendor.totalEarnings || 0)],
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
          <Info label="Store name" value={vendor.store_name} />
          <Info label="Business type" value={vendor.business_type || '—'} />
          <Info label="Phone" value={vendor.phone || '—'} />
          <Info label="Country" value={vendor.country || '—'} />
          <Info
            label="Joined"
            value={vendor.created_at ? new Date(vendor.created_at).toLocaleDateString('en-IN') : '—'}
          />
        </Card>

        <Card className="space-y-3 p-5" hover={false}>
          <h3 className="font-heading text-xl">Verification</h3>
          <Info label="Status" value={vendor.status} />
          <p className="text-sm text-text-secondary">
            {vendor.description || 'No description provided.'}
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button size="sm" onClick={() => changeStatus('APPROVED')}>
              Approve
            </Button>
            <Button size="sm" variant="outline" onClick={() => changeStatus('SUSPENDED')}>
              Suspend
            </Button>
            <Button size="sm" variant="ghost" onClick={() => changeStatus('REJECTED')}>
              Reject
            </Button>
          </div>
        </Card>
      </div>

      {productCount === 0 && orderCount === 0 ? (
        <Card className="p-6 text-center" hover={false}>
          <p className="text-sm text-text-secondary">This vendor has no products or orders yet.</p>
        </Card>
      ) : null}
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
