/**
 * VAAHAY Wishlist Routes
 *
 * Schema: wishlist (one per user: id, user_id) -> wishlist_items (id, wishlist_id, product_id)
 *
 * GET /api/wishlist - Get user's wishlist items with product + primary image
 * POST /api/wishlist/items - Add product to wishlist
 * DELETE /api/wishlist/items/:productId - Remove product from wishlist
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { isValidUuid } from '../utils/sanitize.js'

const router = express.Router()

async function getOrCreateWishlist(profileId) {
  const { data } = await supabase
    .from('wishlist')
    .select('id')
    .eq('user_id', profileId)
    .maybeSingle()

  if (data) return data

  const { data: created, error } = await supabase
    .from('wishlist')
    .insert({ user_id: profileId })
    .select('id')
    .single()

  if (error || !created) {
    throw new Error(error?.message || 'Failed to create wishlist')
  }
  return created
}

/**
 * GET /api/wishlist
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const wishlist = await getOrCreateWishlist(req.user.profileId)

    const { data: rows, error } = await supabase
      .from('wishlist_items')
      .select(`
        id, product_id, created_at,
        products (
          id, name, price, compare_price, stock, status, category_id, vendor_id,
          vendors ( id, store_name, logo_url )
        )
      `)
      .eq('wishlist_id', wishlist.id)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('[wishlist] fetch error:', error.message)
      return res.status(500).json({ success: false, message: 'Failed to fetch wishlist' })
    }

    const items = rows || []
    const productIds = [...new Set(items.map((r) => r.product_id).filter(Boolean))]
    const imageMap = {}
    if (productIds.length) {
      const { data: images } = await supabase
        .from('product_images')
        .select('product_id, image_url, is_primary, sort_order')
        .in('product_id', productIds)
        .order('sort_order', { ascending: true })

      const byProduct = {}
      for (const img of images || []) {
        if (!byProduct[img.product_id]) byProduct[img.product_id] = []
        byProduct[img.product_id].push(img)
      }
      for (const [pid, list] of Object.entries(byProduct)) {
        const primary = list.find((i) => i.is_primary) || list[0]
        imageMap[pid] = primary?.image_url || null
      }
    }

    const enriched = items
      .filter((row) => row.products && row.products.status === 'APPROVED')
      .map((row) => ({
        ...row,
        products: {
          ...row.products,
          image_url: imageMap[row.product_id] || null,
          vendor: row.products.vendors || null,
        },
      }))

    return res.status(200).json({ success: true, data: enriched })
  } catch (err) {
    console.error('[wishlist] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * POST /api/wishlist/items
 * Body: { product_id | productId }
 */
router.post('/items', requireAuth, async (req, res) => {
  try {
    const product_id = req.body?.product_id || req.body?.productId

    if (!product_id || !isValidUuid(product_id)) {
      return res.status(400).json({ success: false, message: 'A valid product_id is required' })
    }

    const { data: product, error } = await supabase
      .from('products')
      .select('id, status')
      .eq('id', product_id)
      .single()

    if (error || !product) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    if (product.status !== 'APPROVED') {
      return res.status(422).json({ success: false, message: 'Product is not available' })
    }

    const wishlist = await getOrCreateWishlist(req.user.profileId)

    const { data: existing } = await supabase
      .from('wishlist_items')
      .select('id')
      .eq('wishlist_id', wishlist.id)
      .eq('product_id', product_id)
      .maybeSingle()

    if (existing) {
      return res.status(409).json({ success: false, message: 'Product already in wishlist' })
    }

    const { data, error: iErr } = await supabase
      .from('wishlist_items')
      .insert({ wishlist_id: wishlist.id, product_id })
      .select()
      .single()

    if (iErr || !data) {
      console.error('[wishlist] insert error:', iErr?.message)
      return res.status(500).json({ success: false, message: 'Failed to add to wishlist' })
    }

    return res.status(201).json({ success: true, data, message: 'Added to wishlist' })
  } catch (err) {
    console.error('[wishlist] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * DELETE /api/wishlist/items/:productId
 */
router.delete('/items/:productId', requireAuth, async (req, res) => {
  try {
    const { productId } = req.params
    if (!isValidUuid(productId)) {
      return res.status(400).json({ success: false, message: 'Invalid product id' })
    }

    const wishlist = await getOrCreateWishlist(req.user.profileId)
    const { error } = await supabase
      .from('wishlist_items')
      .delete()
      .eq('wishlist_id', wishlist.id)
      .eq('product_id', productId)

    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to remove from wishlist' })
    }

    return res.status(200).json({ success: true, message: 'Removed from wishlist' })
  } catch (err) {
    console.error('[wishlist] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
