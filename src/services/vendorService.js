import { get, post, put, del } from '../utils/api'
import { uploadProductImage as uploadProductImageImpl } from './productService'

export { uploadProductImageImpl as uploadProductImage }

export async function getVendorProfile() {
  const { data } = await get('/vendors/me')
  return data || {}
}

export async function updateVendorProfile(updates) {
  const { data } = await put('/vendors/me', updates)
  return data
}

export async function getVendorProducts({ page = 1, limit = 50 } = {}) {
  const { data } = await get(`/vendors/me/products?page=${page}&limit=${limit}`)
  if (Array.isArray(data)) return { items: data, total: data.length }
  return {
    items: data?.items || data?.products || [],
    total: data?.total || 0,
  }
}

export async function createProduct(formData) {
  // Server route: POST /api/products (approved vendor only)
  const payload = {
    name: formData.name,
    description: formData.description,
    short_description: formData.short_description,
    category_id: formData.category_id || formData.category,
    price: formData.price,
    compare_price: formData.compare_price || formData.compare_at_price,
    sku: formData.sku,
    stock: formData.stock,
    weight: formData.weight,
    images: formData.images || [],
    is_featured: formData.is_featured || false,
  }
  const { data } = await post('/products', payload)
  return data
}

export async function updateProduct(productId, formData) {
  const { data } = await put(`/products/${productId}`, {
    name: formData.name,
    description: formData.description,
    short_description: formData.short_description,
    category_id: formData.category_id || formData.category,
    price: formData.price,
    compare_price: formData.compare_price || formData.compare_at_price,
    sku: formData.sku,
    stock: formData.stock,
    weight: formData.weight,
  })
  return data
}

export async function deleteProduct(productId) {
  await del(`/products/${productId}`)
}

export async function getOrders({ status, page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page, limit })
  if (status) params.set('status', status)
  const { data } = await get(`/orders?${params}`)
  if (Array.isArray(data)) return { items: data, total: data.length }
  return { items: data?.items || data || [], total: data?.total || 0 }
}

export async function getOrder(orderId) {
  const { data } = await get(`/orders/${orderId}`)
  return data || null
}

export async function updateOrderStatus(orderId, status, trackingNumber) {
  const payload = { status }
  if (trackingNumber) payload.tracking_number = trackingNumber
  const { data } = await put(`/orders/${orderId}/status`, payload)
  return data
}

export async function updateOrderItemStatus(orderId, itemId, status) {
  const { data } = await put(`/orders/${orderId}/items/${itemId}/status`, { status })
  return data
}

export async function getInventory({ page = 1, limit = 20 } = {}) {
  const result = await getVendorProducts({ page, limit })
  const items = (result.items || []).map((p) => ({
    id: p.id,
    product: p.name,
    sku: p.sku,
    stock: p.stock,
    status:
      p.stock <= 0 ? 'OUT OF STOCK' : p.stock <= (p.low_stock_threshold || 10) ? 'LOW STOCK' : 'IN STOCK',
  }))
  return { items, total: result.total || items.length }
}

export async function updateInventory(productId, updates) {
  const { data } = await put(`/products/${productId}/stock`, updates)
  return data
}

export async function getCustomers() {
  return { items: [], total: 0 }
}

export async function getReviews() {
  return { items: [], total: 0 }
}

export async function replyToReview() {
  throw new Error('Not implemented yet')
}

export async function getAnalytics() {
  return {}
}

export async function getEarnings() {
  const { data } = await get('/vendors/me/earnings')
  return data || {}
}

export async function getPayouts() {
  const { data } = await get('/vendors/me/payouts')
  return data || { items: [], summary: {} }
}

export async function requestPayout(amount) {
  const { data } = await post('/vendors/me/payouts', { amount })
  return data
}

export async function getNotifications() {
  const result = await get('/notifications')
  const items = Array.isArray(result.data) ? result.data : []
  return {
    items,
    unreadCount: result.unreadCount ?? items.filter((n) => !n.read).length,
  }
}

export async function markNotificationRead(notificationId) {
  const { data } = await put(`/notifications/${notificationId}/read`)
  return data
}

export async function getVendorDashboard(range = '30d') {
  const [products, orders, earnings, profile] = await Promise.all([
    getVendorProducts({ limit: 100 }).catch(() => ({ items: [], total: 0 })),
    getOrders({ limit: 50 }).catch(() => ({ items: [], total: 0 })),
    getEarnings().catch(() => ({})),
    getVendorProfile().catch(() => ({})),
  ])

  const items = products.items || []
  const orderList = orders.items || []
  const pending = orderList.filter((o) =>
    ['PLACED', 'CONFIRMED', 'PROCESSING', 'PACKED'].includes(o.status),
  )
  const lowStock = items.filter((p) => p.stock <= (p.low_stock_threshold || 10))

  return {
    store: profile,
    range,
    kpis: [
      { id: 'sales', label: 'Total Sales', value: formatINR(earnings.gross_sales || earnings.grossSales || 0), change: null },
      { id: 'orders', label: 'Orders', value: String(orderList.length), change: null },
      { id: 'products', label: 'Products', value: String(items.length), change: null },
      { id: 'pending', label: 'Pending Orders', value: String(pending.length), change: null },
      { id: 'low', label: 'Low Stock', value: String(lowStock.length), change: null },
      { id: 'earn', label: 'Available Balance', value: formatINR(earnings.available_balance || earnings.availableBalance || 0), change: null },
      { id: 'comm', label: 'Commission', value: formatINR(earnings.commission || 0), change: null },
    ],
    recentOrders: orderList.slice(0, 8),
    lowStock: lowStock.slice(0, 6),
    topProducts: items.slice(0, 5),
    wallet: {
      grossSales: earnings.gross_sales || 0,
      commission: earnings.commission || 0,
      refunds: earnings.refunds || 0,
      availableBalance: earnings.available_balance || 0,
      pendingBalance: earnings.pending_balance || 0,
      paidAmount: earnings.paid_amount || 0,
    },
    salesSeries: [],
    monthlySales: [],
  }
}

export function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0)
}
