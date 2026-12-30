import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button, Card, Select } from '../../components/ui'
import {
  AdminTable,
  LoadingSpinner,
  StatusBadge,
  EmptyState,
} from '../../components/common'
import {
  getOrders,
  getOrder,
  updateOrderItemStatus,
  formatINR,
} from '../../services/vendorService'

const NEXT = {
  PLACED: 'CONFIRMED',
  CONFIRMED: 'PROCESSING',
  PROCESSING: 'PACKED',
  PACKED: 'SHIPPED',
  SHIPPED: 'DELIVERED',
}

function itemStatus(item) {
  return item.status || 'PLACED'
}

function VendorOrders() {
  const { orderId } = useParams()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState(null)
  const [detail, setDetail] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const result = await getOrders({ status: status || undefined, limit: 50 })
      setOrders(result.items || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [status])

  useEffect(() => {
    if (!orderId) return
    openDetail(orderId)
  }, [orderId])

  async function openDetail(orderId) {
    setSelected(orderId)
    setDetail(null)
    try {
      const data = await getOrder(orderId)
      setDetail(data)
    } catch (err) {
      setError(err.message)
    }
  }

  async function advanceItem(orderId, item) {
    const next = NEXT[itemStatus(item)]
    if (!next) return
    setBusy(true)
    try {
      await updateOrderItemStatus(orderId, item.id, next)
      await load()
      if (selected === orderId) await openDetail(orderId)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingSpinner className="min-h-[40vh]" label="Loading orders" />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-heading text-2xl">Orders</h2>
          <p className="text-sm text-text-secondary">
            Only your products from multi-vendor orders are shown.
          </p>
        </div>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          containerClassName="w-48"
        >
          <option value="">All statuses</option>
          {Object.keys(NEXT).concat('DELIVERED', 'CANCELLED').map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      </div>

      {error && (
        <p className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">{error}</p>
      )}

      {!orders.length ? (
        <EmptyState title="No orders yet" description="When customers buy your products, orders appear here." />
      ) : (
        <AdminTable
          rows={orders}
          columns={[
            {
              key: 'order_number',
              label: 'Order',
              render: (r) => (
                <button
                  type="button"
                  className="font-medium text-primary hover:underline"
                  onClick={() => openDetail(r.id)}
                >
                  {r.order_number || r.id.slice(0, 8)}
                </button>
              ),
            },
            {
              key: 'total',
              label: 'Your total',
              render: (r) => formatINR(r.display_total ?? r.vendor_subtotal ?? r.total),
            },
            {
              key: 'payment_status',
              label: 'Payment',
              render: (r) => <StatusBadge status={r.payment_status} />,
            },
            {
              key: 'status',
              label: 'Your item status',
              render: (r) => (
                <StatusBadge status={itemStatus((r.items || [])[0] || { status: r.status })} />
              ),
            },
            {
              key: 'created_at',
              label: 'Date',
              render: (r) => (r.created_at || '').slice(0, 10),
            },
            {
              key: 'actions',
              label: 'Action',
              render: (r) => {
                const first = (r.items || []).find((i) => NEXT[itemStatus(i)])
                if (!first) return '—'
                return (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => advanceItem(r.id, first)}
                  >
                    Mark {NEXT[itemStatus(first)]}
                  </Button>
                )
              },
            },
          ]}
        />
      )}

      {detail && (
        <Card className="space-y-3 p-4" hover={false}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-heading text-xl">{detail.order_number || detail.id}</h3>
            <Button size="sm" variant="ghost" onClick={() => setDetail(null)}>
              Close
            </Button>
          </div>
          <p className="text-sm text-text-secondary">
            Payment: {detail.payment_status}
          </p>
          <ul className="space-y-2 text-sm">
            {(detail.items || []).filter(Boolean).map((item) => (
              <li key={item.id} className="rounded-lg border border-secondary/40 px-3 py-2">
                <div className="flex items-center gap-3">
                  {item.product_image || item.image ? (
                    <img
                      src={item.product_image || item.image}
                      alt=""
                      className="h-12 w-12 rounded-md object-cover"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-md bg-secondary/40" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {item.product_name || item.name || item.products?.name}
                    </p>
                    <p className="text-xs text-text-secondary">
                      Qty {item.quantity} · {formatINR(item.unit_price || item.price)} each
                    </p>
                    <div className="mt-1">
                      <StatusBadge status={itemStatus(item)} />
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="font-medium">{formatINR(item.subtotal)}</span>
                    {NEXT[itemStatus(item)] && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => advanceItem(detail.id, item)}
                      >
                        Mark {NEXT[itemStatus(item)]}
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

export default VendorOrders
