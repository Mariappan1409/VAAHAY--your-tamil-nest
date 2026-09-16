import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Package } from 'lucide-react'
import { PageWrapper } from '../../components/layout'
import { EmptyState, LoadingSpinner } from '../../components/common'
import { Badge, Card } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { getOrders } from '../../services/orderService'

function Orders() {
  const { user, isAuthenticated } = useAuth()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    setError('')
    getOrders()
      .then((data) => {
        if (!active) return
        setOrders(Array.isArray(data) ? data : [])
      })
      .catch((err) => {
        if (!active) return
        setError(err.message || 'Failed to load orders')
        setOrders([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [isAuthenticated, user?.id])

  return (
    <PageWrapper title="Order history" description="Review past orders and open tracking details.">
      {loading ? (
        <LoadingSpinner label="Loading orders" />
      ) : error ? (
        <EmptyState
          icon={Package}
          title="Could not load orders"
          description={error}
          actionLabel="Try shop"
          actionTo="/shop"
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No orders yet"
          description="Once you checkout, your orders will appear here."
          actionLabel="Start shopping"
          actionTo="/shop"
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <Link key={order.id} to={`/orders/${order.id}`}>
              <Card className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <h2 className="font-heading text-xl text-text-primary">
                    {order.order_number || order.id?.slice(0, 8)}
                  </h2>
                  <p className="mt-1 text-sm text-text-secondary">
                    {order.createdAt
                      ? new Date(order.createdAt).toLocaleString()
                      : '—'}{' '}
                    · {(order.items || []).length} item(s)
                    {order.payment_status ? ` · ${order.payment_status}` : ''}
                  </p>
                  {(order.items || []).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(order.items || []).slice(0, 3).map((item) => (
                        <div key={item.id} className="flex items-center gap-2 text-xs text-text-secondary">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt=""
                              className="h-8 w-8 rounded object-cover"
                            />
                          ) : null}
                          <span className="truncate">
                            {item.name} × {item.quantity}
                            {item.status ? ` · ${item.status}` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant="secondary">{order.status}</Badge>
                  <p className="font-medium text-primary">
                    ₹{Number(order.total || 0).toLocaleString('en-IN')}
                  </p>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </PageWrapper>
  )
}

export default Orders
