import { useState, useEffect } from 'react'
import { useAuth } from '../../context/AuthContext'
import {
  getAdminOrders,
  updateOrderItemStatus,
} from '../../services/adminService'
import {
  Button,
  Card,
  Input,
  Select,
} from '../../components/ui'
import {
  AdminTable,
  StatusBadge,
  LoadingSpinner,
} from '../../components/common'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'PLACED', label: 'Placed' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'PACKED', label: 'Packed' },
  { value: 'SHIPPED', label: 'Shipped' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'REFUNDED', label: 'Refunded' },
]

const NEXT = {
  PLACED: 'CONFIRMED',
  CONFIRMED: 'PROCESSING',
  PROCESSING: 'PACKED',
  PACKED: 'SHIPPED',
  SHIPPED: 'DELIVERED',
}

function AdminOrders() {
  const { user } = useAuth()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const data = await getAdminOrders({ search: filter, status: statusFilter })
      setOrders(data.items || data || [])
    } catch {
      setOrders([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!user) return
    load()
  }, [user, filter, statusFilter])

  async function handleItemAdvance(order, item) {
    const next = NEXT[item.status || 'PLACED']
    if (!next || !item.can_process) return
    setActionLoading(true)
    try {
      await updateOrderItemStatus(order.id, item.id, next)
      await load()
      setSelectedOrder((prev) => {
        if (!prev || prev.id !== order.id) return prev
        const updated = (orders.find((o) => o.id === order.id) || prev)
        return updated
      })
      // refresh selected from latest list after load
      const refreshed = await getAdminOrders({ search: filter, status: statusFilter })
      const hit = (refreshed.items || []).find((o) => o.id === order.id)
      if (hit) setSelectedOrder(hit)
    } catch (err) {
      alert(err.message || 'Failed to update item')
    } finally {
      setActionLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner label="Loading orders" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap gap-3 p-4" hover={false}>
        <Input
          placeholder="Search order number…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="w-64"
        />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          containerClassName="w-48"
        >
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value || 'all'} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </Card>

      <AdminTable
        rows={orders.map((o) => ({
          id: o.id,
          orderNumber: o.order_number,
          customer: o.customer?.full_name || o.customer?.phone || '—',
          customerEmail: o.customer?.phone || '',
          vendor: o.vendor?.store_name || (o.vendors || []).join(', ') || '—',
          amount: o.total,
          status: o.status,
          paymentMethod: o.payment_method,
          paymentStatus: o.payment_status,
          date: new Date(o.created_at).toLocaleDateString('en-IN'),
          items: o.order_items?.length || 0,
          raw: o,
          subtotal: o.subtotal,
          shipping: o.shipping,
          commission: o.commission_amount,
          vendorEarnings: o.vendor_earnings,
          platformEarnings: o.platform_earnings,
        }))}
        columns={[
          {
            key: 'orderNumber',
            label: 'Order #',
            render: (r) => (
              <button
                type="button"
                onClick={() => setSelectedOrder(r.raw)}
                className="font-medium text-primary hover:underline"
              >
                {r.orderNumber || r.id?.slice(0, 8)}
              </button>
            ),
          },
          { key: 'customer', label: 'Customer' },
          {
            key: 'amount',
            label: 'Amount',
            render: (r) => `₹${Number(r.amount).toLocaleString('en-IN')}`,
          },
          { key: 'vendor', label: 'Vendor / Owner' },
          { key: 'items', label: 'Items' },
          {
            key: 'paymentStatus',
            label: 'Payment',
            render: (r) => <StatusBadge status={r.paymentStatus || 'PENDING'} />,
          },
          {
            key: 'status',
            label: 'Order status',
            render: (r) => <StatusBadge status={r.status} />,
          },
          { key: 'date', label: 'Date' },
        ]}
        renderMobile={(r) => (
          <Card className="p-3" hover={false}>
            <button
              type="button"
              onClick={() => setSelectedOrder(r.raw)}
              className="font-medium text-primary"
            >
              {r.orderNumber || r.id?.slice(0, 8)}
            </button>
            <p className="mt-1 text-sm text-text-secondary">
              {r.customer} · {r.date} · {r.items} item(s)
            </p>
            <p className="mt-1 text-sm font-medium">
              ₹{Number(r.amount).toLocaleString('en-IN')}
            </p>
          </Card>
        )}
      />

      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-text-primary/40 p-4 sm:items-center">
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            onClick={() => setSelectedOrder(null)}
          />
          <Card className="relative z-10 w-full max-w-lg max-h-[80vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-heading text-xl">
                  Order {selectedOrder.order_number || selectedOrder.id?.slice(0, 8)}
                </h3>
                <p className="text-xs text-text-secondary">
                  {selectedOrder.customer?.full_name || '—'} ·{' '}
                  <StatusBadge status={selectedOrder.status} />
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="text-text-secondary hover:text-text-primary"
              >
                ✕
              </button>
            </div>

            <ul className="mt-4 space-y-3 text-sm">
              {(selectedOrder.order_items || []).map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-secondary/40 px-3 py-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{item.product_name}</p>
                      <p className="text-xs text-text-secondary">
                        Owner:{' '}
                        {item.is_platform_owned
                          ? 'VAAHAY'
                          : item.vendors?.store_name || item.vendor?.store_name || 'Vendor'}{' '}
                        · Qty {item.quantity} · ₹
                        {Number(item.subtotal).toLocaleString('en-IN')}
                      </p>
                      <div className="mt-1">
                        <StatusBadge status={item.status || 'PLACED'} />
                      </div>
                    </div>
                    {item.can_process && NEXT[item.status || 'PLACED'] ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={actionLoading}
                        onClick={() => handleItemAdvance(selectedOrder, item)}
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
          </Card>
        </div>
      )}
    </div>
  )
}

export default AdminOrders
