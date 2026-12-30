/**
 * VAAHAY Cart Routes
 *
 * GET /api/cart - Get user's cart (live server prices, batched images & vendors)
 * POST /api/cart/items - Add item to cart
 * PUT /api/cart/items/:itemId - Update quantity (strictly scoped to caller's cart)
 * DELETE /api/cart/items/:itemId - Remove item
 * DELETE /api/cart - Clear cart
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { isValidUuid, parseNonNegativeInt, parsePositiveInt } from '../utils/sanitize.js'

const router = express.Router()

// ─── helpers ────────────────────────────────────────────────────────────────

async function getOrCreateCart(profileId) {
  const { data } = await supabase
    .from('cart')
    .select('id')
    .eq('user_id', profileId)
    .maybeSingle()

  if (data) return data

  const { data: newCart, error: createErr } = await supabase
    .from('cart')
    .insert({ user_id: profileId })
    .select('id')
    .single()

  if (createErr || !newCart) {
    console.error('[cart] create error:', createErr?.message || createErr)
    throw new Error(createErr?.message || 'Failed to create cart')
  }
  return newCart
}

async function getPrimaryImagesMap(productIds) {
  if (!productIds.length) return {}
  const { data } = await supabase
    .from('product_images')
    .select('product_id, image_url, is_primary, sort_order')
    .in('product_id', productIds)
    .order('sort_order', { ascending: true })

  const grouped = {}
  for (const row of data || []) {
    if (!grouped[row.product_id]) grouped[row.product_id] = []
    grouped[row.product_id].push(row)
  }

  const out = {}
  for (const [pid, list] of Object.entries(grouped)) {
    const primary = list.find((i) => i.is_primary) || list[0]
    out[pid] = primary?.image_url || null
  }
  return out
}

// ─── routes ─────────────────────────────────────────────────────────────────

/**
 * GET /api/cart
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const cart = await getOrCreateCart(req.user.profileId)

    const { data: items, error } = await supabase
      .from('cart_items')
      .select(`
        id, product_id, vendor_id, quantity, unit_price, subtotal,
        products ( id, name, price, status, stock )
      `)
      .eq('cart_id', cart.id)

    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to fetch cart' })
    }

    const rows = items || []
    const productIds = [...new Set(rows.map((r) => r.product_id).filter(Boolean))]
    const vendorIds = [...new Set(rows.map((r) => r.vendor_id).filter(Boolean))]

    const [imagesByProduct, vendorsRes] = await Promise.all([
      getPrimaryImagesMap(productIds),
      vendorIds.length
        ? supabase.from('vendors').select('id, store_name, logo_url').in('id', vendorIds)
        : Promise.resolve({ data: [] }),
    ])

    const vendorsById = Object.fromEntries((vendorsRes.data || []).map((v) => [v.id, v]))

    const enriched = rows.map((item) => {
      const livePrice =
        item.products?.price !== undefined && item.products?.price !== null
          ? parseFloat(item.products.price)
          : parseFloat(item.unit_price)
      const liveSubtotal = Math.round(livePrice * item.quantity * 100) / 100
      const product = item.products
        ? { ...item.products, image_url: imagesByProduct[item.product_id] || null }
        : null

      return {
        ...item,
        unit_price: livePrice,
        subtotal: liveSubtotal,
        available: Boolean(item.products && item.products.status === 'APPROVED' && item.products.stock > 0),
        products: product,
        vendor: vendorsById[item.vendor_id] || null,
      }
    })

    const subtotal = Math.round(enriched.reduce((sum, i) => sum + i.subtotal, 0) * 100) / 100

    return res.status(200).json({
      success: true,
      data: {
        items: enriched,
        subtotal,
      },
    })
  } catch (err) {
    console.error('[cart] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * POST /api/cart/items
 * Body: { product_id | productId, quantity? }
 */
