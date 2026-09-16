import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { PageWrapper } from '../../components/layout'
import { EmptyState, LoadingSpinner } from '../../components/common'
import { Badge, Card } from '../../components/ui'
import {
  getNotifications,
  markNotificationRead,
} from '../../services/orderService'

function Notifications() {
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      const result = await getNotifications()
      setItems(result.items || [])
      setUnreadCount(result.unreadCount || 0)
    } catch {
      setItems([])
      setUnreadCount(0)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function handleRead(id) {
    try {
      await markNotificationRead(id)
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
      setUnreadCount((c) => Math.max(0, c - 1))
    } catch {
      /* ignore */
    }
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
          {unreadCount > 0 && (
            <p className="text-sm text-text-secondary">{unreadCount} unread</p>
          )}
          {items.map((item) => (
            <Card
              key={item.id}
              className="cursor-pointer"
              onClick={() => !item.read && handleRead(item.id)}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-heading text-xl text-text-primary">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-sm text-text-secondary">{item.message}</p>
                  <p className="mt-2 text-xs text-text-secondary">
                    {new Date(item.created_at || item.createdAt).toLocaleString()}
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
