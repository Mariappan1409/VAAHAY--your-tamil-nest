import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageWrapper } from '../../components/layout'
import { LoadingSpinner } from '../../components/common'
import { Badge, Button, Card } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { getOrderById } from '../../services/orderService'

function OrderTracking() {
  const { orderId } = useParams()
  const { isAuthenticated } = useAuth()
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!isAuthenticated || !orderId) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    getOrderById(orderId)
      .then((data) => {
        if (!active) return
        setOrder(data)
      })
      .catch(() => {
        if (!active) return
        setOrder(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [isAuthenticated, orderId])

  if (loading) {
    return (
      <PageWrapper>
        <LoadingSpinner label="Loading order" />
      </PageWrapper>
    )
  }

  if (!order) {
    return (
      <PageWrapper title="Order not found" narrow>
        <Button to="/orders">Back to orders</Button>
      </PageWrapper>
    )
  }

  return (
    <PageWrapper
      title="Order tracking"
      description={`Tracking details for ${order.order_number || order.id?.slice(0, 8)}`}
    >
      <div className="mb-4">
        <Link to="/orders" className="text-sm text-primary hover:underline">
          Back to order history
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-heading text-2xl">Shipment progress</h2>
            <Badge variant="accent">{order.status}</Badge>
          </div>
          <p className="mt-2 text-sm text-text-secondary">
            Payment: {order.payment_status || '—'}
          </p>
          <ol className="mt-6 space-y-4">
            {(order.trackingSteps || []).map((step) => (
              <li key={step.label} className="flex gap-3">
                <span
                  className={`mt-1 h-3 w-3 rounded-full ${
                    step.completed ? 'bg-success' : 'bg-secondary'
                  }`}
                />
                <div>
                  <p className="text-sm font-medium text-text-primary">{step.label}</p>
                  <p className="text-xs text-text-secondary">
                    {step.at ? new Date(step.at).toLocaleString() : 'Pending'}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <Card>
          <h2 className="font-heading text-2xl">Order summary</h2>
          <div className="mt-4 space-y-3">
            {(order.items || []).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2 text-text-secondary">
                  {item.image ? (
                    <img src={item.image} alt="" className="h-10 w-10 rounded object-cover" />
                  ) : null}
                  <span className="truncate">
                    {item.name} × {item.quantity}
                    {item.status ? (
                      <span className="block text-xs">{item.status}</span>
                    ) : null}
                    {item.vendor ? (
                      <span className="block text-xs">Sold by {item.vendor}</span>
                    ) : null}
                  </span>
                </span>
                <span>
                  ₹{(Number(item.price) * Number(item.quantity)).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 border-t border-secondary/40 pt-4 text-sm">
            <p>
              <span className="font-medium text-text-primary">Ship to:</span>{' '}
              {order.address?.line1}, {order.address?.city}
            </p>
            <p className="mt-2 font-medium text-primary">
              Total: ₹{Number(order.total || 0).toLocaleString('en-IN')}
            </p>
          </div>
        </Card>
      </div>
    </PageWrapper>
  )
}

export default OrderTracking
