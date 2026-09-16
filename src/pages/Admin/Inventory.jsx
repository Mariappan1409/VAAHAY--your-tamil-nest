import { useEffect, useState } from 'react'
import { Card, Input, Button } from '../../components/ui'
import { AdminTable, StatusBadge, LoadingSpinner } from '../../components/common'
import { getAdminInventory, updateAdminInventory } from '../../services/adminService'

function AdminInventory() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [drafts, setDrafts] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const data = await getAdminInventory({ search, limit: 100 })
      setItems(data.items || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [search])

  async function saveStock(row) {
    const next = drafts[row.id]
    if (next === undefined || next === '') return
    const stock = parseInt(next, 10)
    if (Number.isNaN(stock) || stock < 0) {
      setError('Stock must be a non-negative number')
      return
    }
    setBusyId(row.id)
    try {
      await updateAdminInventory(row.id, stock)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner label="Loading inventory" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Card className="p-4" hover={false}>
        <Input
          placeholder="Search product or SKU…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-72"
        />
        <p className="mt-2 text-xs text-text-secondary">
          View all inventory. Stock edits are allowed only for VAAHAY-owned products.
        </p>
      </Card>

      {error && (
        <p className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">{error}</p>
      )}

      <AdminTable
        rows={items}
        columns={[
          { key: 'name', label: 'Product' },
          {
            key: 'store_name',
            label: 'Owner / Store',
            render: (r) =>
              r.owner_type === 'vaahay' ? `VAAHAY (${r.store_name})` : r.store_name,
          },
          { key: 'sku', label: 'SKU', render: (r) => r.sku || '—' },
          {
            key: 'stock',
            label: 'Stock',
            render: (r) =>
              r.can_edit ? (
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min="0"
                    className="w-20 text-sm"
                    value={drafts[r.id] ?? r.stock}
                    onChange={(e) =>
                      setDrafts((d) => ({ ...d, [r.id]: e.target.value }))
                    }
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === r.id}
                    onClick={() => saveStock(r)}
                  >
                    Save
                  </Button>
                </div>
              ) : (
                <span className={r.low_stock ? 'text-accent' : ''}>{r.stock}</span>
              ),
          },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
        ]}
      />
    </div>
  )
}

export default AdminInventory
