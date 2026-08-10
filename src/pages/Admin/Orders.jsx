import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Input } from '../../components/ui'
import { AdminTable, StatusBadge } from '../../components/common'
import { formatINR, orders as orderData } from '../../data/admin'

function Orders() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [payment, setPayment] = useState('all')

  const filtered = useMemo(() => {
    return orderData.filter((o) => {
      const q = query.toLowerCase()
      const matchQ =
        !q ||
        o.id.toLowerCase().includes(q) ||
        o.customer.toLowerCase().includes(q) ||
        o.vendor.toLowerCase().includes(q)
      const matchS = status === 'all' || o.status === status
      const matchP = payment === 'all' || o.payment === payment
      return matchQ && matchS && matchP
    })
  }, [query, status, payment])

  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 md:grid-cols-4" hover={false}>
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search order, customer, vendor"
          containerClassName="md:col-span-2"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
        >
          <option value="all">All order statuses</option>
          {['Pending', 'Processing', 'Shipped', 'Delivered', 'Refunded'].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={payment}
          onChange={(e) => setPayment(e.target.value)}
          className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
        >
          <option value="all">All payments</option>
          <option value="Paid">Paid</option>
          <option value="Pending">Pending</option>
          <option value="Refunded">Refunded</option>
        </select>
      </Card>

      <AdminTable
        rows={filtered}
        emptyMessage="No orders match your filters."
        columns={[
          {
            key: 'id',
            label: 'Order ID',
            render: (r) => (
              <Link to={`/admin/orders/${r.id}`} className="font-medium text-primary hover:underline">
                {r.id}
              </Link>
            ),
          },
          { key: 'customer', label: 'Customer' },
          { key: 'vendor', label: 'Vendor' },
          { key: 'productsCount', label: 'Items' },
          { key: 'amount', label: 'Total', render: (r) => formatINR(r.amount) },
          { key: 'payment', label: 'Payment', render: (r) => <StatusBadge status={r.payment} /> },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'date', label: 'Date' },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <Button to={`/admin/orders/${r.id}`} size="sm" variant="outline">
                View
              </Button>
            ),
          },
        ]}
        renderMobile={(r) => (
          <Card className="p-3" hover={false}>
            <div className="flex justify-between gap-2">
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
  )
}

export default Orders
