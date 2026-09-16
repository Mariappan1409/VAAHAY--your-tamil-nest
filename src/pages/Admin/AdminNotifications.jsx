import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { Card, Badge } from '../../components/ui'
import { EmptyState, LoadingSpinner } from '../../components/common'
import {
  getAdminNotifications,
  markAdminNotificationRead,
} from '../../services/adminService'

function AdminNotifications() {
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      const result = await getAdminNotifications()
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
      await markAdminNotificationRead(id)
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
      setUnreadCount((c) => Math.max(0, c - 1))
    } catch {
      /* ignore */
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner label="Loading notifications" />
      </div>
    )
  }

  if (!items.length) {
    return (
      <EmptyState
        icon={Bell}
        title="No notifications"
        description="Marketplace alerts will appear here."
      />
    )
  }

  return (
    <div className="space-y-3">
      {unreadCount > 0 && (
        <p className="text-sm text-text-secondary">{unreadCount} unread</p>
      )}
      {items.map((item) => (
        <Card
          key={item.id}
          className="cursor-pointer p-4"
          hover={false}
          onClick={() => !item.read && handleRead(item.id)}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.12em] text-accent">
                {item.type}
              </p>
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
  )
}

export default AdminNotifications
