import { useState } from 'react'
import { Card } from '../../components/ui'
import { EmptyState } from '../../components/common'
import { adminNotifications } from '../../data/admin'
import { Bell } from 'lucide-react'

function AdminNotifications() {
  const [items, setItems] = useState(adminNotifications)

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
      {items.map((item) => (
        <Card
          key={item.id}
          className="cursor-pointer p-4"
          hover={false}
          onClick={() =>
            setItems((prev) =>
              prev.map((n) => (n.id === item.id ? { ...n, unread: false } : n)),
            )
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.12em] text-accent">
                {item.type}
              </p>
              <h3 className="mt-1 font-heading text-xl">{item.title}</h3>
              <p className="mt-1 text-sm text-text-secondary">{item.message}</p>
              <p className="mt-2 text-xs text-text-secondary">{item.time}</p>
            </div>
            {item.unread && (
              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
            )}
          </div>
        </Card>
      ))}
    </div>
  )
}

export default AdminNotifications
