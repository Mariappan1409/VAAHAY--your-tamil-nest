/**
 * VAAHAY Order Routes
 *
 * GET /api/orders - Get orders based on role (customer=own, vendor=own items, admin=all)
 * GET /api/orders/:id - Get order details with items
 * POST /api/orders - Create order from cart
 * POST /api/orders/:id/cancel - Cancel order
 * PUT /api/orders/:id/status - Vendor or admin updates order status
 * POST /api/orders/:id/items/:itemId/status - Updates parent order status (order_items has no status col)
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUser, notifyAdmins } from '../utils/notifications.js'
import { enrichOrderItemsForUser, isPlatformVendorId, fetchOrderItems } from '../utils/ownership.js'
import { updateOrderItemStatus, updateOwnedItemsStatus } from '../utils/orderItemStatus.js'

const router = express.Router()

// ─── helpers ────────────────────────────────────────────────────────────────

function generateOrderNumber() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let result = 'VAAH-'
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}

async function getOrCreateCart(profileId) {
  const { data } = await supabase
    .from('cart')
    .select('id')
    .eq('user_id', profileId)
    .maybeSingle()

  if (data) return data

  const { data: newCart } = await supabase
    .from('cart')
    .insert({ user_id: profileId })
    .select('id')
    .single()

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

async function decrementStock(productId, qty) {
  const { error: rpcErr } = await supabase.rpc('decrement_product_stock', {
    p_product_id: productId,
    p_qty: qty,
  })

  if (!rpcErr) return true

  console.error('[orders] RPC decrement failed, falling back:', rpcErr.message)
  const { data: product } = await supabase
    .from('products')
    .select('stock')
    .eq('id', productId)
    .single()

  if (!product || product.stock < qty) return false

  const { error: updErr } = await supabase
    .from('products')
    .update({ stock: product.stock - qty })
    .eq('id', productId)
    .gte('stock', qty)

  return !updErr
}

/**
 * Recalculate totals server-side from product data.
 * Builds order_items rows with product_name, commission fields (no status/variant_id).
 */
async function calculateOrderTotals(profileId) {
  const cart = await getOrCreateCart(profileId)

  const { data: cartItems } = await supabase
    .from('cart_items')
    .select(`
      id, quantity, product_id, vendor_id,
      products ( id, name, price, stock, vendor_id, status )
    `)
    .eq('cart_id', cart.id)

  if (!cartItems || cartItems.length === 0) {
    throw new Error('Cart is empty')
  }

  // Preload vendor commission rates
  const vendorIds = [...new Set(cartItems.map((i) => i.products?.vendor_id || i.vendor_id).filter(Boolean))]
  const commissionByVendor = {}
  for (const vid of vendorIds) {
    const { data: vendor } = await supabase
      .from('vendors')
      .select('commission_rate')
      .eq('id', vid)
      .single()
    commissionByVendor[vid] = parseFloat(vendor?.commission_rate ?? 10)
  }

  for (const item of cartItems) {
    const product = item.products
    if (!product) {
      throw new Error(`Product ${item.product_id} not found`)
    }
    if (product.status !== 'APPROVED') {
      throw new Error(`Product "${product.name}" is not available`)
    }
    if (product.stock < item.quantity) {
      throw new Error(`Insufficient stock for "${product.name}". Available: ${product.stock}`)
    }
  }

  let subtotal = 0
  const orderItems = []

  for (const item of cartItems) {
    const product = item.products
    const unitPrice = parseFloat(product.price)
    const lineTotal = Math.round(unitPrice * item.quantity * 100) / 100
    subtotal += lineTotal

    const vendorId = product.vendor_id
    const commissionRate = commissionByVendor[vendorId] ?? 10
    const commissionAmount = Math.round((lineTotal * commissionRate / 100) * 100) / 100
    const vendorEarning = Math.round((lineTotal - commissionAmount) * 100) / 100
    const productImage = await getPrimaryImage(product.id)

    orderItems.push({
      product_id: item.product_id,
      quantity: item.quantity,
      unit_price: unitPrice,
      subtotal: lineTotal,
      vendor_id: vendorId,
      product_name: product.name,
      product_image: productImage,
      commission_rate: commissionRate,
      commission_amount: commissionAmount,
      vendor_earning: vendorEarning,
      status: 'PLACED',
    })
  }

  const shipping = subtotal > 500 ? 0 : 40
  const tax = Math.round(subtotal * 0.05 * 100) / 100
  const total = Math.round((subtotal + shipping + tax) * 100) / 100

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    tax,
    shipping,
    total,
    orderItems,
    cartId: cart.id,
  }
}

