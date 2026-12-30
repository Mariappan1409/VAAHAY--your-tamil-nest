import { get, post, del } from '../utils/api'

export async function getWishlist() {
  const result = await get('/wishlist')
  return result.data || []
}

export async function addToWishlist(productId) {
  const result = await post('/wishlist/items', { product_id: productId })
  return result.data
}

export async function removeFromWishlist(productId) {
  await del(`/wishlist/items/${productId}`)
}
