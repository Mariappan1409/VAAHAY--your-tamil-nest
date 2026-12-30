import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import { LoadingSpinner, StatusBadge } from '../../components/common'
import { getVendorById, updateVendorStatus } from '../../services/adminService'

function VendorApplicationDetail() {
  const { applicationId } = useParams()
  const navigate = useNavigate()
  const [vendor, setVendor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    getVendorById(applicationId)
      .then((data) => {
        if (active) setVendor(data)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Application not found')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applicationId])

  async function decide(status) {
    setBusy(true)
    setError('')
    try {
      await updateVendorStatus(applicationId, status)
      navigate('/admin/vendor-applications')
    } catch (err) {
      setError(err.message || 'Could not update this application')
      setBusy(false)
    }
  }

  if (loading) return <LoadingSpinner label="Loading application" />

  if (!vendor) {
    return (
      <Card className="p-6" hover={false}>
        {error || 'Application not found.'}
        <Button to="/admin/vendor-applications" className="mt-4" variant="outline">
          Back
        </Button>
      </Card>
    )
  }

  const applied = vendor.created_at
    ? new Date(vendor.created_at).toLocaleDateString('en-IN')
    : '—'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/admin/vendor-applications" className="text-sm text-primary hover:underline">
            ← Applications
          </Link>
          <h2 className="mt-1 font-heading text-3xl">{vendor.store_name}</h2>
          <p className="text-sm text-text-secondary">Applied {applied}</p>
        </div>
        <StatusBadge status={vendor.status} />
      </div>

      {error ? <p className="text-sm text-error">{error}</p> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-5" hover={false}>
          <h3 className="font-heading text-xl">Store information</h3>
          <Row label="Store name" value={vendor.store_name} />
          <Row label="Business type" value={vendor.business_type || '—'} />
          <Row label="City" value={vendor.city || '—'} />
          <Row label="State" value={vendor.state || '—'} />
          <Row label="Country" value={vendor.country || '—'} />
          <Row label="Phone" value={vendor.phone || '—'} />
        </Card>

        <Card className="p-5" hover={false}>
          <h3 className="font-heading text-xl">Review</h3>
          <p className="mt-2 text-sm text-text-secondary">
            {vendor.description || 'No store description was provided.'}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button className="min-h-11" disabled={busy} onClick={() => decide('APPROVED')}>
              Approve
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={busy}
              onClick={() => decide('REJECTED')}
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
