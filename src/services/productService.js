import { get, post, put, del, upload } from '../utils/api'

export async function getCategories() {
  const { data } = await get('/products/categories')
  return data || []
}

export async function getProducts({
  search,
  category,
  minPrice,
  maxPrice,
  inStockOnly,
  sort,
  page = 1,
  limit = 20,
  featured,
} = {}) {
  const params = new URLSearchParams()
  if (search) params.set('search', search)
  if (category) params.set('category', category)
  if (minPrice) params.set('minPrice', minPrice)
  if (maxPrice) params.set('maxPrice', maxPrice)
  if (inStockOnly) params.set('inStockOnly', 'true')
  if (sort) params.set('sort', sort)
  if (featured) params.set('featured', 'true')
  params.set('page', String(page))
  params.set('limit', String(limit))

  const result = await get(`/products?${params}`)
  const payload = result.data
  if (Array.isArray(payload)) {
    return { items: payload, total: result.pagination?.total ?? payload.length }
  }
  return {
    items: payload?.items || [],
    total: payload?.total ?? result.pagination?.total ?? 0,
  }
}

export async function getProductById(id) {
  const { data } = await get(`/products/${id}`)
  return data
}

export async function getBanners() {
  const { data } = await get('/banners')
  return Array.isArray(data) ? data : data?.items || []
}

export async function getProductReviews(productId) {
  const { data } = await get(`/reviews/product/${productId}`)
  return Array.isArray(data) ? data : data?.items || []
}

export async function submitProductReview({ productId, rating, comment, title, orderItemId }) {
  const { data, message } = await post('/reviews', {
    product_id: productId,
    rating,
    comment,
    title: title || null,
    order_item_id: orderItemId || null,
  })
  return { data, message }
}

export async function createProduct(productData) {
  const { data } = await post('/products', productData)
  return data
}

export async function updateProduct(id, body) {
  const { data } = await put(`/products/${id}`, body)
  return data
}

export async function getVendorProducts() {
  const { data } = await get('/vendors/me/products')
  if (Array.isArray(data)) return { items: data, total: data.length }
  return data || { items: [], total: 0 }
}

export async function adminUpdateProductStatus(id, status, rejection_reason) {
  const { data } = await put(`/admin/products/${id}/status`, {
    status,
    rejection_reason,
  })
  return data
}

export async function uploadProductImage(file, bucket = 'products') {
  // Prefer base64 JSON upload (no multipart middleware required on server)
  const base64 = await fileToBase64(file)
  const { data } = await post('/upload/image', {
    base64,
    mime_type: file.type || 'image/jpeg',
    bucket,
    file_name: file.name,
  })
  return data
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result || '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export function getCategoryName(categoryId, categories = []) {
  if (!categoryId) return 'Uncategorized'
  const found = categories.find((c) => c.id === categoryId)
  return found?.name || 'Uncategorized'
}

export { upload }
