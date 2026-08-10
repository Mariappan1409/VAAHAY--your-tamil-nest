import { Link, useParams } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import { StatusBadge } from '../../components/common'
import { formatINR, orders } from '../../data/admin'

function OrderDetail() {
  const { orderId } = useParams()
  const order = orders.find((o) => o.id === orderId)

  if (!order) {
    return (
      <Card className="p-6" hover={false}>
        Order not found.
        <Button to="/admin/orders" className="mt-4" variant="outline">
          Back
        </Button>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/admin/orders" className="text-sm text-primary hover:underline">
            ← Orders
          </Link>
          <h2 className="mt-1 font-heading text-3xl">{order.id}</h2>
          <p className="text-sm text-text-secondary">{order.date}</p>
        </div>
        <div className="flex gap-2">
          <StatusBadge status={order.payment} />
          <StatusBadge status={order.status} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="space-y-2 p-5 lg:col-span-1" hover={false}>
          <h3 className="font-heading text-xl">Customer</h3>
          <p className="font-medium">{order.customer}</p>
          <p className="text-sm text-text-secondary">{order.customerEmail}</p>
          <p className="text-sm text-text-secondary">{order.address}</p>
          <p className="text-sm text-text-secondary">Country: {order.country}</p>
        </Card>

        <Card className="space-y-2 p-5 lg:col-span-1" hover={false}>
          <h3 className="font-heading text-xl">Vendor</h3>
          <p className="font-medium">{order.vendor}</p>
          <Button to={`/admin/vendors/${order.vendorId}`} size="sm" variant="outline" className="mt-2">
            View vendor
          </Button>
        </Card>

        <Card className="space-y-2 p-5" hover={false}>
          <h3 className="font-heading text-xl">Marketplace split</h3>
          <Row label="Customer paid" value={formatINR(order.amount)} />
          <Row label="Vendor amount" value={formatINR(order.vendorAmount)} />
          <Row label={`VAAHAY commission (${order.commissionPct}%)`} value={formatINR(order.commission)} />
          <Row label="Tax" value={formatINR(order.tax)} />
          <Row label="Shipping" value={formatINR(order.shipping)} />
          <Row label="Discount" value={formatINR(order.discount)} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5" hover={false}>
          <h3 className="font-heading text-xl">Items</h3>
          <ul className="mt-3 space-y-2">
            {order.items.map((item) => (
              <li
                key={item.name}
                className="flex justify-between gap-3 rounded-lg bg-background px-3 py-2 text-sm"
              >
                <span>
                  {item.name} × {item.qty}
                </span>
                <span className="font-medium">{formatINR(item.price * item.qty)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-1 border-t border-secondary/40 pt-3 text-sm">
            <Row label="Subtotal" value={formatINR(order.subtotal)} />
            <Row label="Total" value={formatINR(order.amount)} />
          </div>
        </Card>

        <Card className="p-5" hover={false}>
          <h3 className="font-heading text-xl">Timeline</h3>
          <ol className="mt-4 space-y-3">
            {order.timeline.map((step) => (
              <li key={step.label} className="flex gap-3">
                <span
                  className={`mt-1 h-3 w-3 rounded-full ${
                    step.done ? 'bg-success' : 'bg-secondary'
                  }`}
                />
                <div>
                  <p className="text-sm font-medium">{step.label}</p>
                  <p className="text-xs text-text-secondary">
                    {step.at || 'Pending'}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-text-secondary">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
}

export default OrderDetail
