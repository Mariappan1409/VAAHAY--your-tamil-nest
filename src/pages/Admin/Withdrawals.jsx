import { useState } from 'react'
import { Button, Card } from '../../components/ui'
import { AdminTable, ConfirmModal, StatCard, StatusBadge } from '../../components/common'
import { formatINR, withdrawals as withdrawalData } from '../../data/admin'

function Withdrawals() {
  const [rows, setRows] = useState(withdrawalData)
  const [confirm, setConfirm] = useState(null)

  const counts = {
    pending: rows.filter((r) => r.status === 'pending').length,
    processing: rows.filter((r) => r.status === 'processing').length,
    paid: rows.filter((r) => r.status === 'paid').length,
    rejected: rows.filter((r) => r.status === 'rejected').length,
  }

  function setStatus(id, status) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)))
  }

  return (
    <div className="space-y-4">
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
          { key: 'vendor', label: 'Vendor' },
          { key: 'amount', label: 'Amount', render: (r) => formatINR(r.amount) },
          { key: 'orders', label: 'Orders' },
          {
            key: 'commissionDeducted',
            label: 'Commission deducted',
            render: (r) => formatINR(r.commissionDeducted),
          },
          { key: 'net', label: 'Net payout', render: (r) => formatINR(r.net) },
          { key: 'requested', label: 'Requested' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" onClick={() => setStatus(r.id, 'processing')}>
                  Approve
                </Button>
                <Button size="sm" variant="outline" onClick={() => setStatus(r.id, 'paid')}>
                  Mark paid
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setConfirm({
                      title: 'Reject payout',
                      message: `Reject payout for ${r.vendor}?`,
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
            <div className="flex justify-between">
              <p className="font-medium">{r.vendor}</p>
              <StatusBadge status={r.status} />
            </div>
            <p className="mt-1 text-sm">{formatINR(r.net)} net</p>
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

export default Withdrawals
