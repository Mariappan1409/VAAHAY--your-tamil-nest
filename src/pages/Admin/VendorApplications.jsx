import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import { AdminTable, ConfirmModal, StatusBadge } from '../../components/common'
import { vendorApplications as appsData } from '../../data/admin'

function VendorApplications() {
  const [rows, setRows] = useState(appsData)
  const [confirm, setConfirm] = useState(null)

  function setStatus(id, status) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)))
  }

  return (
    <div className="space-y-4">
      <Card className="p-4" hover={false}>
        <h2 className="font-heading text-xl">Pending & in-review applications</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Review seller documents, approve trusted vendors, or reject incomplete applications.
        </p>
      </Card>

      <AdminTable
        rows={rows}
        emptyMessage="No vendor applications yet."
        columns={[
          { key: 'seller', label: 'Seller' },
          { key: 'store', label: 'Store' },
          { key: 'businessType', label: 'Business type' },
          { key: 'country', label: 'Country' },
          { key: 'appliedAt', label: 'Applied' },
          {
            key: 'documents',
            label: 'Documents',
            render: (r) => `${r.documents.length} files`,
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
                <Button size="sm" onClick={() => setStatus(r.id, 'approved')}>
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setConfirm({
                      title: 'Reject application',
                      message: `Reject ${r.store}? This cannot be undone in the UI mock.`,
                      action: () => setStatus(r.id, 'rejected'),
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
                <p className="font-medium">{r.store}</p>
                <p className="text-xs text-text-secondary">
                  {r.seller} · {r.country}
                </p>
              </div>
              <StatusBadge status={r.status} />
            </div>
            <div className="mt-3 flex gap-2">
              <Button to={`/admin/vendor-applications/${r.id}`} size="sm" variant="outline">
                View
              </Button>
              <Button size="sm" onClick={() => setStatus(r.id, 'approved')}>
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
        onConfirm={confirm?.action}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}

export default VendorApplications
