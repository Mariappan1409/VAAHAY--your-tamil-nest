import { get, post, put, del } from '../utils/api'
import { formatINR } from './vendorService'

// Re-export formatINR so existing imports from vendorService still work
export { formatINR }

// Helper to build query params
function buildParams(params) {
 const search = new URLSearchParams()
 Object.entries(params).forEach(([key, value]) => {
 if (value !== undefined && value !== null && value !== '') {
 search.set(key, value)
 }
 })
 const qs = search.toString()
 return qs ? `?${qs}` : ''
}

// Dashboard & Analytics
export async function getAdminDashboard(range = '30d') {
 const { data } = await get(`/api/admin/dashboard?range=${range}`)
 return data || {}
}

export async function getAdminAnalytics(range = '30d') {
 const salesRange = range === '6m' || range === '3m' || range === '1y' ? '90d' : range
 const [sales, vendors] = await Promise.all([
 get(`/api/admin/analytics/sales?range=${salesRange}`),
 get('/api/admin/analytics/vendors'),
 ])
 return {
 series: sales.data?.series || [],
 totalSales: sales.data?.totalSales || 0,
 totalOrders: sales.data?.totalOrders || 0,
 vendors: vendors.data || [],
 }
}

// Vendors
export async function getVendors(filters = {}) {
 const result = await get(`/api/admin/vendors${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function getVendorById(vendorId) {
 const { data } = await get(`/api/admin/vendors/${vendorId}`)
 return data || null
}

export async function updateVendorStatus(vendorId, status) {
 const { data } = await put(`/api/admin/vendors/${vendorId}/status`, { status })
 return data
}

export async function approveVendor(vendorId) {
 const { data } = await put(`/api/admin/vendors/${vendorId}/approve`, {})
 return data
}

export async function rejectVendor(vendorId) {
 const { data } = await put(`/api/admin/vendors/${vendorId}/reject`, {})
 return data
}

export async function getVendorApplications(filters = {}) {
 const result = await get(`/api/admin/vendor-applications${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function reviewVendorApplication(applicationId, decision, reason) {
 const { data } = await post(`/api/admin/vendor-applications/${applicationId}/review`, {
 decision,
 reason,
 })
 return data
}

// Products
export async function getAdminProducts(filters = {}) {
 const result = await get(`/api/admin/products${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function getAdminProductById(productId) {
 const { data } = await get(`/api/admin/products/${productId}`)
 return data || null
}

export async function updateProductStatus(productId, status) {
 const { data } = await put(`/api/admin/products/${productId}/status`, { status })
 return data
}

export async function createAdminProduct(productData) {
 const { data } = await post('/api/admin/products', productData)
 return data
}

export async function updateProduct(productId, updates) {
 const { data } = await put(`/api/admin/products/${productId}`, updates)
 return data
}

// Orders
export async function getAdminOrders(filters = {}) {
 const result = await get(`/api/admin/orders${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function getAdminOrderById(orderId) {
 const { data } = await get(`/api/admin/orders/${orderId}`)
 return data || null
}

export async function updateOrderStatus(orderId, status, note) {
 const { data } = await put(`/api/admin/orders/${orderId}/status`, { status, note })
 return data
}

export async function updateOrderItemStatus(orderId, itemId, status) {
 const result = await put(`/api/admin/orders/${orderId}/items/${itemId}/status`, { status })
 return result
}

export async function getAdminInventory(filters = {}) {
 const result = await get(`/api/admin/inventory${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function updateAdminInventory(productId, stock) {
 const { data } = await put(`/api/admin/inventory/${productId}`, { stock })
 return data
}

// Customers
export async function getCustomers(filters = {}) {
 const result = await get(`/api/admin/customers${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function getCustomerById(customerId) {
 const { data } = await get(`/api/admin/customers/${customerId}`)
 return data || null
}

export async function updateCustomerStatus(customerId, status) {
 const { data } = await put(`/api/admin/customers/${customerId}/status`, { status })
 return data
}

// Reviews
export async function getAdminReviews(filters = {}) {
 const result = await get(`/api/admin/reviews${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function moderateReview(reviewId, action) {
 const { data } = await put(`/api/admin/reviews/${reviewId}/status`, { status: action })
 return data
}

// Commissions
export async function getCommissions(filters = {}) {
 const result = await get(`/api/admin/commissions${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function getCommissionRules() {
 const { data } = await get('/api/admin/commission-rules')
 return data || {}
}

export async function updateCommissionRules(rules) {
 const { data } = await put('/api/admin/commission-rules', rules)
 return data
}

// Withdrawals / Payouts
export async function getWithdrawals(filters = {}) {
 const result = await get(`/api/admin/payouts${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function getPayments(filters = {}) {
 const result = await get(`/api/admin/payments${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function processWithdrawal(withdrawalId, status, note) {
 const { data } = await put(`/api/admin/payouts/${withdrawalId}/status`, {
 status,
 notes: note,
 })
 return data
}

// Coupons
export async function getCoupons(filters = {}) {
 const result = await get(`/api/admin/coupons${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function createCoupon(coupon) {
 const { data } = await post('/api/admin/coupons', coupon)
 return data
}

export async function updateCoupon(couponId, updates) {
 const { data } = await put(`/api/admin/coupons/${couponId}`, updates)
 return data
}

export async function deleteCoupon(couponId) {
 await del(`/api/admin/coupons/${couponId}`)
}

// Categories
export async function getAdminCategories() {
 const { data } = await get('/api/admin/categories')
 return data || []
}

export async function createCategory(category) {
 const { data } = await post('/api/admin/categories', category)
 return data
}

export async function updateCategory(categoryId, updates) {
 const { data } = await put(`/api/admin/categories/${categoryId}`, updates)
 return data
}

export async function deleteCategory(categoryId) {
 await del(`/api/admin/categories/${categoryId}`)
}

// Banners
export async function getBanners(filters = {}) {
 const result = await get(`/api/admin/banners${buildParams(filters)}`)
 return { items: result.data || [], total: result.total || 0 }
}

export async function createBanner(banner) {
 const { data } = await post('/api/admin/banners', banner)
 return data
}

export async function updateBanner(bannerId, updates) {
 const { data } = await put(`/api/admin/banners/${bannerId}`, updates)
 return data
}

export async function deleteBanner(bannerId) {
 await del(`/api/admin/banners/${bannerId}`)
}

// Settings / Content
export async function getSettings() {
 const { data } = await get('/api/admin/settings')
 return data || {}
}

export async function updateSettings(settings) {
 const { data } = await put('/api/admin/settings', settings)
 return data
}

// Notifications
export async function getAdminNotifications(filters = {}) {
  const result = await get(`/api/admin/notifications${buildParams(filters)}`)
  const items = Array.isArray(result.data) ? result.data : []
  return {
    items,
    unreadCount: result.unreadCount ?? items.filter((n) => !n.read).length,
    total: result.total || items.length,
  }
}

export async function markAdminNotificationRead(notificationId) {
  const { data } = await put(`/api/admin/notifications/${notificationId}/read`)
  return data
}

export async function sendAdminNotification(notification) {
  const { data } = await post('/api/admin/notifications', notification)
  return data
}

// Reports
export async function getReports(type, filters = {}) {
 const params = typeof filters === 'string' ? { range: filters } : filters
 const { data } = await get(`/api/admin/reports/${encodeURIComponent(type)}${buildParams(params)}`)
 return data || {}
}
