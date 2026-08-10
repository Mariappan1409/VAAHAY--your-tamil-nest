import { useState } from 'react'
import { Button, Card, Input } from '../../components/ui'
import { ConfirmModal, StatusBadge } from '../../components/common'
import { categories as categoryData } from '../../data/admin'

function Categories() {
  const [rows, setRows] = useState(categoryData)
  const [name, setName] = useState('')
  const [confirm, setConfirm] = useState(null)

  function addCategory() {
    if (!name.trim()) return
    setRows((prev) => [
      {
        id: `cat-${Date.now()}`,
        name: name.trim(),
        products: 0,
        enabled: true,
        subs: [],
      },
      ...prev,
    ])
    setName('')
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row" hover={false}>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New category name"
          containerClassName="flex-1"
        />
        <Button className="min-h-11" onClick={addCategory}>
          Add Category
        </Button>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((cat) => (
          <Card key={cat.id} className="p-4" hover={false}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-heading text-xl">{cat.name}</h3>
                <p className="mt-1 text-sm text-text-secondary">
                  {cat.products} products
                </p>
              </div>
              <StatusBadge status={cat.enabled ? 'active' : 'disabled'} />
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {cat.subs.map((sub) => (
                <span
                  key={sub}
                  className="rounded-md bg-background px-2 py-1 text-xs text-text-secondary"
                >
                  {sub}
                </span>
              ))}
              {!cat.subs.length && (
                <span className="text-xs text-text-secondary">No subcategories</span>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline">
                Edit
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setRows((prev) =>
                    prev.map((c) =>
                      c.id === cat.id ? { ...c, enabled: !c.enabled } : c,
                    ),
                  )
                }
              >
                {cat.enabled ? 'Disable' : 'Enable'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setConfirm({
                    title: 'Delete category',
                    message: `Delete ${cat.name}?`,
                    action: () =>
                      setRows((prev) => prev.filter((c) => c.id !== cat.id)),
                  })
                }
              >
                Delete
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel="Delete"
        onConfirm={confirm?.action}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}

export default Categories
