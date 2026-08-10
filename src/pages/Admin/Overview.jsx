import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import {
  AdminTable,
  SimpleChart,
  StatCard,
  StatusBadge,
} from '../../components/common'
import {
  adminKpis,
  formatINR,
  orderStatusCounts,
  orders,
  revenueBreakdown,
  salesSeries,
  vendorApplications,
  vendorStats,
} from '../../data/admin'

const chartTabs = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: '3m', label: '3 Months' },
  { id: '6m', label: '6 Months' },
  { id: '1y', label: '1 Year' },
]

function Overview() {
  const [range, setRange] = useState('30d')

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {adminKpis.map((kpi) => (
          <StatCard
            key={kpi.id}
            label={kpi.label}
            value={kpi.value}
            change={kpi.change}
          />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card className="p-4 sm:p-5" hover={false}>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-heading text-2xl">Sales analytics</h2>
              <p className="text-sm text-text-secondary">
                Gross sales, commission, vendor earnings & orders
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {chartTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRange(tab.id)}
                  className={`min-h-9 rounded-lg px-3 text-xs font-medium ${
                    range === tab.id
                      ? 'bg-primary text-white'
                      : 'bg-background text-text-secondary hover:text-primary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <SimpleChart
            data={salesSeries[range]}
            series={[
              { key: 'gross', label: 'Gross Sales', color: '#2F5D50' },
              { key: 'commission', label: 'Commission', color: '#B68C3A' },
              { key: 'vendor', label: 'Vendor Earnings', color: '#D9C7A3' },
              { key: 'orders', label: 'Orders', color: '#4B5563' },
            ]}
          />
        </Card>

        <Card className="p-4 sm:p-5" hover={false}>
          <h2 className="font-heading text-2xl">Revenue breakdown</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Customer payment vs vendor payout vs VAAHAY commission
          </p>
          <ul className="mt-4 space-y-3">
            {revenueBreakdown.map((item) => (
              <li
                key={item.label}
                className="rounded-lg border border-secondary/40 bg-background/60 px-3 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-text-primary">
                      {item.label}
                    </p>
                    <p className="text-xs text-text-secondary">{item.hint}</p>
                  </div>
                  <p className="text-sm font-semibold text-primary">{item.value}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div>
        <h2 className="mb-3 font-heading text-2xl">Order overview</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
          {orderStatusCounts.map((item) => (
            <Card key={item.status} className="p-3 text-center" hover={false}>
              <p className="text-xs text-text-secondary">{item.status}</p>
              <p className="mt-1 font-hero text-2xl text-primary">{item.count}</p>
            </Card>
          ))}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-heading text-2xl">Recent orders</h2>
            <Button to="/admin/orders" variant="outline" size="sm">
              View all
            </Button>
          </div>
          <AdminTable
            rows={orders.slice(0, 5)}
            columns={[
              { key: 'id', label: 'Order ID', render: (r) => (
                <Link to={`/admin/orders/${r.id}`} className="font-medium text-primary hover:underline">
                  {r.id}
                </Link>
              ) },
              { key: 'customer', label: 'Customer' },
              { key: 'vendor', label: 'Vendor' },
              { key: 'amount', label: 'Amount', render: (r) => formatINR(r.amount) },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              { key: 'date', label: 'Date' },
            ]}
            renderMobile={(r) => (
              <Card className="p-3" hover={false}>
                <div className="flex items-center justify-between gap-2">
                  <Link to={`/admin/orders/${r.id}`} className="font-medium text-primary">
                    {r.id}
                  </Link>
                  <StatusBadge status={r.status} />
                </div>
                <p className="mt-1 text-sm text-text-secondary">
                  {r.customer} · {r.vendor}
                </p>
                <p className="mt-1 text-sm font-medium">{formatINR(r.amount)}</p>
              </Card>
            )}
          />
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-heading text-2xl">Vendor overview</h2>
            <Button to="/admin/vendor-applications" variant="outline" size="sm">
              Applications
            </Button>
          </div>
          <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ['Total', vendorStats.total],
              ['Pending', vendorStats.pending],
              ['Approved', vendorStats.approved],
              ['Suspended', vendorStats.suspended],
              ['Rejected', vendorStats.rejected],
            ].map(([label, value]) => (
              <Card key={label} className="p-3 text-center" hover={false}>
                <p className="text-xs text-text-secondary">{label}</p>
                <p className="mt-1 text-xl font-semibold text-primary">{value}</p>
              </Card>
            ))}
          </div>
          <AdminTable
            rows={vendorApplications}
            columns={[
              { key: 'seller', label: 'Vendor' },
              { key: 'store', label: 'Store' },
              { key: 'location', label: 'Location' },
              { key: 'appliedAt', label: 'Applied' },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 'action',
                label: 'Action',
                render: (r) => (
                  <Button to={`/admin/vendor-applications/${r.id}`} size="sm" variant="outline">
                    View
                  </Button>
                ),
              },
            ]}
            renderMobile={(r) => (
              <Card className="p-3" hover={false}>
                <div className="flex items-center justify-between">
                  <p className="font-medium">{r.store}</p>
                  <StatusBadge status={r.status} />
                </div>
                <p className="mt-1 text-sm text-text-secondary">
                  {r.seller} · {r.location}
                </p>
                <Button
                  to={`/admin/vendor-applications/${r.id}`}
                  size="sm"
                  variant="outline"
                  className="mt-3"
                >
                  View application
                </Button>
              </Card>
            )}
          />
        </div>
      </div>
    </div>
  )
}

export default Overview
