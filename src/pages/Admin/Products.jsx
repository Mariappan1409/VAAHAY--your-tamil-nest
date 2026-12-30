import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import {
  getAdminProducts,
  updateProductStatus,
  updateProduct,
  createAdminProduct,
} from '../../services/adminService'
import { getCategories, uploadProductImage } from '../../services/productService'
import {
  Button,
  Card,
  Input,
  Select,
  Textarea,
} from '../../components/ui'
import { AdminTable, StatusBadge, ConfirmModal, Alert } from '../../components/common'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'PENDING_REVIEW', label: 'Pending Review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'DISABLED', label: 'Disabled' },
  { value: 'DRAFT', label: 'Draft' },
]

const ACTION_OPTIONS = [
  { value: 'APPROVED', label: 'Approve' },
  { value: 'REJECTED', label: 'Reject' },
  { value: 'DISABLED', label: 'Disable' },
  { value: 'PENDING_REVIEW', label: 'Send to review' },
]

const emptyForm = {
  name: '',
  description: '',
  category_id: '',
  price: '',
  compare_price: '',
  stock: '',
  sku: '',
  weight: '',
  is_featured: false,
}

function AdminProducts() {
  const { user } = useAuth()
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [vendorFilter, setVendorFilter] = useState('')
  const [confirmModal, setConfirmModal] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [featureLoading, setFeatureLoading] = useState(null)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [imageUrls, setImageUrls] = useState([])
  const [formError, setFormError] = useState('')
  const [formLoading, setFormLoading] = useState(false)
  const limit = 20

  function reload() {
    setLoading(true)
    getAdminProducts({ search, status: statusFilter, vendor_id: vendorFilter, page, limit })
      .then((data) => {
        setProducts(data.items || data || [])
        setTotal(data.total || (data.items?.length || data?.length || 0))
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    if (!user) return
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, search, statusFilter, vendorFilter, page])

  useEffect(() => {
    getCategories()
      .then((rows) => setCategories(rows || []))
      .catch(() => setCategories([]))
  }, [])

  async function handleStatusChange() {
    if (!confirmModal) return
    setActionLoading(true)
    try {
      await updateProductStatus(confirmModal.id, confirmModal.newStatus)
      setProducts((prev) =>
        prev.map((p) =>
          p.id === confirmModal.id ? { ...p, status: confirmModal.newStatus } : p,
        ),
      )
      setConfirmModal(null)
    } catch (err) {
      alert('Failed: ' + err.message)
    } finally {
      setActionLoading(false)
    }
  }

  async function toggleFeature(product) {
    setFeatureLoading(product.id)
    try {
      const nextFeatured = !product.is_featured
      await updateProduct(product.id, { is_featured: nextFeatured })
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, is_featured: nextFeatured } : p)),
      )
    } catch (err) {
      alert('Failed: ' + err.message)
    } finally {
      setFeatureLoading(null)
    }
  }

  async function handleImageUpload(event) {
    const files = Array.from(event.target.files || [])
    if (!files.length) return
    setFormLoading(true)
    setFormError('')
    try {
      const uploaded = []
      for (const file of files) {
        const result = await uploadProductImage(file, 'products')
        if (result?.url) uploaded.push(result.url)
      }
      setImageUrls((prev) => [...prev, ...uploaded])
    } catch (err) {
      setFormError(err.message || 'Image upload failed')
    } finally {
      setFormLoading(false)
      event.target.value = ''
    }
  }

  async function handleCreate(event) {
    event.preventDefault()
    setFormError('')
    setFormLoading(true)
    try {
      if (!form.name || !form.category_id || form.price === '') {
        throw new Error('Name, category and price are required')
      }
      await createAdminProduct({
        name: form.name,
        description: form.description,
        category_id: form.category_id,
        price: parseFloat(form.price),
        compare_price: form.compare_price ? parseFloat(form.compare_price) : null,
        stock: parseInt(form.stock || '0', 10),
        sku: form.sku || null,
        weight: form.weight ? parseFloat(form.weight) : null,
        is_featured: Boolean(form.is_featured),
        status: 'APPROVED',
        images: imageUrls,
      })
      setForm(emptyForm)
      setImageUrls([])
      setShowAdd(false)
      setPage(1)
      reload()
    } catch (err) {
      setFormError(err.message || 'Failed to create product')
    } finally {
      setFormLoading(false)
    }
  }

  if (loading && products.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Card className="flex-1 p-4" hover={false}>
          <div className="flex flex-wrap gap-3">
            <Input
              placeholder="Search products…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="w-64"
            />
            <Select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="w-48"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <Input
              placeholder="Vendor ID…"
              value={vendorFilter}
              onChange={(e) => {
                setVendorFilter(e.target.value)
                setPage(1)
              }}
              className="w-40"
            />
          </div>
        </Card>
        <Button type="button" onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? 'Close form' : 'Add Product'}
        </Button>
      </div>

      {showAdd && (
        <Card className="space-y-4 p-4" hover={false}>
          <h2 className="font-heading text-xl">Add product (Super Admin)</h2>
          <p className="text-sm text-text-secondary">
            Platform products are published as APPROVED immediately. No vendor account is required.
          </p>
          <Alert variant="error">{formError}</Alert>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={handleCreate}>
            <Input
              label="Product name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
              containerClassName="sm:col-span-2"
            />
            <Textarea
              label="Description"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              containerClassName="sm:col-span-2"
            />
            <Select
              label="Category"
              value={form.category_id}
              onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
              required
            >
              <option value="">Select category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Input
              label="SKU"
              value={form.sku}
              onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
            />
            <Input
              label="Price"
              type="number"
              min="0"
              step="0.01"
              value={form.price}
              onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
              required
            />
            <Input
              label="Compare price"
              type="number"
              min="0"
              step="0.01"
              value={form.compare_price}
              onChange={(e) => setForm((f) => ({ ...f, compare_price: e.target.value }))}
            />
            <Input
              label="Stock"
              type="number"
              min="0"
              value={form.stock}
              onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
            />
            <Input
              label="Weight"
              type="number"
              min="0"
              step="0.01"
              value={form.weight}
              onChange={(e) => setForm((f) => ({ ...f, weight: e.target.value }))}
            />
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={form.is_featured}
                onChange={(e) => setForm((f) => ({ ...f, is_featured: e.target.checked }))}
              />
              Featured
            </label>
            <div className="sm:col-span-2">
              <Input label="Product images" type="file" accept="image/*" multiple onChange={handleImageUpload} />
              {imageUrls.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {imageUrls.map((url) => (
                    <img key={url} src={url} alt="" className="h-16 w-16 rounded object-cover" />
                  ))}
                </div>
              )}
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" loading={formLoading}>
                Create & publish
              </Button>
            </div>
          </form>
        </Card>
      )}

      <AdminTable
        rows={products.map((p) => ({
          id: p.id,
          name: p.name,
          vendor: p.vendors?.store_name || p.vendor_id?.slice(0, 8),
          vendorId: p.vendor_id,
          category: p.categories?.name || p.category_id?.slice(0, 8),
          price: p.price,
          stock: p.stock,
          status: p.status,
          is_featured: p.is_featured,
          image: p.images?.[0],
          created: new Date(p.created_at).toLocaleDateString('en-IN'),
        }))}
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
          {
            key: 'price',
            label: 'Price',
            render: (r) => `₹${Number(r.price).toLocaleString('en-IN')}`,
          },
          {
            key: 'stock',
            label: 'Stock',
            render: (r) => (
              <span className={r.stock === 0 ? 'text-error' : r.stock < 5 ? 'text-accent' : ''}>
                {r.stock}
              </span>
            ),
          },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'created', label: 'Created' },
          {
            key: 'feature',
            label: 'Feature',
            render: (r) => (
              <button
                type="button"
                onClick={() => !featureLoading && toggleFeature(r)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                  r.is_featured ? 'bg-accent/15 text-accent' : 'bg-secondary/40 text-text-secondary'
                }`}
              >
                {r.is_featured ? '★ Featured' : '☆ Feature'}
              </button>
            ),
          },
          {
            key: 'action',
            label: 'Action',
            render: (r) => (
              <Select
                value={r.status}
                onChange={(e) => setConfirmModal({ id: r.id, name: r.name, newStatus: e.target.value })}
                className="w-40 text-xs"
                onClick={(e) => e.stopPropagation()}
              >
                {ACTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            ),
          },
        ]}
      />

      <div className="flex items-center justify-between text-sm text-text-secondary">
        <span>
          Showing {products.length} of {total} product{total !== 1 ? 's' : ''}
        </span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={products.length < limit}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      {confirmModal && (
        <ConfirmModal
          open={!!confirmModal}
          title="Change product status"
          message={`Set "${confirmModal.name}" to "${confirmModal.newStatus}"?`}
          confirmLabel="Update"
          loading={actionLoading}
          onConfirm={handleStatusChange}
          onClose={() => setConfirmModal(null)}
        />
      )}
    </div>
  )
}

export default AdminProducts
