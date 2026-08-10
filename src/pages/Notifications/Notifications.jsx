import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { PageWrapper } from '../../components/layout'
import { EmptyState, LoadingSpinner } from '../../components/common'
import { Badge, Card } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import {
  getNotifications,
  markNotificationRead,
} from '../../services/orderService'

function Notifications() {
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getNotifications(user.id).then((data) => {
      setItems(data)
      setLoading(false)
    })
  }, [user.id])

  async function handleRead(id) {
    const next = await markNotificationRead(user.id, id)
    setItems(next)
  }

  return (
    <PageWrapper
      title="Notifications"
      description="Order updates and account messages appear here."
    >
      {loading ? (
        <LoadingSpinner label="Loading notifications" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You're all caught up"
          description="Place an order to see confirmation notifications."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card
              key={item.id}
              className="cursor-pointer"
              onClick={() => handleRead(item.id)}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-heading text-xl text-text-primary">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-sm text-text-secondary">{item.message}</p>
                  <p className="mt-2 text-xs text-text-secondary">
                    {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>
                {!item.read && <Badge variant="accent">New</Badge>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </PageWrapper>
  )
}

export default Notifications
