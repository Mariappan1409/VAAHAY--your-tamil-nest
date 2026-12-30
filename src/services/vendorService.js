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
    compare_price: formData.compare_price ?? formData.compare_at_price,
    sku: formData.sku,
    stock: formData.stock,
    weight: formData.weight,
    status: formData.status,
    images: formData.images || [],
  }
  const { data } = await post('/products', payload)
  return data
}

export async function updateProduct(productId, formData) {
  const payload = {
    name: formData.name,
    description: formData.description,
    short_description: formData.short_description,
    category_id: formData.category_id || formData.category,
    price: formData.price,
    compare_price: formData.compare_price ?? formData.compare_at_price,
    sku: formData.sku,
    stock: formData.stock,
    weight: formData.weight,
    status: formData.status,
  }
  if (Array.isArray(formData.images)) {
    payload.images = formData.images
  }
  const { data } = await put(`/products/${productId}`, payload)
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

  const lowStockRows = items
    .filter((p) => (Number(p.stock) || 0) <= (Number(p.low_stock_threshold) || 10))
    .map((p) => ({
      ...p,
      threshold: p.low_stock_threshold || 10,
      status: (Number(p.stock) || 0) <= 0 ? 'OUT OF STOCK' : 'LOW STOCK',
    }))

  // Aggregate real per-product sales and daily/monthly series from vendor order items
  const now = Date.now()
  const dayMs = 24 * 60 * 60 * 1000
  const rangeDays =
    range === '7d' ? 7 : range === '3m' ? 90 : range === '6m' ? 180 : range === '1y' ? 365 : 30
  const cutoff = now - rangeDays * dayMs

  const byDay = {}
  const byMonth = {}
  const soldByProduct = {}
  const commissionRate = Number(profile?.commission_rate ?? 10)

  for (const order of orderList) {
    if (order.status === 'CANCELLED') continue
    const ts = order.created_at ? new Date(order.created_at).getTime() : 0
    const dayKey = String(order.created_at || '').slice(0, 10)
    const monthKey = String(order.created_at || '').slice(0, 7)
    const orderTotal = Number(order.vendor_subtotal ?? order.display_total ?? 0)
    const orderComm = Math.round(((orderTotal * commissionRate) / 100) * 100) / 100
    const orderNet = Math.round((orderTotal - orderComm) * 100) / 100

    if (dayKey && ts >= cutoff) {
      if (!byDay[dayKey]) byDay[dayKey] = { label: dayKey, sales: 0, orders: 0, revenue: 0, commission: 0 }
      byDay[dayKey].sales = Math.round((byDay[dayKey].sales + orderTotal) * 100) / 100
      byDay[dayKey].orders += 1
      byDay[dayKey].revenue = Math.round((byDay[dayKey].revenue + orderNet) * 100) / 100
      byDay[dayKey].commission = Math.round((byDay[dayKey].commission + orderComm) * 100) / 100
    }
    if (monthKey) {
      if (!byMonth[monthKey]) byMonth[monthKey] = { month: monthKey, sales: 0, orders: 0, commission: 0 }
      byMonth[monthKey].sales = Math.round((byMonth[monthKey].sales + orderTotal) * 100) / 100
      byMonth[monthKey].orders += 1
      byMonth[monthKey].commission = Math.round((byMonth[monthKey].commission + orderComm) * 100) / 100
    }

    for (const li of order.items || []) {
      const pid = li.product_id
      if (!pid) continue
      if (!soldByProduct[pid]) soldByProduct[pid] = { sold: 0, revenue: 0 }
      soldByProduct[pid].sold += Number(li.quantity || 0)
      soldByProduct[pid].revenue = Math.round((soldByProduct[pid].revenue + Number(li.subtotal || 0)) * 100) / 100
    }
  }

  const grossSales = Number(earnings.gross_sales ?? earnings.grossSales ?? 0)
  const commission = Number(earnings.commission ?? earnings.totalCommission ?? 0)
  const availableBalance = Number(
    earnings.available_balance ?? earnings.availableBalance ?? earnings.totalPending ?? 0,
  )
  const pendingBalance = Number(earnings.pending_balance ?? 0)
  const paidAmount = Number(earnings.paid_amount ?? earnings.totalPaid ?? 0)
  const refunds = Number(earnings.refunds ?? 0)

  const recentOrders = orderList.slice(0, 8).map((o) => {
    const addr = o.shipping_address || {}
    return {
      id: o.id,
      order_number: o.order_number || o.id?.slice(0, 8),
      customer: addr.full_name || 'Customer',
      country: addr.country || 'India',
      products: (o.items || []).map((i) => `${i.product_name || i.name} × ${i.quantity}`).join(', '),
      earnings: Number(o.vendor_subtotal ?? o.display_total ?? 0),
      status: (o.items || [])[0]?.status || o.status,
      date: o.created_at ? new Date(o.created_at).toLocaleDateString('en-IN') : '—',
    }
  })

  const topProducts = items
    .map((p) => ({
      id: p.id,
      name: p.name,
      sold: soldByProduct[p.id]?.sold || 0,
      revenue: soldByProduct[p.id]?.revenue || 0,
      stock: p.stock ?? 0,
    }))
    .sort((a, b) => b.revenue - a.revenue || b.sold - a.sold)
    .slice(0, 5)

  return {
    store: profile,
    range,
    kpis: [
      { id: 'sales', label: 'Total Sales', value: formatINR(grossSales), change: null },
      { id: 'orders', label: 'Orders', value: String(orderList.length), change: null },
      { id: 'products', label: 'Products', value: String(items.length), change: null },
      { id: 'pending', label: 'Pending Orders', value: String(pending.length), change: null },
      { id: 'low', label: 'Low Stock', value: String(lowStockRows.length), change: null },
      { id: 'earn', label: 'Available Balance', value: formatINR(availableBalance), change: null },
      { id: 'comm', label: 'Commission', value: formatINR(commission), change: null },
    ],
    recentOrders,
    lowStock: lowStockRows.slice(0, 6),
    topProducts,
    wallet: {
      grossSales,
      commission,
      refunds,
      availableBalance,
      pendingBalance,
      paidAmount,
    },
    salesSeries: Object.values(byDay).sort((a, b) => a.label.localeCompare(b.label)),
    monthlySales: Object.values(byMonth)
      .sort((a, b) => b.month.localeCompare(a.month))
      .slice(0, 6),
  }
}

export function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0)
}
