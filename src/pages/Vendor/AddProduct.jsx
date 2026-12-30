import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Save } from 'lucide-react'
import { Button, Card, Input, Textarea, Select } from '../../components/ui'
import { Alert } from '../../components/common'
import { useForm } from '../../hooks/useForm'
import {
  getVendorProducts,
  createProduct as createProductApi,
  updateProduct as updateProductApi,
  uploadProductImage,
} from '../../services/vendorService'
import { getCategories } from '../../services/productService'

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'PENDING_REVIEW', label: 'Submit for review' },
]

function AddProduct() {
  const navigate = useNavigate()
  const { id } = useParams()
  const isEdit = Boolean(id)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [imagePreview, setImagePreview] = useState([])
  const [uploadedUrls, setUploadedUrls] = useState([])
  const [uploadingImages, setUploadingImages] = useState(false)
  const [categories, setCategories] = useState([])

  const form = useForm({
    name: '',
    description: '',
    short_description: '',
    category: '',
    price: '',
    compare_at_price: '',
    sku: '',
    stock: '',
    weight: '',
    status: 'PENDING_REVIEW',
    images: [],
  })

  useEffect(() => {
    getCategories()
      .then((rows) => setCategories(rows || []))
      .catch(() => setCategories([]))
  }, [])

  useEffect(() => {
    if (isEdit) {
      setLoading(true)
      getVendorProducts({ limit: 100 })
        .then((result) => {
          const product = (result.items || result).find((p) => p.id === id)
          if (product) {
            form.setValues({
              name: product.name || '',
              description: product.description || '',
              short_description: product.short_description || '',
              category: product.category_id || '',
              price: product.price?.toString() || '',
              compare_at_price: product.compare_price?.toString() || '',
              sku: product.sku || '',
              stock: product.stock?.toString() || '',
              weight: product.weight?.toString() || '',
              status: product.status || 'PENDING_REVIEW',
            })
            const imgs = (product.images || []).map((i) => i.image_url || i)
            setImagePreview(imgs)
            setUploadedUrls(imgs)
          }
        })
        .catch(() => setError('Failed to load product.'))
        .finally(() => setLoading(false))
    }
  }, [id, isEdit])

  async function handleImageUpload(event) {
    const files = Array.from(event.target.files || [])
    if (!files.length) return

    setUploadingImages(true)
    setError('')
    try {
      const results = await Promise.all(files.map((file) => uploadProductImage(file)))
      const urls = results.map((r) => r.url).filter(Boolean)
      setUploadedUrls((prev) => [...prev, ...urls])
      setImagePreview((prev) => [...prev, ...urls])
      form.setValues((prev) => ({
        ...prev,
        images: [...(prev.images || []), ...urls],
      }))
    } catch (err) {
      setError(err.message || 'Failed to upload image(s). Please try again.')
    } finally {
      setUploadingImages(false)
    }
  }

  function handleRemoveImage(index) {
    setImagePreview((prev) => prev.filter((_, i) => i !== index))
    setUploadedUrls((prev) => prev.filter((_, i) => i !== index))
    form.setValues((prev) => ({
      ...prev,
      images: (prev.images || []).filter((_, i) => i !== index),
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (!form.values.category) {
        throw new Error('Please select a category.')
      }
      const payload = {
        name: form.values.name,
        description: form.values.description,
        short_description: form.values.short_description,
        category_id: form.values.category,
        price: parseFloat(form.values.price) || 0,
        compare_price: form.values.compare_at_price
          ? parseFloat(form.values.compare_at_price)
          : null,
        sku: form.values.sku,
        stock: parseInt(form.values.stock, 10) || 0,
        weight: form.values.weight ? parseFloat(form.values.weight) : null,
        status: form.values.status || 'PENDING_REVIEW',
        images: uploadedUrls,
      }

      if (isEdit) {
        await updateProductApi(id, payload)
      } else {
        await createProductApi(payload)
      }

      navigate('/vendor/products')
    } catch (err) {
      setError(err.message || 'Failed to save product. Please try again.')
    } finally {
      setLoading(false)
    }
  }

 if (loading && isEdit) {
 return (
 <div className="flex items-center justify-center py-20">
 <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
 </div>
 )
 }

 return (
 <div className="mx-auto max-w-2xl">
 <div className="mb-6 flex items-center gap-4">
 <Button variant="ghost" size="sm" to="/vendor/products">
 <ArrowLeft className="h-4 w-4" />
 Back
 </Button>
 <h1 className="font-heading text-2xl text-text-primary sm:text-3xl">
 {isEdit ? 'Edit product' : 'Add product'}
 </h1>
 </div>

 <Card>
 <form className="space-y-5" onSubmit={handleSubmit}>
 <Alert variant="error">{error}</Alert>

 <Input
 label="Product name *"
 name="name"
 value={form.values.name}
 onChange={form.handleChange}
 required
 />

 <Textarea
 label="Short description"
 name="short_description"
 value={form.values.short_description}
 onChange={form.handleChange}
 rows={2}
 />

 <Textarea
 label="Full description"
 name="description"
 value={form.values.description}
 onChange={form.handleChange}
 rows={4}
 />

 <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Category *"
            name="category"
            value={form.values.category}
            onChange={form.handleChange}
            required
          >
            <option value="">Select a category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

 <Select
 label="Status"
 name="status"
 value={form.values.status}
 onChange={form.handleChange}
 >
 {STATUS_OPTIONS.map((s) => (
 <option key={s.value} value={s.value}>{s.label}</option>
 ))}
 </Select>
 </div>

 <div className="grid gap-4 sm:grid-cols-2">
 <Input
 label="Price (₹) *"
 name="price"
 type="number"
 step="0.01"
 min="0"
 value={form.values.price}
 onChange={form.handleChange}
 required
 />
 <Input
 label="Compare at price (₹)"
 name="compare_at_price"
 type="number"
 step="0.01"
 min="0"
 value={form.values.compare_at_price}
 onChange={form.handleChange}
 />
 </div>

 <div className="grid gap-4 sm:grid-cols-3">
 <Input
 label="SKU"
 name="sku"
 value={form.values.sku}
 onChange={form.handleChange}
 />
 <Input
 label="Stock"
 name="stock"
 type="number"
 min="0"
 value={form.values.stock}
 onChange={form.handleChange}
 />
 <Input
 label="Weight (kg)"
 name="weight"
 type="number"
 step="0.01"
 min="0"
 value={form.values.weight}
 onChange={form.handleChange}
 />
 </div>

 <div>
 <label className="mb-1.5 block text-sm font-medium text-text-primary">
 Product images
 </label>
 <input
 type="file"
 accept="image/*"
 multiple
 onChange={handleImageUpload}
 disabled={uploadingImages}
 className="block w-full text-sm file:mr-4 file:rounded-lg file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:text-white hover:file:bg-primary/90"
 />
 {uploadingImages && (
 <p className="mt-1 text-xs text-accent">Uploading images…</p>
 )}
 {imagePreview.length > 0 && (
 <div className="mt-3 flex flex-wrap gap-2">
 {imagePreview.map((src, idx) => (
 <div key={idx} className="relative h-20 w-20 rounded-lg border border-secondary/60 overflow-hidden">
 <img src={src} alt="" className="h-full w-full object-cover" />
 <button
 type="button"
 onClick={() => handleRemoveImage(idx)}
 className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-error text-white text-xs"
 >
 ×
 </button>
 </div>
 ))}
 </div>
 )}
 </div>

 <div className="flex justify-end gap-3 pt-4">
 <Button type="button" variant="outline" onClick={() => navigate('/vendor/products')}>
 Cancel
 </Button>
 <Button type="submit" loading={loading}>
 <Save className="h-4 w-4" />
 {isEdit ? 'Update product' : 'Create product'}
 </Button>
 </div>
 </form>
 </Card>
 </div>
 )
}

export default AddProduct
