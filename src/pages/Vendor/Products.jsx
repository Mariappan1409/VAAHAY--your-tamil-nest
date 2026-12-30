import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, AlertTriangle, Pencil, Trash2 } from 'lucide-react'
import { Button, Card, Select } from '../../components/ui'
import { AdminTable, ConfirmModal, StatusBadge, LoadingSpinner, EmptyState } from '../../components/common'
import {
  getVendorProducts,
  deleteProduct,
} from '../../services/vendorService'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'PENDING_REVIEW', label: 'Pending Review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'DISABLED', label: 'Disabled' },
  { value: 'OUT_OF_STOCK', label: 'Out of Stock' },
]

function VendorProducts() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    let active = true
    getVendorProducts()
      .then((result) => {
        if (!active) return
        const items = result.items || result || []
        setProducts(items)
      })
      .catch((err) => {
        console.error('Failed to load products:', err)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleDelete() {
    if (!deleteConfirm) return
    setActionLoading(true)
    try {
      await deleteProduct(deleteConfirm.id)
      setProducts((prev) => prev.filter((p) => p.id !== deleteConfirm.id))
      setDeleteConfirm(null)
    } catch (err) {
      alert('Failed to delete: ' + err.message)
    } finally {
      setActionLoading(false)
    }
  }

  const filtered = products.filter((p) => {
    if (statusFilter && p.status !== statusFilter) return false
    if (search && !String(p.name || '').toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5)
  const outOfStock = products.filter((p) => p.stock === 0)

  if (loading) {
    return <LoadingSpinner className="min-h-[40vh]" label="Loading products" />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl text-text-primary sm:text-3xl">Products</h1>
          <p className="text-sm text-text-secondary">
            {products.length} product{products.length !== 1 ? 's' : ''} total
          </p>
        </div>
        <Button to="/vendor/products/add" size="sm">
          <Plus className="h-4 w-4" />
          Add Product
        </Button>
      </div>

      {(lowStock.length > 0 || outOfStock.length > 0) && (
        <Card className="space-y-3 border-l-4 border-l-accent" hover={false}>
          <div className="flex items-center gap-2 text-accent">
            <AlertTriangle className="h-5 w-5" />
            <h3 className="font-heading text-lg">Inventory alerts</h3>
          </div>
          {outOfStock.length > 0 && (
            <p className="text-sm text-error">
              {outOfStock.length} product{outOfStock.length !== 1 ? 's are' : ' is'} out of stock
            </p>
          )}
          {lowStock.length > 0 && (
            <p className="text-sm text-accent">
              {lowStock.length} product{lowStock.length !== 1 ? 's have' : ' has'} low stock (≤5 units)
            </p>
          )}
        </Card>
      )}

      <Card className="p-4" hover={false}>
        <div className="flex flex-wrap gap-3">
          <input
            placeholder="Search products…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64 rounded-lg border border-secondary/70 bg-white px-3 py-2 text-sm"
          />
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-48"
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No products found"
          description="Try adjusting your filters or add a new product."
          actionLabel="Add product"
          actionTo="/vendor/products/add"
        />
      ) : (
        <AdminTable
          rows={filtered.map((p) => ({
            id: p.id,
            name: p.name,
            category: p.categories?.name || p.category_id?.slice(0, 8),
            price: p.price,
            stock: p.stock,
            status: p.status,
            images: p.image_url || p.images?.[0]?.image_url || p.images?.[0],
          }))}
          columns={[
            {
              key: 'name',
              label: 'Product',
              render: (r) => (
                <div className="flex items-center gap-3">
                  {r.images && (
                    <img
                      src={r.images}
                      alt=""
                      className="h-10 w-10 rounded object-cover"
                    />
                  )}
                  <span className="font-medium text-primary">{r.name}</span>
                </div>
              ),
            },
            { key: 'category', label: 'Category' },
            {
              key: 'price',
              label: 'Price',
              render: (r) => `₹${Number(r.price).toLocaleString('en-IN')}`,
            },
            {
              key: 'stock',
              label: 'Stock',
              render: (r) => (
                <span className={r.stock <= 5 ? 'text-accent font-medium' : ''}>
                  {r.stock}
                  {r.stock === 0 && <span className="text-error"> (out)</span>}
                  {r.stock > 0 && r.stock <= 5 && <span className="text-accent"> (low)</span>}
                </span>
              ),
            },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => (
                <div className="flex items-center gap-2">
                  <Link to={`/vendor/products/edit/${r.id}`}>
                    <Button size="sm" variant="ghost" className="h-8 w-8 p-0">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                  <button
                    type="button"
                    aria-label={`Delete ${r.name}`}
                    onClick={() => setDeleteConfirm(r)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary hover:text-error hover:bg-error/5"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ),
            },
          ]}
        />
      )}

      <ConfirmModal
        open={Boolean(deleteConfirm)}
        title="Delete product"
        message={
          deleteConfirm
            ? `Are you sure you want to delete "${deleteConfirm.name}"? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        tone="danger"
        loading={actionLoading}
        onConfirm={handleDelete}
        onClose={() => setDeleteConfirm(null)}
      />
    </div>
  )
}

export default VendorProducts
