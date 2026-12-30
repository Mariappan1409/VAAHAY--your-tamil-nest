import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button, Card } from '../../components/ui'
import { LoadingSpinner, StatusBadge } from '../../components/common'
import { formatINR, getAdminOrderById, updateOrderItemStatus } from '../../services/adminService'

const NEXT = {
  PLACED: 'CONFIRMED',
  CONFIRMED: 'PROCESSING',
  PROCESSING: 'PACKED',
  PACKED: 'SHIPPED',
  SHIPPED: 'DELIVERED',
}

function OrderDetail() {
  const { orderId } = useParams()
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function refresh() {
    const data = await getAdminOrderById(orderId)
    setOrder(data)
  }

  useEffect(() => {
    let active = true
    getAdminOrderById(orderId)
      .then((data) => {
        if (active) setOrder(data)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Order not found')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [orderId])

  async function handleAdvance(item) {
    const next = NEXT[item.status || 'PLACED']
    if (!next || !item.can_process) return
    setBusy(true)
    setError('')
    try {
      await updateOrderItemStatus(order.id, item.id, next)
      await refresh()
    } catch (err) {
      setError(err.message || 'Failed to update item status')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingSpinner label="Loading order" />

  if (!order) {
    return (
      <Card className="p-6" hover={false}>
        {error || 'Order not found.'}
        <Button to="/admin/orders" className="mt-4" variant="outline">
          Back
        </Button>
      </Card>
    )
  }

  const items = order.order_items || []
  const payment = order.payments?.[0]
  const uniqueVendors = Array.from(
    new Map(
      items
        .filter((item) => item.vendor_id)
        .map((item) => [
          item.vendor_id,
          item.vendors?.store_name || item.vendor?.store_name || 'Vendor',
        ]),
    ).entries(),
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/admin/orders" className="text-sm text-primary hover:underline">
            ← Orders
          </Link>
          <h2 className="mt-1 font-heading text-3xl">{order.order_number || order.id}</h2>
          <p className="text-sm text-text-secondary">
            {order.created_at ? new Date(order.created_at).toLocaleString('en-IN') : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <StatusBadge status={order.payment_status || payment?.status || 'PENDING'} />
          <StatusBadge status={order.status} />
        </div>
      </div>

      {error ? <p className="text-sm text-error">{error}</p> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="space-y-2 p-5 lg:col-span-1" hover={false}>
          <h3 className="font-heading text-xl">Customer</h3>
          <p className="text-sm font-medium text-text-primary">
            {order.customer?.full_name || order.shipping_address?.full_name || 'Customer'}
          </p>
          {order.customer?.email ? (
            <p className="text-xs text-text-secondary">{order.customer.email}</p>
          ) : null}
          {order.customer?.phone || order.shipping_address?.phone ? (
            <p className="text-xs text-text-secondary">
              {order.customer?.phone || order.shipping_address?.phone}
            </p>
          ) : null}
        </Card>

        <Card className="space-y-2 p-5 lg:col-span-1" hover={false}>
          <h3 className="font-heading text-xl">Vendors on this order</h3>
          {uniqueVendors.length === 0 ? (
            <p className="text-sm text-text-secondary">No vendor items.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {uniqueVendors.map(([id, name]) => (
                <Button key={id} to={`/admin/vendors/${id}`} size="sm" variant="outline">
                  {name}
                </Button>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-2 p-5" hover={false}>
          <h3 className="font-heading text-xl">Payment</h3>
          <Row label="Customer paid" value={formatINR(order.total || 0)} />
          <Row label="Subtotal" value={formatINR(order.subtotal || 0)} />
          <Row label="Tax" value={formatINR(order.tax || 0)} />
          <Row label="Shipping" value={formatINR(order.shipping || 0)} />
          <Row label="Discount" value={formatINR(order.discount || 0)} />
          <Row label="Method" value={payment?.method || order.payment_method || '—'} />
        </Card>
      </div>

      <Card className="p-5" hover={false}>
        <h3 className="font-heading text-xl">Items</h3>
        {items.length === 0 ? (
          <p className="mt-3 text-sm text-text-secondary">No items on this order.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-background px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-medium">
                    {item.product_name || 'Product'} × {item.quantity}
                  </span>
                  <span className="ml-2 text-xs text-text-secondary">
                    Owner:{' '}
                    {item.is_platform_owned
                      ? 'VAAHAY'
                      : item.vendors?.store_name || item.vendor?.store_name || 'Vendor'}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={item.status || 'PLACED'} />
                  <span className="font-medium">{formatINR(item.subtotal || item.unit_price || 0)}</span>
                  {item.can_process && NEXT[item.status || 'PLACED'] ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => handleAdvance(item)}
                    >
                      Mark {NEXT[item.status || 'PLACED']}
                    </Button>
                  ) : (
                    <span className="text-xs text-text-secondary">View only</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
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
