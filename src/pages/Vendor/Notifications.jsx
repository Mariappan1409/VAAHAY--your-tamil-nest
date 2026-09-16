import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { Card, Badge } from '../../components/ui'
import { EmptyState, LoadingSpinner } from '../../components/common'
import { getNotifications, markNotificationRead } from '../../services/vendorService'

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

  if (loading) {
    return <LoadingSpinner className="min-h-[40vh]" label="Loading notifications" />
  }

  if (!items.length) {
    return (
      <EmptyState
        icon={Bell}
        title="No notifications"
        description="Orders, stock alerts, product approvals, and payouts appear here."
      />
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-heading text-2xl">Notifications</h2>
        <p className="text-sm text-text-secondary">
          {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
        </p>
      </div>
      <div className="space-y-3">
        {items.map((item) => (
          <Card
            key={item.id}
            className="cursor-pointer p-4"
            hover={false}
            onClick={() => !item.read && handleRead(item.id)}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.12em] text-accent">{item.type}</p>
                <h3 className="mt-1 font-heading text-xl">{item.title}</h3>
                <p className="mt-1 text-sm text-text-secondary">{item.message}</p>
                <p className="mt-2 text-xs text-text-secondary">
                  {new Date(item.created_at).toLocaleString()}
                </p>
              </div>
              {!item.read && <Badge variant="accent">New</Badge>}
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}

export default Notifications
