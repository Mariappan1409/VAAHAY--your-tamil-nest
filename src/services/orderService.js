import { get, post, put, del } from '../utils/api'

function normalizeOrder(order) {
  if (!order) return null
  const items = (order.items || order.order_items || []).map((item) => ({
    id: item.id,
    product_id: item.product_id,
    name: item.product_name || item.name,
    image: item.product_image || item.image,
    quantity: Number(item.quantity) || 0,
    price: Number(item.unit_price ?? item.price ?? 0),
    subtotal: Number(item.subtotal ?? 0),
    vendor: item.vendor?.store_name || item.vendors?.store_name || item.vendor || null,
    vendor_id: item.vendor_id,
    status: item.status || order.status || 'PLACED',
    can_process: Boolean(item.can_process),
    is_platform_owned: Boolean(item.is_platform_owned),
    owner_type: item.owner_type,
  }))

  const shipping = order.shipping_address || order.address || {}
  const status = order.status || 'PLACED'
  const steps = buildTrackingSteps(status, order.created_at || order.createdAt)

  return {
    ...order,
    id: order.id,
    order_number: order.order_number,
    createdAt: order.created_at || order.createdAt,
    created_at: order.created_at || order.createdAt,
    status,
    payment_status: order.payment_status,
    total: Number(order.total || 0),
    items,
    address: {
      line1: shipping.line1 || shipping.address_line1 || '',
      city: shipping.city || '',
      state: shipping.state || '',
      pincode: shipping.pincode || shipping.postal_code || '',
      country: shipping.country || 'India',
      full_name: shipping.full_name || '',
      phone: shipping.phone || '',
    },
    trackingSteps: order.trackingSteps || steps,
  }
}

function buildTrackingSteps(status, createdAt) {
  const flow = ['PLACED', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED']
  const currentIdx = Math.max(0, flow.indexOf(String(status || 'PLACED').toUpperCase()))
  return flow.map((label, idx) => ({
    label,
    completed: idx <= currentIdx,
    at: idx === 0 ? createdAt : idx <= currentIdx ? createdAt : null,
  }))
}

export async function createOrder(orderData) {
  const { data } = await post('/orders', {
    shipping_address: orderData.shipping_address || orderData.shippingAddress,
    coupon_code: orderData.coupon_code || orderData.couponCode,
  })
  return data
}

export async function getOrders() {
  const { data } = await get('/orders')
  const list = Array.isArray(data) ? data : data?.items || []
  return list.map(normalizeOrder)
}

export async function getOrderById(id) {
  const { data } = await get(`/orders/${id}`)
  return normalizeOrder(data)
}

export async function updateOrderStatus(id, status, trackingNumber) {
  const payload = { status }
  if (trackingNumber) payload.tracking_number = trackingNumber
  const { data } = await put(`/orders/${id}/status`, payload)
  return data
}

export async function updateOrderItemStatus(orderId, itemId, status) {
  const { data } = await put(`/orders/${orderId}/items/${itemId}/status`, { status })
  return data
}

export async function getAddresses() {
  const { data } = await get('/addresses')
  return Array.isArray(data) ? data : data?.items || []
}

export async function saveAddress(address) {
  if (address.id) {
    const { data } = await put(`/addresses/${address.id}`, address)
    return data
  }
  const { data } = await post('/addresses', address)
  return data
}

export async function deleteAddress(addressId) {
  await del(`/addresses/${addressId}`)
}

export async function getPaymentConfig() {
  const { data } = await get('/payments/config')
  return data || { demo: false }
}

export async function initiatePayment(orderId, method = 'other') {
  const mapped =
    method === 'card' || method === 'credit_card'
      ? 'credit_card'
      : method === 'upi'
        ? 'upi'
        : method === 'cod'
          ? 'cod'
          : 'other'
  const { data } = await post('/payments/initiate', {
    order_id: orderId,
    method: mapped,
  })
  return data
}

export async function confirmPayment(paymentId) {
  const { data } = await post(`/payments/${paymentId}/confirm`)
  return data
}

export async function failPayment(paymentId) {
  const { data } = await post(`/payments/${paymentId}/fail`)
  return data
}

export async function getOrderPayments(orderId) {
  const { data } = await get(`/payments/order/${orderId}`)
  return data || []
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
