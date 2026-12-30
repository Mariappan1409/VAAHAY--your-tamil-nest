import { useEffect, useState } from 'react'
import { Button, Card } from '../../components/ui'
import { AdminTable, ConfirmModal, LoadingSpinner, StatCard, StatusBadge } from '../../components/common'
import { formatINR, getWithdrawals, processWithdrawal } from '../../services/adminService'

function Withdrawals() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(null)

  useEffect(() => {
    let active = true
    getWithdrawals({ limit: 50 })
      .then((result) => {
        if (active) setRows(result.items || [])
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load payouts')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function setStatus(id, status) {
    await processWithdrawal(id, status)
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, status } : row)))
  }

  const counts = {
    pending: rows.filter((r) => r.status === 'REQUESTED' || r.status === 'PENDING').length,
    processing: rows.filter((r) => r.status === 'PROCESSING' || r.status === 'APPROVED').length,
    paid: rows.filter((r) => r.status === 'PAID').length,
    rejected: rows.filter((r) => r.status === 'REJECTED').length,
  }

  if (loading) return <LoadingSpinner label="Loading payouts" />

  return (
    <div className="space-y-4">
      {error ? <p className="text-sm text-error">{error}</p> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pending payouts" value={counts.pending} />
        <StatCard label="Processing" value={counts.processing} />
        <StatCard label="Paid" value={counts.paid} />
        <StatCard label="Rejected" value={counts.rejected} />
      </div>

      <AdminTable
        rows={rows}
        emptyMessage="No payout requests."
        columns={[
          {
            key: 'vendor',
            label: 'Vendor',
            render: (r) => r.vendors?.store_name || 'Vendor',
          },
          { key: 'amount', label: 'Amount', render: (r) => formatINR(r.amount) },
          {
            key: 'requested_at',
            label: 'Requested',
            render: (r) =>
              r.requested_at || r.created_at
                ? new Date(r.requested_at || r.created_at).toLocaleDateString('en-IN')
                : '—',
          },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" onClick={() => setStatus(r.id, 'APPROVED')}>
                  Approve
                </Button>
                <Button size="sm" variant="outline" onClick={() => setStatus(r.id, 'PAID')}>
                  Mark paid
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setConfirm({
                      title: 'Reject payout',
                      message: `Reject payout for ${r.vendors?.store_name || 'this vendor'}?`,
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
            <div className="flex justify-between">
              <p className="font-medium">{r.vendors?.store_name || 'Vendor'}</p>
              <StatusBadge status={r.status} />
            </div>
            <p className="mt-1 text-sm">{formatINR(r.amount)}</p>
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

export default Withdrawals
