/**
 * VAAHAY Cart Routes
 *
 * GET /api/cart - Get user's cart
 * POST /api/cart/items - Add item to cart
 * PUT /api/cart/items/:itemId - Update quantity
 * DELETE /api/cart/items/:itemId - Remove item
 * DELETE /api/cart - Clear cart
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'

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

async function getPrimaryImage(productId) {
  const { data } = await supabase
    .from('product_images')
    .select('image_url, is_primary, sort_order')
    .eq('product_id', productId)
    .order('sort_order', { ascending: true })

  if (!data || data.length === 0) return null
  const primary = data.find((i) => i.is_primary) || data[0]
  return primary.image_url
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

    const enriched = await Promise.all(
      (items || []).map(async (item) => {
        const image_url = await getPrimaryImage(item.product_id)
        const product = item.products
          ? { ...item.products, image_url }
          : null

        const { data: vendorRow } = await supabase
          .from('vendors')
          .select('id, store_name, logo_url')
          .eq('id', item.vendor_id)
          .maybeSingle()

        return {
          ...item,
          products: product,
          vendor: vendorRow || null,
        }
      }),
    )

    return res.status(200).json({
      success: true,
      data: {
        items: enriched,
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
    const product_id = req.body.product_id || req.body.productId
    const { quantity = 1 } = req.body

    if (!product_id) {
      return res.status(400).json({ success: false, message: 'product_id is required' })
    }

    const qty = Math.max(parseInt(quantity) || 1, 1)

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

    const availableStock = product.stock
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

      const subtotal = Math.round(newQty * parseFloat(existing.unit_price) * 100) / 100
      const { data: updated, error: uErr } = await supabase
        .from('cart_items')
        .update({ quantity: newQty, subtotal })
        .eq('id', existing.id)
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
    const { quantity } = req.body

    const qty = parseInt(quantity)
    if (isNaN(qty) || qty < 0) {
      return res.status(400).json({ success: false, message: 'Quantity must be a non-negative integer' })
    }

    if (qty === 0) {
      const cart = await getOrCreateCart(req.user.profileId)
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

    const { data: item, error } = await supabase
      .from('cart_items')
      .select('product_id, unit_price, products ( stock )')
      .eq('id', itemId)
      .single()

    if (error || !item) {
      return res.status(404).json({ success: false, message: 'Cart item not found' })
    }

    const availableStock = item.products?.stock ?? 0

    if (availableStock < qty) {
      return res.status(422).json({
        success: false,
        message: `Only ${availableStock} units available`,
        data: { available_stock: availableStock },
      })
    }

    const unitPrice = parseFloat(item.unit_price)
    const subtotal = Math.round(qty * unitPrice * 100) / 100

    const { data: updated, error: uErr } = await supabase
      .from('cart_items')
      .update({ quantity: qty, subtotal })
      .eq('id', itemId)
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
