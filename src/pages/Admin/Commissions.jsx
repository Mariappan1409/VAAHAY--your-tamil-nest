import { Card } from '../../components/ui'
import { AdminTable, StatCard, StatusBadge } from '../../components/common'
import {
  commissionRules,
  commissions,
  formatINR,
} from '../../data/admin'

function Commissions() {
  const totalCommission = commissions.reduce((sum, c) => sum + c.commission, 0)
  const totalSales = commissions.reduce((sum, c) => sum + c.amount, 0)
  const vendorEarnings = commissions.reduce((sum, c) => sum + c.earnings, 0)
  const pending = commissions
    .filter((c) => c.status === 'pending')
    .reduce((sum, c) => sum + c.commission, 0)
  const paid = commissions
    .filter((c) => c.status === 'paid')
    .reduce((sum, c) => sum + c.commission, 0)

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Marketplace sales" value={formatINR(totalSales)} />
        <StatCard label="Total commission" value={formatINR(totalCommission)} />
        <StatCard label="Vendor earnings" value={formatINR(vendorEarnings)} />
        <StatCard label="Pending commission" value={formatINR(pending)} />
        <StatCard label="Paid commission" value={formatINR(paid)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5" hover={false}>
          <h3 className="font-heading text-xl">Default platform commission</h3>
          <p className="mt-3 font-hero text-4xl text-accent">
            {commissionRules.defaultPct}%
          </p>
          <p className="mt-2 text-sm text-text-secondary">
            Applied when no vendor or category override exists.
          </p>
        </Card>
        <Card className="p-5" hover={false}>
          <h3 className="font-heading text-xl">Vendor-specific</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {commissionRules.vendorSpecific.map((rule) => (
              <li key={rule.vendor} className="flex justify-between gap-2">
                <span>{rule.vendor}</span>
                <span className="font-medium text-primary">{rule.pct}%</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5" hover={false}>
          <h3 className="font-heading text-xl">Category-specific</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {commissionRules.categorySpecific.map((rule) => (
              <li key={rule.category} className="flex justify-between gap-2">
                <span>{rule.category}</span>
                <span className="font-medium text-primary">{rule.pct}%</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <AdminTable
        rows={commissions}
        emptyMessage="No commission records."
        columns={[
          { key: 'order', label: 'Order' },
          { key: 'vendor', label: 'Vendor' },
          { key: 'amount', label: 'Order amount', render: (r) => formatINR(r.amount) },
          { key: 'pct', label: 'Commission %', render: (r) => `${r.pct}%` },
          { key: 'commission', label: 'Commission', render: (r) => formatINR(r.commission) },
          { key: 'earnings', label: 'Vendor earnings', render: (r) => formatINR(r.earnings) },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'date', label: 'Date' },
        ]}
        renderMobile={(r) => (
          <Card className="p-3" hover={false}>
            <div className="flex justify-between">
              <p className="font-medium">{r.order}</p>
              <StatusBadge status={r.status} />
            </div>
            <p className="mt-1 text-sm text-text-secondary">{r.vendor}</p>
            <p className="mt-1 text-sm">
              {formatINR(r.commission)} commission · {formatINR(r.earnings)} vendor
            </p>
          </Card>
        )}
      />
    </div>
  )
}

export default Commissions