// ─── routes ─────────────────────────────────────────────────────────────────

router.get('/', requireAuth, async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1)
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 50)
    const from = (page - 1) * limit
    const to = from + limit - 1
    const statusFilter = req.query.status

    let query = supabase
      .from('orders')
      .select('*', { count: 'exact' })

    if (req.user.role === 'customer') {
      query = query.eq('customer_id', req.user.profileId)
    } else if (req.user.role === 'vendor') {
      const { data: vendorRow } = await supabase
        .from('vendors')
        .select('id')
        .eq('profile_id', req.user.profileId)
        .single()

      if (!vendorRow) {
        return res.status(200).json({
          success: true,
          data: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        })
      }

      const { data: vendorOrderIds } = await supabase
        .from('order_items')
        .select('order_id')
        .eq('vendor_id', vendorRow.id)

      const orderIds = [...new Set((vendorOrderIds || []).map((o) => o.order_id))]
      if (orderIds.length === 0) {
        return res.status(200).json({
          success: true,
          data: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        })
      }
      query = query.in('id', orderIds)
    }

    if (statusFilter) {
      query = query.eq('status', statusFilter)
    }

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) {
      console.error('[orders] list error:', error.message)
      return res.status(500).json({ success: false, message: 'Failed to fetch orders' })
    }

    const orders = data || []
    const orderIds = orders.map((o) => o.id)
    let itemsByOrder = {}

    if (orderIds.length > 0) {
      let vendorIdFilter = null
      if (req.user.role === 'vendor') {
        const { data: vendorRow } = await supabase
          .from('vendors')
          .select('id')
          .eq('profile_id', req.user.profileId)
          .maybeSingle()
        vendorIdFilter = vendorRow?.id || null
      }

      const items = await fetchOrderItems(orderIds, { vendorId: vendorIdFilter })
      const enrichedItems = await enrichOrderItemsForUser(req.user, items)
      itemsByOrder = enrichedItems.reduce((acc, item) => {
        if (!acc[item.order_id]) acc[item.order_id] = []
        acc[item.order_id].push({
          ...item,
          vendor: item.vendors || null,
          name: item.product_name,
          image: item.product_image,
          price: item.unit_price,
        })
        return acc
      }, {})
    }

    const enriched = orders.map((order) => {
      const lineItems = itemsByOrder[order.id] || []
      const vendorSubtotal = lineItems.reduce((sum, i) => sum + Number(i.subtotal || 0), 0)
      return {
        ...order,
        items: lineItems,
        // For vendors, surface their portion as display total while keeping order.total intact
        vendor_subtotal: vendorSubtotal,
        display_total: req.user.role === 'vendor' ? vendorSubtotal : order.total,
      }
    })

    return res.status(200).json({
      success: true,
      data: enriched,
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: count ? Math.ceil(count / limit) : 0,
      },
    })
  } catch (err) {
    console.error('[orders] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params

    let orderQuery = supabase
      .from('orders')
      .select('*')
      .eq('id', id)

    if (req.user.role === 'customer') {
      orderQuery = orderQuery.eq('customer_id', req.user.profileId)
    } else if (req.user.role === 'vendor') {
      const { data: vendorRow } = await supabase
        .from('vendors')
        .select('id')
        .eq('profile_id', req.user.profileId)
        .single()

      if (vendorRow) {
        const { data: hasAccess } = await supabase
          .from('order_items')
          .select('order_id')
          .eq('vendor_id', vendorRow.id)
          .eq('order_id', id)
          .maybeSingle()

        if (!hasAccess) {
          return res.status(403).json({ success: false, message: 'Access denied - not your order' })
        }
      } else {
        return res.status(403).json({ success: false, message: 'Access denied' })
      }
    }

    const { data: order, error } = await orderQuery.single()

    if (error || !order) {
      return res.status(404).json({ success: false, message: 'Order not found' })
    }

    let vendorIdFilter = null
    if (req.user.role === 'vendor') {
      const { data: vendorRow } = await supabase
        .from('vendors')
        .select('id')
        .eq('profile_id', req.user.profileId)
        .maybeSingle()
      vendorIdFilter = vendorRow?.id || null
    }

    const items = await fetchOrderItems([id], { vendorId: vendorIdFilter })
    const enriched = await enrichOrderItemsForUser(req.user, items)
    const mappedItems = enriched.map((item) => ({
      ...item,
      vendor: item.vendors || null,
      name: item.product_name,
      image: item.product_image,
      price: Number(item.unit_price),
    }))

    const { data: payments } = await supabase
      .from('payments')
      .select('*')
      .eq('order_id', id)

    const { data: commissions } = await supabase
      .from('commissions')
      .select('*')
      .eq('order_id', id)

    return res.status(200).json({
      success: true,
      data: {
        ...order,
        items: mappedItems,
        payments: payments || [],
        commissions: commissions || [],
      },
    })
  } catch (err) {
    console.error('[orders/:id] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.post('/', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'customer') {
      return res.status(403).json({ success: false, message: 'Only customers can place orders' })
    }

    const { shipping_address, coupon_code } = req.body

    // Idempotency: resume a very recent unpaid order instead of creating duplicates on double-click
    const since = new Date(Date.now() - 2 * 60 * 1000).toISOString()
    const { data: recentUnpaid } = await supabase
      .from('orders')
      .select('*')
      .eq('customer_id', req.user.profileId)
      .eq('payment_status', 'PENDING')
      .eq('status', 'PLACED')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (recentUnpaid) {
      return res.status(200).json({
        success: true,
        data: recentUnpaid,
        message: 'Resuming unpaid order',
      })
    }

    let totals
    try {
      totals = await calculateOrderTotals(req.user.profileId)
    } catch (err) {
      return res.status(422).json({ success: false, message: err.message })
    }

    let discount = 0
    let appliedCoupon = null
    if (coupon_code) {
      const { data: coupon } = await supabase
        .from('coupons')
        .select('*')
        .eq('code', coupon_code.toUpperCase())
        .eq('is_active', true)
        .single()

      if (coupon) {
        const now = new Date().toISOString()
        if (coupon.start_date && coupon.start_date > now) {
          return res.status(422).json({ success: false, message: 'Coupon has not started yet' })
        }
        if (coupon.end_date && coupon.end_date < now) {
          return res.status(422).json({ success: false, message: 'Coupon has expired' })
        }
        if (coupon.minimum_order && totals.subtotal < parseFloat(coupon.minimum_order)) {
          return res.status(422).json({ success: false, message: `Minimum order of ${coupon.minimum_order} required` })
        }
        if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) {
          return res.status(422).json({ success: false, message: 'Coupon usage limit reached' })
        }

        if (coupon.discount_type === 'PERCENTAGE') {
          discount = Math.round((totals.subtotal * parseFloat(coupon.discount_value) / 100) * 100) / 100
          if (coupon.maximum_discount) {
            discount = Math.min(discount, parseFloat(coupon.maximum_discount))
          }
        } else {
          discount = parseFloat(coupon.discount_value)
        }
        discount = Math.min(discount, totals.subtotal)
        appliedCoupon = coupon
      }
    }

    const finalTotal = Math.round((totals.total - discount) * 100) / 100
    const orderNumber = generateOrderNumber()

    const { data: order, error: oErr } = await supabase
      .from('orders')
      .insert({
        order_number: orderNumber,
        customer_id: req.user.profileId,
        subtotal: totals.subtotal,
        discount,
        shipping: totals.shipping,
        tax: totals.tax,
        total: finalTotal,
        status: 'PLACED',
        payment_status: 'PENDING',
        payment_method: 'other',
        shipping_address: shipping_address || {},
        billing_address: shipping_address || {},
      })
      .select()
      .single()

    if (oErr || !order) {
      console.error('[orders/create] Order insert error:', oErr)
      return res.status(500).json({ success: false, message: 'Failed to create order' })
    }

    if (appliedCoupon) {
      await supabase.from('coupon_usage').insert({
        coupon_id: appliedCoupon.id,
        user_id: req.user.profileId,
        order_id: order.id,
        discount_amount: discount,
      })
      await supabase
        .from('coupons')
        .update({ used_count: (appliedCoupon.used_count || 0) + 1 })
        .eq('id', appliedCoupon.id)
    }

    let { data: orderItems, error: oiErr } = await supabase
      .from('order_items')
      .insert(totals.orderItems.map((item) => ({ ...item, order_id: order.id })))
      .select()

    // Fallback if migration 004 not applied yet (no status column)
    if (oiErr?.message?.includes('status')) {
      const withoutStatus = totals.orderItems.map(({ status: _s, ...rest }) => ({
        ...rest,
        order_id: order.id,
      }))
      const retry = await supabase.from('order_items').insert(withoutStatus).select()
      orderItems = retry.data
      oiErr = retry.error
      if (!oiErr) {
        console.warn('[orders/create] order_items.status missing — apply 004_order_item_status.sql')
      }
    }

    if (oiErr || !orderItems) {
      console.error('[orders/create] Order items error:', oiErr)
      await supabase.from('orders').delete().eq('id', order.id)
      return res.status(500).json({ success: false, message: 'Failed to create order items' })
    }

    // Create order in PENDING payment state.
    // Stock is decremented only after successful demo payment (see /payments/:id/confirm).
    // Do not insert a payment row here — initiate creates/reuses the demo payment.

    // Commissions PER order_item (order_item_id required) + SALE ledger for vendor_earning
    for (const item of orderItems) {
      const { data: commission, error: cErr } = await supabase
        .from('commissions')
        .insert({
          order_item_id: item.id,
          order_id: order.id,
          vendor_id: item.vendor_id,
          gross_amount: item.subtotal,
          commission_rate: item.commission_rate,
          commission_amount: item.commission_amount,
          vendor_amount: item.vendor_earning,
        })
        .select()
        .single()

      if (cErr) {
        console.error('[orders/create] Commission insert error:', cErr)
        continue
      }

      // vendor_ledger types: SALE | COMMISSION | REFUND | PAYOUT | ADJUSTMENT
      await supabase.from('vendor_ledger').insert({
        vendor_id: item.vendor_id,
        type: 'SALE',
        amount: item.vendor_earning,
        reference_type: 'order_item',
        reference_id: item.id,
        description: `Vendor earning for order ${order.order_number}`,
      })

      if (commission) {
        await supabase.from('vendor_ledger').insert({
          vendor_id: item.vendor_id,
          type: 'COMMISSION',
          amount: item.commission_amount,
          reference_type: 'commission',
          reference_id: commission.id,
          description: `Commission for order ${order.order_number}`,
        })
      }
    }

    // Do NOT clear cart here — cart is cleared only after successful demo payment
    // (see /payments/:id/confirm). Clearing early would lose items on payment failure.

    // Notifications: customer + owners of each product (platform → admins, vendors → their profile)
    const notifiedVendors = new Set()
    let hasPlatformItems = false
    let hasExternalVendorItems = false

    for (const item of orderItems) {
      if (await isPlatformVendorId(item.vendor_id)) {
        hasPlatformItems = true
        continue
      }
      hasExternalVendorItems = true
      if (notifiedVendors.has(item.vendor_id)) continue
      notifiedVendors.add(item.vendor_id)

      const { data: vendor } = await supabase
        .from('vendors')
        .select('profile_id')
        .eq('id', item.vendor_id)
        .maybeSingle()

      if (vendor?.profile_id) {
        await notifyUser({
          userId: vendor.profile_id,
          title: 'New order received',
          message: `New order received for your product(s) — order #${order.order_number}.`,
          type: 'order',
          data: { order_id: order.id, order_number: order.order_number },
        })
      }
    }

    await notifyUser({
      userId: req.user.profileId,
      title: 'Order placed successfully',
      message: `Your order #${order.order_number} has been placed successfully.`,
      type: 'order',
      data: { order_id: order.id, order_number: order.order_number },
    })

    if (hasPlatformItems) {
      await notifyAdmins({
        title: 'New VAAHAY product order',
        message: `Order #${order.order_number} includes VAAHAY-owned product(s) to process.`,
        type: 'order',
        data: { order_id: order.id, order_number: order.order_number, platform_owned: true },
      })
    }

    if (hasExternalVendorItems || hasPlatformItems) {
      await notifyAdmins({
        title: 'New order received',
        message: `New order #${order.order_number} was placed.`,
        type: 'order',
        data: { order_id: order.id, order_number: order.order_number },
      })
    }

    return res.status(201).json({
      success: true,
      data: order,
      message: 'Order placed successfully',
    })
  } catch (err) {
    console.error('[orders/create] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.post('/:id/cancel', requireAuth, async (req, res) => {
  try {
    const { id } = req.params

    const { data: order, error } = await supabase
      .from('orders')
      .select('status, order_number, customer_id')
      .eq('id', id)
      .eq('customer_id', req.user.profileId)
      .single()

    if (error || !order) {
      return res.status(404).json({ success: false, message: 'Order not found' })
    }

    if (order.status === 'CANCELLED') {
      return res.status(422).json({ success: false, message: 'Order is already cancelled' })
    }

    if (!['PLACED', 'CONFIRMED'].includes(order.status)) {
      return res.status(422).json({ success: false, message: `Cannot cancel order in ${order.status} status` })
    }

    const { error: uErr } = await supabase
      .from('orders')
      .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
      .eq('id', id)

    if (uErr) {
      return res.status(500).json({ success: false, message: 'Failed to cancel order' })
    }

    const { data: items } = await supabase
      .from('order_items')
      .select('product_id, quantity, vendor_id, vendors(profile_id)')
      .eq('order_id', id)

    if (items) {
      for (const item of items) {
        const { error: rpcErr } = await supabase.rpc('increment_product_stock', {
          p_product_id: item.product_id,
          p_qty: item.quantity,
        })
        if (rpcErr) {
          // Fallback: read + update
          const { data: product } = await supabase
            .from('products')
            .select('stock')
            .eq('id', item.product_id)
            .single()
          if (product) {
            await supabase
              .from('products')
              .update({ stock: product.stock + item.quantity })
              .eq('id', item.product_id)
          }
        }
      }
    }

    await notifyUser({
      userId: req.user.profileId,
      title: 'Order cancelled',
      message: `Your order #${order.order_number} has been cancelled.`,
      type: 'order',
      data: { order_id: id, order_number: order.order_number, status: 'CANCELLED' },
    })

    const seen = new Set()
    for (const item of items || []) {
      const profileId = item.vendors?.profile_id
      if (!profileId || seen.has(profileId)) continue
      seen.add(profileId)
      await notifyUser({
        userId: profileId,
        title: 'Order cancelled',
        message: `Order #${order.order_number} was cancelled by the customer.`,
        type: 'order',
        data: { order_id: id, order_number: order.order_number, status: 'CANCELLED' },
      })
    }

    return res.status(200).json({ success: true, message: 'Order cancelled' })
  } catch (err) {
    console.error('[orders/cancel] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/:id/status', requireAuth, async (req, res) => {
  try {
    const { id } = req.params
    const { status, item_id: itemId } = req.body

    if (!['super_admin', 'vendor'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden - insufficient permissions' })
    }

    // Prefer explicit item-level updates when item_id is provided
    if (itemId) {
      const result = await updateOrderItemStatus({
        user: req.user,
        orderId: id,
        itemId,
        status,
      })
      if (!result.ok) {
        return res.status(result.status).json({ success: false, message: result.message })
      }
      return res.status(200).json({ success: true, data: result.data.order, item: result.data.item })
    }

    // Order-level call: only update items the actor is allowed to process
    const result = await updateOwnedItemsStatus({
      user: req.user,
      orderId: id,
      status,
    })
    if (!result.ok) {
      return res.status(result.status).json({ success: false, message: result.message })
    }
    return res.status(200).json({
      success: true,
      data: result.data,
      updated_items: result.updated_items || [],
      message: 'Updated only items you are allowed to process',
    })
  } catch (err) {
    console.error('[orders/status] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * PUT/POST /api/orders/:id/items/:itemId/status
 * Ownership-enforced per-item status update.
 */
async function handleItemStatus(req, res) {
  try {
    const { id, itemId } = req.params
    const { status } = req.body

    if (!['super_admin', 'vendor'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden' })
    }

    const result = await updateOrderItemStatus({
      user: req.user,
      orderId: id,
      itemId,
      status,
    })
    if (!result.ok) {
      return res.status(result.status).json({ success: false, message: result.message })
    }
    return res.status(200).json({
      success: true,
      data: result.data.item,
      order: result.data.order,
    })
  } catch (err) {
    console.error('[orders/item-status] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
}

router.put('/:id/items/:itemId/status', requireAuth, handleItemStatus)
router.post('/:id/items/:itemId/status', requireAuth, handleItemStatus)

export default router
