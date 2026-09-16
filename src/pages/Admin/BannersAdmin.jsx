import { useEffect, useState } from 'react'
import { Button, Card, Input, Textarea } from '../../components/ui'
import { AdminTable, ConfirmModal, StatusBadge, LoadingSpinner } from '../../components/common'
import {
  getBanners,
  createBanner,
  updateBanner,
  deleteBanner,
} from '../../services/adminService'
import { uploadProductImage } from '../../services/productService'

function BannersAdmin() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [form, setForm] = useState({
    title: '',
    description: '',
    cta_text: 'Shop Now',
    cta_link: '/shop',
    image_url: '',
    is_active: true,
    sort_order: 0,
  })

  async function load() {
    setLoading(true)
    try {
      const data = await getBanners()
      setRows(Array.isArray(data) ? data : data?.items || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function handleUpload(event) {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const uploaded = await uploadProductImage(file, 'banners')
      setForm((prev) => ({ ...prev, image_url: uploaded.url }))
    } catch (err) {
      setError(err.message)
    }
  }

  async function addBanner() {
    if (!form.title.trim() || !form.image_url) {
      setError('Title and banner image are required.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await createBanner({
        title: form.title.trim(),
        description: form.description,
        subtitle: form.description,
        image_url: form.image_url,
        cta_text: form.cta_text || 'Shop Now',
        cta_link: form.cta_link || '/shop',
        is_active: true,
        sort_order: Number(form.sort_order) || 0,
      })
      setForm({
        title: '',
        description: '',
        cta_text: 'Shop Now',
        cta_link: '/shop',
        image_url: '',
        is_active: true,
        sort_order: 0,
      })
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(banner) {
    try {
      await updateBanner(banner.id, { is_active: !banner.is_active })
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function removeBanner(id) {
    try {
      await deleteBanner(id)
      setConfirm(null)
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  if (loading) return <LoadingSpinner className="min-h-[40vh]" label="Loading banners" />

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4" hover={false}>
        <h2 className="font-heading text-xl">Homepage banner management</h2>
        <p className="text-sm text-text-secondary">
          Banners are stored in Supabase and shown on the customer homepage when active.
        </p>
        {error && <p className="text-sm text-error">{error}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Title"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
          />
          <Input
            label="CTA text"
            value={form.cta_text}
            onChange={(e) => setForm((p) => ({ ...p, cta_text: e.target.value }))}
          />
          <Input
            label="CTA link"
            value={form.cta_link}
            onChange={(e) => setForm((p) => ({ ...p, cta_link: e.target.value }))}
          />
          <Input
            label="Sort order"
            type="number"
            value={form.sort_order}
            onChange={(e) => setForm((p) => ({ ...p, sort_order: e.target.value }))}
          />
          <Textarea
            label="Subtitle / description"
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            containerClassName="sm:col-span-2"
          />
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium">Banner image</label>
            <input type="file" accept="image/*" onChange={handleUpload} />
            {form.image_url && (
              <img src={form.image_url} alt="Preview" className="mt-2 h-28 w-full rounded-lg object-cover" />
            )}
          </div>
        </div>
        <Button className="min-h-11" loading={saving} onClick={addBanner}>
          Add Banner
        </Button>
      </Card>

      <AdminTable
        rows={rows}
        emptyMessage="No banners configured."
        columns={[
          {
            key: 'banner',
            label: 'Banner',
            render: (r) => (
              <div className="flex items-center gap-3">
                <img src={r.image_url} alt="" className="h-12 w-20 rounded-md object-cover" />
                <span className="font-medium">{r.title}</span>
              </div>
            ),
          },
          { key: 'cta_text', label: 'CTA' },
          { key: 'cta_link', label: 'Link' },
          {
            key: 'status',
            label: 'Status',
            render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} />,
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" onClick={() => toggleActive(r)}>
                  {r.is_active ? 'Disable' : 'Enable'}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm(r.id)}>
                  Delete
                </Button>
              </div>
            ),
          },
        ]}
      />

      <ConfirmModal
        open={Boolean(confirm)}
        title="Delete banner?"
        message="This removes the banner from the homepage."
        onClose={() => setConfirm(null)}
        onConfirm={() => removeBanner(confirm)}
      />
    </div>
  )
}

export default BannersAdmin
