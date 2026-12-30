import { useState, useEffect } from 'react'
import { useAuth } from '../../context/AuthContext'
import {
  getCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
} from '../../services/adminService'
import {
  Button,
  Card,
  Input,
  Select,
} from '../../components/ui'
import { AdminTable, ConfirmModal } from '../../components/common'

function defaultEndDateInput() {
  return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function AdminCoupons() {
  const { user } = useAuth()
  const [coupons, setCoupons] = useState([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(null)
  const [isNew, setIsNew] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState({
    code: '',
    discount_type: 'PERCENTAGE',
    discount_value: '',
    minimum_order: 0,
    maximum_discount: '',
    usage_limit: '',
    per_customer_limit: 1,
    end_date: defaultEndDateInput(),
    status: 'ACTIVE',
  })

  useEffect(() => {
    if (!user) return
    getCoupons()
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.items || []
        setCoupons(list)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [user])

  function startNew() {
    setEditing({ id: null })
    setIsNew(true)
    setFormData({
      code: '',
      discount_type: 'PERCENTAGE',
      discount_value: '',
      minimum_order: 0,
      maximum_discount: '',
      usage_limit: '',
      per_customer_limit: 1,
      end_date: defaultEndDateInput(),
      status: 'ACTIVE',
    })
  }

  function startEdit(coupon) {
    setEditing(coupon)
    setIsNew(false)
    setFormData({
      code: coupon.code || '',
      discount_type: coupon.discount_type || 'PERCENTAGE',
      discount_value: coupon.discount_value ?? '',
      minimum_order: coupon.minimum_order ?? 0,
      maximum_discount: coupon.maximum_discount ?? '',
      usage_limit: coupon.usage_limit ?? '',
      per_customer_limit: coupon.per_customer_limit ?? 1,
      end_date: coupon.end_date ? String(coupon.end_date).slice(0, 10) : defaultEndDateInput(),
      status: coupon.status || 'ACTIVE',
    })
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        code: formData.code,
        discount_type: formData.discount_type,
        discount_value: parseFloat(formData.discount_value),
        minimum_order: parseFloat(formData.minimum_order) || 0,
        maximum_discount: formData.maximum_discount ? parseFloat(formData.maximum_discount) : null,
        usage_limit: formData.usage_limit ? parseInt(formData.usage_limit, 10) : null,
        per_customer_limit: parseInt(formData.per_customer_limit, 10) || 1,
        end_date: formData.end_date ? `${formData.end_date}T23:59:59.000Z` : undefined,
        status: formData.status,
      }
      if (isNew) {
        const created = await createCoupon(payload)
        setCoupons((prev) => [created, ...prev])
      } else {
        const updated = await updateCoupon(editing.id, payload)
        setCoupons((prev) => prev.map((c) => (c.id === editing.id ? updated : c)))
      }
      setEditing(null)
    } catch (err) {
      alert('Save failed: ' + err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!confirmDelete) return
    try {
      await deleteCoupon(confirmDelete.id)
      setCoupons((prev) => prev.filter((c) => c.id !== confirmDelete.id))
      setConfirmDelete(null)
    } catch (err) {
      alert('Delete failed: ' + err.message)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-2xl">Coupons</h2>
        <Button onClick={startNew}>Add coupon</Button>
      </div>

      {editing && (
        <Card className="p-5" hover={false}>
          <h3 className="mb-3 font-heading text-lg">{isNew ? 'New Coupon' : 'Edit Coupon'}</h3>
          <form onSubmit={handleSave} className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Code"
              value={formData.code}
              onChange={(e) => setFormData((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
              required
            />
            <Select
              label="Type"
              value={formData.discount_type}
              onChange={(e) => setFormData((p) => ({ ...p, discount_type: e.target.value }))}
              options={[
                { value: 'PERCENTAGE', label: 'Percentage' },
                { value: 'FIXED', label: 'Fixed Amount' },
              ]}
            />
            <Input
              label="Value"
              type="number"
              min="0.01"
              step="0.01"
              value={formData.discount_value}
              onChange={(e) => setFormData((p) => ({ ...p, discount_value: e.target.value }))}
              required
            />
            <Input
              label="Min Order"
              type="number"
              min="0"
              value={formData.minimum_order}
              onChange={(e) => setFormData((p) => ({ ...p, minimum_order: e.target.value }))}
            />
            <Input
              label="Max Discount"
              type="number"
              min="0"
              value={formData.maximum_discount}
              onChange={(e) => setFormData((p) => ({ ...p, maximum_discount: e.target.value }))}
            />
            <Input
              label="Usage Limit (blank = unlimited)"
              type="number"
              min="1"
              value={formData.usage_limit}
              onChange={(e) => setFormData((p) => ({ ...p, usage_limit: e.target.value }))}
            />
            <Input
              label="Expires On"
              type="date"
              value={formData.end_date}
              onChange={(e) => setFormData((p) => ({ ...p, end_date: e.target.value }))}
              required
            />
            <Select
              label="Status"
              value={formData.status}
              onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value }))}
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
                { value: 'EXPIRED', label: 'Expired' },
              ]}
            />
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" loading={saving}>{isNew ? 'Create' : 'Update'}</Button>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      <AdminTable
        rows={coupons.map((c) => ({
          id: c.id,
          code: c.code,
          discount: `${c.discount_type === 'PERCENTAGE' ? c.discount_value + '%' : '₹' + c.discount_value}`,
          minOrder: `₹${c.minimum_order || 0}`,
          used: c.used_count || 0,
          limit: c.usage_limit || '∞',
          status: c.status,
          raw: c,
        }))}
        columns={[
          { key: 'code', label: 'Code' },
          { key: 'discount', label: 'Discount' },
          { key: 'minOrder', label: 'Min Order' },
          { key: 'used', label: 'Used' },
          { key: 'limit', label: 'Limit' },
          {
            key: 'status',
            label: 'Status',
            render: (r) => (
              <span
                className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                  r.status === 'ACTIVE' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
                }`}
              >
                {r.status}
              </span>
            ),
          },
          {
            key: 'action',
            label: 'Actions',
            render: (r) => (
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => startEdit(r.raw)}
                  className="rounded px-2 py-1 text-xs text-primary hover:bg-primary/5"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(r.raw)}
                  className="rounded px-2 py-1 text-xs text-error hover:bg-error/5"
                >
                  Delete
                </button>
              </div>
            ),
          },
        ]}
      />

      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="Delete coupon"
        message={confirmDelete ? `Delete coupon "${confirmDelete.code}"?` : ''}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(null)}
      />
    </div>
  )
}

export default AdminCoupons
