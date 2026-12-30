import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Package, Star } from 'lucide-react'
import { Button, Card } from '../../components/ui'
import {
  AdminTable,
  Alert,
  LoadingSpinner,
  SimpleChart,
  StatCard,
  StatusBadge,
} from '../../components/common'
import {
  formatINR,
  getVendorDashboard,
} from '../../services/vendorService'

const chartTabs = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: '3m', label: '3 Months' },
  { id: '6m', label: '6 Months' },
  { id: '1y', label: '1 Year' },
]

function Dashboard() {
  const [range, setRange] = useState('30d')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [data, setData] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    getVendorDashboard(range)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load dashboard.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [range])

  if (loading && !data) {
    return <LoadingSpinner className="min-h-[50vh]" label="Loading dashboard" />
  }

  if (error && !data) {
    return <Alert variant="error">{error}</Alert>
  }

  const {
    store = {},
    kpis = [],
    salesSeries = [],
    monthlySales = [],
    topProducts = [],
    recentOrders = [],
    lowStock = [],
    wallet = {},
  } = data || {}

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
            {store?.store_name || store?.storeName || 'Your store'}
          </p>
          <h2 className="mt-1 font-heading text-2xl text-text-primary sm:text-3xl">
            Welcome back
            {store?.ownerName || store?.owner_name
              ? `, ${(store.ownerName || store.owner_name).split(' ')[0]}`
              : ''}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            Track sales, fulfil orders, and manage your VAAHAY store.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button to="/vendor/products" variant="outline" size="sm">
            Manage products
          </Button>
          <Button to="/vendor/orders" size="sm">
            View orders
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        {kpis.map((kpi) => (
          <StatCard
            key={kpi.id}
            label={kpi.label}
            value={kpi.value}
            change={kpi.change}
            hint={kpi.hint}
          />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <Card className="p-4 sm:p-5" hover={false}>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-heading text-2xl">Sales over time</h3>
              <p className="text-sm text-text-secondary">
                Sales, orders, revenue & commission for your store only
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {chartTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRange(tab.id)}
                  className={`min-h-11 rounded-lg px-3 text-xs font-medium ${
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
            data={salesSeries}
            series={[
              { key: 'sales', label: 'Sales', color: '#2F5D50' },
              { key: 'orders', label: 'Orders', color: '#4B5563' },
              { key: 'revenue', label: 'Revenue', color: '#B68C3A' },
              { key: 'commission', label: 'Commission', color: '#D9C7A3' },
            ]}
          />
        </Card>

        <Card className="p-4 sm:p-5" hover={false}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-2xl">Wallet snapshot</h3>
              <p className="text-sm text-text-secondary">
                Ledger-backed balances
              </p>
            </div>
            <Star className="h-5 w-5 text-accent" />
          </div>
          <ul className="space-y-3">
            {[
              ['Gross sales', wallet.grossSales || 0],
              ['Platform commission', wallet.commission || 0],
              ['Refunds', wallet.refunds || 0],
              ['Available balance', wallet.availableBalance || 0],
              ['Pending balance', wallet.pendingBalance || 0],
              ['Paid out', wallet.paidAmount || 0],
            ].map(([label, value]) => (
              <li
                key={label}
                className="flex items-center justify-between gap-3 rounded-lg border border-secondary/40 bg-background/60 px-3 py-3"
              >
                <span className="text-sm text-text-secondary">{label}</span>
                <span className="text-sm font-semibold text-primary">
                  {formatINR(value)}
                </span>
              </li>
            ))}
          </ul>
          <Button to="/vendor/payouts" className="mt-4 w-full" size="sm">
            Request payout
          </Button>
        </Card>
      </div>

      <div>
        <h3 className="mb-3 font-heading text-2xl">Monthly sales</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {monthlySales.map((row) => (
            <Card key={row.month} className="p-3" hover={false}>
              <p className="text-xs text-text-secondary">{row.month}</p>
              <p className="mt-1 font-heading text-xl text-primary">
                {formatINR(row.sales)}
              </p>
              <p className="mt-1 text-xs text-text-secondary">
                {row.orders} orders · {formatINR(row.commission)} commission
              </p>
            </Card>
          ))}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="font-heading text-2xl">Recent orders</h3>
            <Button to="/vendor/orders" variant="outline" size="sm">
              View all
            </Button>
          </div>
          <AdminTable
            rows={recentOrders}
            columns={[
              {
                key: 'id',
                label: 'Order ID',
                render: (r) => (
                  <Link
                    to={`/vendor/orders/${r.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {r.order_number || r.id?.slice(0, 8)}
                  </Link>
                ),
              },
              { key: 'customer', label: 'Customer' },
              {
                key: 'earnings',
                label: 'Earnings',
                render: (r) => formatINR(r.earnings),
              },
              {
                key: 'status',
                label: 'Status',
                render: (r) => <StatusBadge status={r.status} />,
              },
              { key: 'date', label: 'Date' },
            ]}
            renderMobile={(r) => (
              <Card className="p-3" hover={false}>
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={`/vendor/orders/${r.id}`}
                    className="font-medium text-primary"
                  >
                    {r.order_number || r.id?.slice(0, 8)}
                  </Link>
                  <StatusBadge status={r.status} />
                </div>
                <p className="mt-1 text-sm text-text-secondary">
                  {r.customer} · {r.country}
                </p>
                <p className="mt-1 text-sm">{r.products}</p>
                <p className="mt-1 text-sm font-medium text-primary">
                  {formatINR(r.earnings)}
                </p>
              </Card>
            )}
          />
        </div>

        <div className="space-y-4">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-heading text-2xl">Top products</h3>
              <Button to="/vendor/analytics" variant="outline" size="sm">
                Analytics
              </Button>
            </div>
            <AdminTable
              rows={topProducts}
              columns={[
                { key: 'name', label: 'Product' },
                { key: 'sold', label: 'Sold' },
                {
                  key: 'revenue',
                  label: 'Revenue',
                  render: (r) => formatINR(r.revenue),
                },
                { key: 'stock', label: 'Stock' },
              ]}
              renderMobile={(r) => (
                <Card className="p-3" hover={false}>
                  <div className="flex items-start gap-2">
                    <Package className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div>
                      <p className="font-medium text-text-primary">{r.name}</p>
                      <p className="mt-1 text-sm text-text-secondary">
                        {r.sold} sold · {formatINR(r.revenue)}
                      </p>
                      <p className="mt-1 text-xs text-text-secondary">
                        Stock: {r.stock}
                      </p>
                    </div>
                  </div>
                </Card>
              )}
            />
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-heading text-2xl">Low stock</h3>
              <Button to="/vendor/inventory" variant="outline" size="sm">
                Inventory
              </Button>
            </div>
            <div className="space-y-2">
              {lowStock.map((item) => (
                <Card key={item.id} className="p-3" hover={false}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2">
                      <AlertTriangle
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          item.status === 'OUT OF STOCK'
                            ? 'text-error'
                            : 'text-accent'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-text-primary">
                          {item.name}
                        </p>
                        <p className="text-xs text-text-secondary">{item.sku}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <StatusBadge status={item.status} />
                      <p className="mt-1 text-xs text-text-secondary">
                        {item.stock} / thr {item.threshold}
                      </p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Dashboard
