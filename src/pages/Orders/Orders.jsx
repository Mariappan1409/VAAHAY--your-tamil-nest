import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Package } from 'lucide-react'
import { PageWrapper } from '../../components/layout'
import { EmptyState, LoadingSpinner } from '../../components/common'
import { Badge, Card } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { getOrders } from '../../services/orderService'

function Orders() {
  const { user } = useAuth()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getOrders(user.id).then((data) => {
      setOrders(data)
      setLoading(false)
    })
  }, [user.id])

  return (
    <PageWrapper
      title="Order history"
      description="Review past orders and open tracking details."
    >
      {loading ? (
        <LoadingSpinner label="Loading orders" />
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
                <div>
                  <h2 className="font-heading text-xl text-text-primary">
                    {order.id}
                  </h2>
                  <p className="mt-1 text-sm text-text-secondary">
                    {new Date(order.createdAt).toLocaleString()} ·{' '}
                    {order.items.length} item(s)
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant="secondary">{order.status}</Badge>
                  <p className="font-medium text-primary">
                    ${order.total.toFixed(2)}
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
