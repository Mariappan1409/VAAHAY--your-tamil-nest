/**
 * Vendor panel API service.
 * Mock-backed for Stage 1; swap implementations for REST/PostgreSQL later.
 * Never trust frontend financial values — server will recalculate.
 */

import {
  formatINR,
  vendorDashboardKpis,
  vendorLowStockProducts,
  vendorMonthlySales,
  vendorNotifications,
  vendorRecentOrders,
  vendorSalesSeries,
  vendorStore,
  vendorTopProducts,
  vendorWalletSummary,
} from '../data/vendor'

const delay = (ms = 280) => new Promise((resolve) => setTimeout(resolve, ms))

export async function getVendorDashboard(range = '30d') {
  await delay()
  return {
    store: vendorStore,
    kpis: vendorDashboardKpis,
    salesSeries: vendorSalesSeries[range] || vendorSalesSeries['30d'],
    monthlySales: vendorMonthlySales,
    topProducts: vendorTopProducts,
    recentOrders: vendorRecentOrders,
    lowStock: vendorLowStockProducts,
    wallet: vendorWalletSummary,
    notifications: vendorNotifications.slice(0, 5),
  }
}

export async function getVendorProfile() {
  await delay()
  return { ...vendorStore }
}

export async function getVendorNotifications() {
  await delay()
  return [...vendorNotifications]
}

export async function getProducts() {
  await delay()
  return { items: [], total: 0 }
}

export async function createProduct() {
  await delay()
  throw new Error('Product creation will be available in Stage 3.')
}

export async function updateProduct() {
  await delay()
  throw new Error('Product updates will be available in Stage 3.')
}

export async function deleteProduct() {
  await delay()
  throw new Error('Product deletion will be available in Stage 3.')
}

export async function getOrders() {
  await delay()
  return { items: vendorRecentOrders, total: vendorRecentOrders.length }
}

export async function getOrder(orderId) {
  await delay()
  const order = vendorRecentOrders.find((item) => item.id === orderId)
  if (!order) throw new Error('Order not found.')
  return order
}

export async function updateOrderStatus() {
  await delay()
  throw new Error('Order status updates will be available in Stage 5.')
}

export async function getInventory() {
  await delay()
  return { items: vendorLowStockProducts, total: vendorLowStockProducts.length }
}

export async function updateInventory() {
  await delay()
  throw new Error('Inventory updates will be available in Stage 4.')
}

export async function getCustomers() {
  await delay()
  return { items: [], total: 0 }
}

export async function getReviews() {
  await delay()
  return { items: [], total: 0 }
}

export async function replyToReview() {
  await delay()
  throw new Error('Review replies will be available in Stage 7.')
}

export async function getAnalytics(range = '30d') {
  await delay()
  return {
    salesSeries: vendorSalesSeries[range] || vendorSalesSeries['30d'],
    monthlySales: vendorMonthlySales,
    topProducts: vendorTopProducts,
  }
}

export async function getEarnings() {
  await delay()
  return { ...vendorWalletSummary, formatINR }
}

export async function getPayouts() {
  await delay()
  return { items: [], summary: vendorWalletSummary }
}

export async function requestPayout() {
  await delay()
  throw new Error('Payout requests will be available in Stage 6.')
}

export async function updateVendorProfile() {
  await delay()
  throw new Error('Store profile updates will be available in Stage 2.')
}

export { formatINR }
