import { get, post, put, del } from '../utils/api'

export async function getCart() {
  const { data } = await get('/cart')
  return normalizeCart(data)
}

export async function addToCart(productId, quantity = 1) {
  const { data } = await post('/cart/items', {
    product_id: productId,
    quantity,
  })
  return data
}

export async function updateCartItem(itemId, quantity) {
  const { data } = await put(`/cart/items/${itemId}`, { quantity })
  return data
}

export async function removeFromCart(itemId) {
  await del(`/cart/items/${itemId}`)
}

export async function clearCart() {
  await del('/cart')
}

export function normalizeCart(data) {
  const rawItems = data?.items || []
  const items = rawItems.map((item) => ({
    id: item.product_id || item.products?.id,
    cartItemId: item.id,
    name: item.products?.name || item.name,
    price: Number(item.unit_price ?? item.products?.price ?? item.price ?? 0),
    quantity: item.quantity,
    image: item.products?.image_url || item.image_url,
    vendor: item.vendor?.store_name || item.vendor,
    stock: item.products?.stock,
  }))
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0)
  return { items, subtotal, raw: data }
}
