import { useEffect, useState } from 'react'
import { Card, Input, Button } from '../../components/ui'
import { AdminTable, StatusBadge, LoadingSpinner, EmptyState } from '../../components/common'
import { getInventory, updateInventory } from '../../services/vendorService'

function Inventory() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [drafts, setDrafts] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    try {
      const data = await getInventory({ limit: 100 })
      setItems(data.items || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function save(row) {
    const next = drafts[row.id]
    if (next === undefined || next === '') return
    const stock = parseInt(next, 10)
    if (Number.isNaN(stock) || stock < 0) {
      setError('Stock must be a non-negative number')
      return
    }
    setBusyId(row.id)
    try {
      await updateInventory(row.id, { stock })
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return <LoadingSpinner className="min-h-[40vh]" label="Loading inventory" />
  }

  if (!items.length) {
    return (
      <EmptyState
        title="No products"
        description="Add products to manage stock levels."
      />
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-heading text-2xl">Inventory</h2>
        <p className="text-sm text-text-secondary">
          Manage stock for your products only.
        </p>
      </div>
      {error && (
        <p className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">{error}</p>
      )}
      <Card className="p-0" hover={false}>
        <AdminTable
          rows={items}
          columns={[
            { key: 'product', label: 'Product' },
            { key: 'sku', label: 'SKU', render: (r) => r.sku || '—' },
            {
              key: 'stock',
              label: 'Stock',
              render: (r) => (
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
                    onClick={() => save(r)}
                  >
                    Save
                  </Button>
                </div>
              ),
            },
            {
              key: 'status',
              label: 'Status',
              render: (r) => <StatusBadge status={r.status} />,
            },
          ]}
        />
      </Card>
    </div>
  )
}

export default Inventory
