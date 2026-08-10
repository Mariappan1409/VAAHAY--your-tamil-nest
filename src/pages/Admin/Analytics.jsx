import { Card } from '../../components/ui'
import { AdminTable, SimpleChart, StatCard } from '../../components/common'
import {
  adminKpis,
  countryStats,
  formatINR,
  products,
  salesSeries,
  vendors,
} from '../../data/admin'

function Analytics() {
  const topVendors = [...vendors]
    .filter((v) => v.status === 'approved')
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 5)

  const topProducts = [...products]
    .filter((p) => p.status === 'published')
    .sort((a, b) => b.price * b.stock - a.price * a.stock)
    .slice(0, 5)

  const maxCountrySales = Math.max(...countryStats.map((c) => c.sales))

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {adminKpis.slice(0, 6).map((kpi) => (
          <StatCard
            key={kpi.id}
            label={kpi.label}
            value={kpi.value}
            change={kpi.change}
          />
        ))}
      </div>

      <Card className="p-4 sm:p-5" hover={false}>
        <h2 className="font-heading text-2xl">Sales over time</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Gross sales, commission, vendor earnings, and order volume
        </p>
        <div className="mt-4">
          <SimpleChart
            data={salesSeries['6m']}
            series={[
              { key: 'gross', label: 'Sales', color: '#2F5D50' },
              { key: 'commission', label: 'Commission', color: '#B68C3A' },
              { key: 'orders', label: 'Orders', color: '#4B5563' },
            ]}
          />
        </div>
      </Card>

      <div>
        <h2 className="mb-3 font-heading text-2xl">Country analytics</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {countryStats.map((c) => (
            <Card key={c.country} className="p-4" hover={false}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-xl">{c.country}</h3>
                <span className="text-sm font-semibold text-primary">
                  {formatINR(c.sales)}
                </span>
              </div>
              <p className="mt-1 text-xs text-text-secondary">
                {c.orders} orders · {c.customers} customers
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-background">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${(c.sales / maxCountrySales) * 100}%` }}
                />
              </div>
            </Card>
          ))}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div>
          <h2 className="mb-3 font-heading text-2xl">Top vendors</h2>
          <AdminTable
            rows={topVendors}
            columns={[
              { key: 'store', label: 'Vendor' },
              { key: 'sales', label: 'Sales', render: (r) => formatINR(r.sales) },
              { key: 'orders', label: 'Orders' },
              { key: 'products', label: 'Products' },
              { key: 'rating', label: 'Rating' },
              { key: 'commission', label: 'Commission', render: (r) => formatINR(r.commission) },
            ]}
          />
        </div>
        <div>
          <h2 className="mb-3 font-heading text-2xl">Top products</h2>
          <AdminTable
            rows={topProducts}
            columns={[
              { key: 'name', label: 'Product' },
              { key: 'vendor', label: 'Vendor' },
              { key: 'price', label: 'Price', render: (r) => formatINR(r.price) },
              { key: 'stock', label: 'Stock' },
              { key: 'rating', label: 'Rating' },
            ]}
          />
        </div>
      </div>
    </div>
  )
}

export default Analytics
