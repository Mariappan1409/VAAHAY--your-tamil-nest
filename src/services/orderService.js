import { getStorage, setStorage } from '../utils/storage'

const ORDERS_KEY = 'vaahay_orders'
const ADDRESSES_KEY = 'vaahay_addresses'
const NOTIFICATIONS_KEY = 'vaahay_notifications'

const delay = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms))

function orderKey(userId) {
  return `${ORDERS_KEY}_${userId}`
}

function addressKey(userId) {
  return `${ADDRESSES_KEY}_${userId}`
}

function notificationKey(userId) {
  return `${NOTIFICATIONS_KEY}_${userId}`
}

export async function getOrders(userId) {
  await delay()
  return getStorage(orderKey(userId), [])
}

export async function getOrderById(userId, orderId) {
  await delay()
  const orders = getStorage(orderKey(userId), [])
  return orders.find((order) => order.id === orderId) || null
}

export async function createOrder(userId, payload) {
  await delay()
  const orders = getStorage(orderKey(userId), [])
  const order = {
    id: `ord-${Date.now()}`,
    status: 'processing',
    trackingSteps: [
      { label: 'Order placed', completed: true, at: new Date().toISOString() },
      { label: 'Packed', completed: false, at: null },
      { label: 'Shipped', completed: false, at: null },
      { label: 'Out for delivery', completed: false, at: null },
      { label: 'Delivered', completed: false, at: null },
    ],
    createdAt: new Date().toISOString(),
    ...payload,
  }

  orders.unshift(order)
  setStorage(orderKey(userId), orders)

  await addNotification(userId, {
    title: 'Order confirmed',
    message: `Your order ${order.id} has been placed successfully.`,
    type: 'order',
  })

  return order
}

export async function getAddresses(userId) {
  await delay()
  return getStorage(addressKey(userId), [])
}

export async function saveAddress(userId, address) {
  await delay()
  const addresses = getStorage(addressKey(userId), [])

  if (address.id) {
    const next = addresses.map((item) =>
      item.id === address.id ? { ...item, ...address } : item,
    )
    setStorage(addressKey(userId), next)
    return next
  }

  const created = {
    ...address,
    id: `addr-${Date.now()}`,
    isDefault: addresses.length === 0,
  }
  const next = [...addresses, created]
  setStorage(addressKey(userId), next)
  return next
}

export async function deleteAddress(userId, addressId) {
  await delay()
  const next = getStorage(addressKey(userId), []).filter(
    (item) => item.id !== addressId,
  )
  setStorage(addressKey(userId), next)
  return next
}

export async function getNotifications(userId) {
  await delay()
  return getStorage(notificationKey(userId), [])
}

export async function addNotification(userId, notification) {
  const items = getStorage(notificationKey(userId), [])
  const entry = {
    id: `ntf-${Date.now()}`,
    read: false,
    createdAt: new Date().toISOString(),
    ...notification,
  }
  const next = [entry, ...items]
  setStorage(notificationKey(userId), next)
  return entry
}

export async function markNotificationRead(userId, notificationId) {
  await delay()
  const items = getStorage(notificationKey(userId), [])
  const next = items.map((item) =>
    item.id === notificationId ? { ...item, read: true } : item,
  )
  setStorage(notificationKey(userId), next)
  return next
}