router.post('/items', requireAuth, async (req, res) => {
  try {
    const body = req.body || {}
    const product_id = body.product_id || body.productId
    const rawQuantity = body.quantity === undefined ? 1 : body.quantity

    if (!product_id || !isValidUuid(product_id)) {
      return res.status(400).json({ success: false, message: 'A valid product_id is required' })
    }

    const qty = parsePositiveInt(rawQuantity)
    if (qty === null || Number.isNaN(qty)) {
      return res.status(400).json({ success: false, message: 'Quantity must be a positive integer' })
    }

    const { data: product, error } = await supabase
      .from('products')
      .select('id, status, stock, price, vendor_id')
      .eq('id', product_id)
      .single()

    if (error || !product) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    if (product.status !== 'APPROVED') {
      return res.status(422).json({ success: false, message: 'Product is not available for purchase' })
    }

    const availableStock = Number(product.stock) || 0
    if (availableStock < qty) {
      return res.status(422).json({
        success: false,
        message: `Only ${availableStock} units available`,
        data: { available_stock: availableStock },
      })
    }

    const cart = await getOrCreateCart(req.user.profileId)
    const unitPrice = parseFloat(product.price)

    const { data: existing } = await supabase
      .from('cart_items')
      .select('id, quantity, unit_price')
      .eq('cart_id', cart.id)
      .eq('product_id', product_id)
      .maybeSingle()

    if (existing) {
      const newQty = existing.quantity + qty
      if (newQty > availableStock) {
        return res.status(422).json({
          success: false,
          message: `Only ${availableStock} units available`,
          data: { available_stock: availableStock },
        })
      }

      const subtotal = Math.round(newQty * unitPrice * 100) / 100
      const { data: updated, error: uErr } = await supabase
        .from('cart_items')
        .update({ quantity: newQty, unit_price: unitPrice, subtotal })
        .eq('id', existing.id)
        .eq('cart_id', cart.id)
        .select('*')
        .single()

      if (uErr) {
        return res.status(500).json({ success: false, message: 'Failed to update cart item' })
      }

      return res.status(200).json({ success: true, data: updated, message: 'Cart item quantity updated' })
    }

    const subtotal = Math.round(qty * unitPrice * 100) / 100
    const { data: item, error: iErr } = await supabase
      .from('cart_items')
      .insert({
        cart_id: cart.id,
        product_id,
        vendor_id: product.vendor_id,
        quantity: qty,
        unit_price: unitPrice,
        subtotal,
      })
      .select('*')
      .single()

    if (iErr || !item) {
      console.error('[cart/items] Insert error:', iErr)
      return res.status(500).json({ success: false, message: 'Failed to add item to cart' })
    }

    return res.status(201).json({ success: true, data: item, message: 'Item added to cart' })
  } catch (err) {
    console.error('[cart/items] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * PUT /api/cart/items/:itemId
 * Body: { quantity }
 */
router.put('/items/:itemId', requireAuth, async (req, res) => {
  try {
    const { itemId } = req.params
    if (!isValidUuid(itemId)) {
      return res.status(404).json({ success: false, message: 'Cart item not found' })
    }

    const qty = parseNonNegativeInt(req.body?.quantity)
    if (qty === null || Number.isNaN(qty)) {
      return res.status(400).json({ success: false, message: 'Quantity must be a non-negative integer' })
    }

    const cart = await getOrCreateCart(req.user.profileId)

    if (qty === 0) {
      const { error: delErr } = await supabase
        .from('cart_items')
        .delete()
        .eq('id', itemId)
        .eq('cart_id', cart.id)

      if (delErr) {
        return res.status(500).json({ success: false, message: 'Failed to remove item' })
      }

      return res.status(200).json({ success: true, message: 'Item removed from cart' })
    }

    // Strict ownership scope: must belong to req.user's cart
    const { data: item, error } = await supabase
      .from('cart_items')
      .select('id, cart_id, product_id, unit_price, products ( stock, price, status )')
      .eq('id', itemId)
      .eq('cart_id', cart.id)
      .single()

    if (error || !item) {
      return res.status(404).json({ success: false, message: 'Cart item not found' })
    }

    if (!item.products || item.products.status !== 'APPROVED') {
      return res.status(422).json({ success: false, message: 'Product is no longer available' })
    }

    const availableStock = Number(item.products.stock) || 0
    if (availableStock < qty) {
      return res.status(422).json({
        success: false,
        message: `Only ${availableStock} units available`,
        data: { available_stock: availableStock },
      })
    }

    const unitPrice = parseFloat(item.products.price ?? item.unit_price)
    const subtotal = Math.round(qty * unitPrice * 100) / 100

    const { data: updated, error: uErr } = await supabase
      .from('cart_items')
      .update({ quantity: qty, unit_price: unitPrice, subtotal })
      .eq('id', itemId)
      .eq('cart_id', cart.id)
      .select('*')
      .single()

    if (uErr || !updated) {
      return res.status(500).json({ success: false, message: 'Failed to update cart item' })
    }

    return res.status(200).json({ success: true, data: updated })
  } catch (err) {
    console.error('[cart/items] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * DELETE /api/cart/items/:itemId
 */
router.delete('/items/:itemId', requireAuth, async (req, res) => {
  try {
    const cart = await getOrCreateCart(req.user.profileId)
    const { error } = await supabase
      .from('cart_items')
      .delete()
      .eq('id', req.params.itemId)
      .eq('cart_id', cart.id)

    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to remove item' })
    }

    return res.status(200).json({ success: true, message: 'Item removed' })
  } catch (err) {
    console.error('[cart/items] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * DELETE /api/cart - Clear all items
 */
router.delete('/', requireAuth, async (req, res) => {
  try {
    const cart = await getOrCreateCart(req.user.profileId)

    const { error } = await supabase
      .from('cart_items')
      .delete()
      .eq('cart_id', cart.id)

    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to clear cart' })
    }

    return res.status(200).json({ success: true, message: 'Cart cleared' })
  } catch (err) {
    console.error('[cart] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
