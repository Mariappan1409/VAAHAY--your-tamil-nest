import { useState } from 'react'
import { Button, Card } from '../../components/ui'
import { AdminTable, ConfirmModal, StatusBadge } from '../../components/common'
import { reviews as reviewData } from '../../data/admin'

function Reviews() {
  const [rows, setRows] = useState(reviewData)
  const [confirm, setConfirm] = useState(null)

  function setStatus(id, status) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)))
  }

  return (
    <div className="space-y-4">
      <AdminTable
        rows={rows}
        emptyMessage="No reviews yet."
        columns={[
          { key: 'product', label: 'Product' },
          { key: 'customer', label: 'Customer' },
          { key: 'vendor', label: 'Vendor' },
          { key: 'rating', label: 'Rating', render: (r) => `${r.rating}/5` },
          {
            key: 'comment',
            label: 'Review',
            className: 'max-w-xs',
            render: (r) => <span className="line-clamp-2">{r.comment}</span>,
          },
          { key: 'date', label: 'Date' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" onClick={() => setStatus(r.id, 'hidden')}>
                  Hide
                </Button>
                <Button size="sm" variant="outline" onClick={() => setStatus(r.id, 'flagged')}>
                  Flag
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setConfirm({
                      title: 'Delete review',
                      message: 'Delete this review permanently from the UI list?',
                      action: () =>
                        setRows((prev) => prev.filter((item) => item.id !== r.id)),
                    })
                  }
                >
                  Delete
                </Button>
              </div>
            ),
          },
        ]}
        renderMobile={(r) => (
          <Card className="p-3" hover={false}>
            <div className="flex justify-between gap-2">
              <p className="font-medium">{r.product}</p>
              <StatusBadge status={r.status} />
            </div>
            <p className="mt-1 text-sm text-text-secondary">{r.comment}</p>
          </Card>
        )}
      />

      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel="Delete"
        onConfirm={confirm?.action}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}

export default Reviews
