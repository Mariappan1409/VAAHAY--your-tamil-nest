import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { Button, Card, Input } from '../../components/ui'
import { AdminTable, ConfirmModal, StatusBadge } from '../../components/common'
import { formatINR, vendors as vendorData } from '../../data/admin'

function Vendors() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [country, setCountry] = useState('all')
  const [selected, setSelected] = useState([])
  const [confirm, setConfirm] = useState(null)
  const [rows, setRows] = useState(vendorData)

  const filtered = useMemo(() => {
    return rows.filter((v) => {
      const q = query.toLowerCase()
      const matchesQuery =
        !q ||
        v.store.toLowerCase().includes(q) ||
        v.owner.toLowerCase().includes(q) ||
        v.email.toLowerCase().includes(q)
      const matchesStatus = status === 'all' || v.status === status
      const matchesCountry = country === 'all' || v.country === country
      return matchesQuery && matchesStatus && matchesCountry
    })
  }, [rows, query, status, country])

  function applyStatus(ids, nextStatus) {
    setRows((prev) =>
      prev.map((v) => (ids.includes(v.id) ? { ...v, status: nextStatus } : v)),
    )
    setSelected([])
  }

  return (
    <div className="space-y-4">
      <Card className="p-4" hover={false}>
        <div className="grid gap-3 lg:grid-cols-[1.4fr_repeat(3,minmax(0,0.7fr))_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search store, owner, email..."
              className="pl-9"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
          >
            <option value="all">All statuses</option>
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="suspended">Suspended</option>
            <option value="rejected">Rejected</option>
          </select>
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
          >
            <option value="all">All countries</option>
            <option value="India">India</option>
            <option value="Singapore">Singapore</option>
            <option value="Malaysia">Malaysia</option>
            <option value="Sri Lanka">Sri Lanka</option>
          </select>
          <select className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm">
            <option>Sort: Newest</option>
            <option>Sort: Sales</option>
            <option>Sort: Rating</option>
          </select>
          <Button variant="outline" className="min-h-11">
            Export
          </Button>
        </div>

        {selected.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-background px-3 py-2 text-sm">
            <span>{selected.length} selected</span>
            <Button size="sm" onClick={() => applyStatus(selected, 'approved')}>
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setConfirm({
                  title: 'Suspend vendors',
                  message: `Suspend ${selected.length} selected vendor(s)?`,
                  action: () => applyStatus(selected, 'suspended'),
                })
              }
            >
              Suspend
            </Button>
          </div>
        )}
      </Card>

      <AdminTable
        rows={filtered}
        selected={selected}
        onToggleAll={() =>
          setSelected((prev) =>
            prev.length === filtered.length ? [] : filtered.map((v) => v.id),
          )
        }
        onToggleRow={(id) =>
          setSelected((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
          )
        }
        emptyMessage="No vendors match your filters."
        columns={[
          {
            key: 'store',
            label: 'Vendor',
            render: (r) => (
              <div>
                <Link to={`/admin/vendors/${r.id}`} className="font-medium text-primary hover:underline">
                  {r.store}
                </Link>
                <p className="text-xs text-text-secondary">{r.owner}</p>
              </div>
            ),
          },
          { key: 'country', label: 'Country' },
          { key: 'category', label: 'Category' },
          { key: 'products', label: 'Products' },
          { key: 'sales', label: 'Sales', render: (r) => formatINR(r.sales) },
          { key: 'rating', label: 'Rating', render: (r) => (r.rating ? r.rating : '—') },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                <Button to={`/admin/vendors/${r.id}`} size="sm" variant="outline">
                  View
                </Button>
                <Button size="sm" onClick={() => applyStatus([r.id], 'approved')}>
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setConfirm({
                      title: 'Suspend vendor',
                      message: `Suspend ${r.store}?`,
                      action: () => applyStatus([r.id], 'suspended'),
                    })
                  }
                >
                  Suspend
                </Button>
              </div>
            ),
          },
        ]}
        renderMobile={(r) => (
          <Card className="p-3" hover={false}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <Link to={`/admin/vendors/${r.id}`} className="font-medium text-primary">
                  {r.store}
                </Link>
                <p className="text-xs text-text-secondary">
                  {r.owner} · {r.country}
                </p>
              </div>
              <StatusBadge status={r.status} />
            </div>
            <p className="mt-2 text-sm">{formatINR(r.sales)} · {r.products} products</p>
          </Card>
        )}
      />

      <div className="flex items-center justify-between text-sm text-text-secondary">
        <span>
          Showing {filtered.length} of {rows.length}
        </span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled>
            Previous
          </Button>
          <Button size="sm" variant="outline" disabled>
            Next
          </Button>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel="Confirm"
        onConfirm={confirm?.action}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}

export default Vendors
