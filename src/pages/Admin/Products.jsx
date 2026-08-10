import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Input } from '../../components/ui'
import { AdminTable, ConfirmModal, StatusBadge } from '../../components/common'
import { formatINR, products as productData } from '../../data/admin'

function Products() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [selected, setSelected] = useState([])
  const [rows, setRows] = useState(productData)
  const [confirm, setConfirm] = useState(null)

  const filtered = useMemo(() => {
    return rows.filter((p) => {
      const q = query.toLowerCase()
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.vendor.toLowerCase().includes(q)
      const matchS = status === 'all' || p.status === status
      return matchQ && matchS
    })
  }, [rows, query, status])

  function bulkStatus(next) {
    setRows((prev) =>
      prev.map((p) => (selected.includes(p.id) ? { ...p, status: next } : p)),
    )
    setSelected([])
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" hover={false}>
        <div className="grid flex-1 gap-3 sm:grid-cols-3">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products or vendors"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm"
          >
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="pending_review">Pending Review</option>
            <option value="draft">Draft</option>
            <option value="rejected">Rejected</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>
          <select className="h-11 rounded-lg border border-secondary/70 bg-white px-3 text-sm">
            <option>All categories</option>
            <option>Wellness</option>
            <option>Traditional Foods</option>
            <option>Home & Living</option>
          </select>
        </div>
        <Button className="min-h-11">Add Product</Button>
      </Card>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2 rounded-xl bg-white p-3 text-sm shadow-soft">
          <span>{selected.length} selected</span>
          <Button size="sm" onClick={() => bulkStatus('published')}>
            Publish
          </Button>
          <Button size="sm" variant="outline" onClick={() => bulkStatus('pending_review')}>
            Mark pending
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              setConfirm({
                title: 'Reject products',
                message: `Reject ${selected.length} product(s)?`,
                action: () => bulkStatus('rejected'),
              })
            }
          >
            Reject
          </Button>
        </div>
      )}

      <AdminTable
        rows={filtered}
        selected={selected}
        onToggleAll={() =>
          setSelected((prev) =>
            prev.length === filtered.length ? [] : filtered.map((p) => p.id),
          )
        }
        onToggleRow={(id) =>
          setSelected((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
          )
        }
        emptyMessage="No products found."
        columns={[
          {
            key: 'name',
            label: 'Product',
            render: (r) => (
              <Link to={`/admin/products/${r.id}`} className="font-medium text-primary hover:underline">
                {r.name}
              </Link>
            ),
          },
          { key: 'vendor', label: 'Vendor' },
          { key: 'category', label: 'Category' },
          { key: 'price', label: 'Price', render: (r) => formatINR(r.price) },
          { key: 'stock', label: 'Stock' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'rating', label: 'Rating', render: (r) => (r.rating || '—') },
          { key: 'created', label: 'Created' },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <Button to={`/admin/products/${r.id}`} size="sm" variant="outline">
                Review
              </Button>
            ),
          },
        ]}
        renderMobile={(r) => (
          <Card className="p-3" hover={false}>
            <div className="flex justify-between gap-2">
              <Link to={`/admin/products/${r.id}`} className="font-medium text-primary">
                {r.name}
              </Link>
              <StatusBadge status={r.status} />
            </div>
            <p className="mt-1 text-xs text-text-secondary">
              {r.vendor} · {formatINR(r.price)}
            </p>
          </Card>
        )}
      />

      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        onConfirm={confirm?.action}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}

export default Products
