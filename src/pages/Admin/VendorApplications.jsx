import { useEffect, useState } from 'react'
import { Button, Card } from '../../components/ui'
import { AdminTable, ConfirmModal, LoadingSpinner, StatusBadge } from '../../components/common'
import { getVendors, updateVendorStatus } from '../../services/adminService'

function VendorApplications() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    getVendors({ status: 'PENDING', limit: 50 })
      .then((result) => {
        if (active) setRows(result.items || [])
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load applications')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function setStatus(id, status) {
    await updateVendorStatus(id, status)
    setRows((prev) => prev.filter((row) => row.id !== id))
  }

  if (loading) return <LoadingSpinner label="Loading applications" />

  return (
    <div className="space-y-4">
      <Card className="p-4" hover={false}>
        <h2 className="font-heading text-xl">Pending vendor applications</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Review new stores and approve or reject them. Approved vendors can then add products.
        </p>
        {error ? <p className="mt-3 text-sm text-error">{error}</p> : null}
      </Card>

      <AdminTable
        rows={rows}
        emptyMessage="No vendors registered yet."
        columns={[
          { key: 'store_name', label: 'Store' },
          { key: 'business_type', label: 'Business type', render: (r) => r.business_type || '—' },
          { key: 'country', label: 'Country', render: (r) => r.country || '—' },
          {
            key: 'created_at',
            label: 'Applied',
            render: (r) => (r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : '—'),
          },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                <Button to={`/admin/vendor-applications/${r.id}`} size="sm" variant="outline">
                  View
                </Button>
                <Button size="sm" onClick={() => setStatus(r.id, 'APPROVED')}>
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setConfirm({
                      title: 'Reject application',
                      message: `Reject ${r.store_name}? The vendor will stay rejected until you approve them.`,
                      action: () => setStatus(r.id, 'REJECTED'),
                    })
                  }
                >
                  Reject
                </Button>
              </div>
            ),
          },
        ]}
        renderMobile={(r) => (
          <Card className="p-3" hover={false}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-medium">{r.store_name}</p>
                <p className="text-xs text-text-secondary">{r.country || 'Country not set'}</p>
              </div>
              <StatusBadge status={r.status} />
            </div>
            <div className="mt-3 flex gap-2">
              <Button to={`/admin/vendor-applications/${r.id}`} size="sm" variant="outline">
                View
              </Button>
              <Button size="sm" onClick={() => setStatus(r.id, 'APPROVED')}>
                Approve
              </Button>
            </div>
          </Card>
        )}
      />

      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel="Reject"
        onConfirm={() => {
          confirm?.action?.()
          setConfirm(null)
        }}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}

export default VendorApplications
