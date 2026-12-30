import { useEffect, useState } from 'react'
import { Card } from '../../components/ui'
import { AdminTable, LoadingSpinner, SimpleChart, StatCard } from '../../components/common'
import { formatINR, getAdminAnalytics } from '../../services/adminService'

function Analytics() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getAdminAnalytics('30d')
      .then((result) => {
        if (active) setData(result)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load analytics')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  if (loading) return <LoadingSpinner label="Loading analytics" />

  const vendors = [...(data?.vendors || [])].sort((a, b) => (b.totalSales || 0) - (a.totalSales || 0))

  return (
    <div className="space-y-6">
      {error ? <p className="text-sm text-error">{error}</p> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Sales" value={formatINR(data?.totalSales || 0)} />
        <StatCard label="Orders" value={data?.totalOrders || 0} />
        <StatCard label="Vendors" value={vendors.length} />
      </div>

      <Card className="p-4 sm:p-5" hover={false}>
        <h2 className="font-heading text-2xl">Sales over time</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Gross sales and order volume from recorded orders
        </p>
        <div className="mt-4">
          {(data?.series || []).length === 0 ? (
            <p className="py-8 text-center text-sm text-text-secondary">No sales yet.</p>
          ) : (
            <SimpleChart
              data={data.series}
              series={[
                { key: 'gross', label: 'Sales', color: '#2F5D50' },
                { key: 'orders', label: 'Orders', color: '#B68C3A' },
              ]}
            />
          )}
        </div>
      </Card>

      <div>
        <h2 className="mb-3 font-heading text-2xl">Vendors</h2>
        <AdminTable
          rows={vendors}
          emptyMessage="No vendors registered yet."
          columns={[
            { key: 'store_name', label: 'Vendor' },
            { key: 'status', label: 'Status' },
            { key: 'totalSales', label: 'Sales', render: (r) => formatINR(r.totalSales || 0) },
            { key: 'orderCount', label: 'Orders', render: (r) => r.orderCount || 0 },
          ]}
        />
      </div>
    </div>
  )
}

export default Analytics
