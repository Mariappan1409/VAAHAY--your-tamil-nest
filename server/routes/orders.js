/**
 * VAAHAY Order Routes
 *
 * GET /api/orders - Get orders based on role (customer=own, vendor=own items, super_admin=all)
 * GET /api/orders/:id - Get order details with ownership-scoped items & commissions
 * POST /api/orders - Create order from cart (server-side price/stock/coupon calculation)
 * POST /api/orders/:id/cancel - Cancel own order (safe inventory restoration only if decremented)
 * PUT /api/orders/:id/status - Vendor or super_admin updates owned items' status
 * PUT/POST /api/orders/:id/items/:itemId/status - Per-item ownership-enforced status update
 */

import crypto from 'crypto'
import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUser, notifyAdmins } from '../utils/notifications.js'
import { enrichOrderItemsForUser, isPlatformVendorId, fetchOrderItems } from '../utils/ownership.js'
import { updateOrderItemStatus, updateOwnedItemsStatus } from '../utils/orderItemStatus.js'
import { isValidUuid, parsePagination } from '../utils/sanitize.js'

const router = express.Router()

// ─── helpers ────────────────────────────────────────────────────────────────

function generateOrderNumber() {
  const token = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 8)
  return `VAAH-${token}`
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

async function getPrimaryImagesMap(productIds) {
  if (!productIds.length) return {}
  const { data } = await supabase
    .from('product_images')
    .select('product_id, image_url, is_primary, sort_order')
    .in('product_id', productIds)
    .order('sort_order', { ascending: true })

  const byProduct = {}
  for (const row of data || []) {
    if (!byProduct[row.product_id]) byProduct[row.product_id] = []
    byProduct[row.product_id].push(row)
  }

  const out = {}
  for (const [pid, list] of Object.entries(byProduct)) {
    const primary = list.find((i) => i.is_primary) || list[0]
    out[pid] = primary?.image_url || null
  }
  return out
}

function normalizeShippingAddress(raw) {
  if (!raw || typeof raw !== 'object') return null
  const full_name = String(raw.full_name || raw.name || '').trim()
  const phone = String(raw.phone || '').trim()
  const address_line1 = String(raw.address_line1 || raw.line1 || raw.address || '').trim()
  const address_line2 = raw.address_line2 || raw.line2 ? String(raw.address_line2 || raw.line2).trim() : null
  const city = String(raw.city || '').trim()
  const state = String(raw.state || '').trim()
  const postal_code = String(raw.postal_code || raw.pincode || raw.postalCode || raw.zip || '').trim()
  const country = String(raw.country || 'India').trim()

  if (!full_name || !address_line1 || !city || !state || !postal_code) {
    return null
  }

  return {
    full_name,
    phone,
    address_line1,
    line1: address_line1,
    address_line2,
    city,
    state,
    postal_code,
    pincode: postal_code,
    country,
  }
}

/**
 * Recalculate totals server-side from live product data.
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

  const vendorIds = [...new Set(cartItems.map((i) => i.products?.vendor_id || i.vendor_id).filter(Boolean))]
  const productIds = [...new Set(cartItems.map((i) => i.product_id).filter(Boolean))]

  const [{ data: vendorRows }, imagesByProduct] = await Promise.all([
    vendorIds.length
      ? supabase.from('vendors').select('id, commission_rate, status').in('id', vendorIds)
      : Promise.resolve({ data: [] }),
    getPrimaryImagesMap(productIds),
  ])

  const vendorMap = Object.fromEntries((vendorRows || []).map((v) => [v.id, v]))

  for (const item of cartItems) {
    const product = item.products
    if (!product) {
      throw new Error(`Product ${item.product_id} not found`)
    }
    if (product.status !== 'APPROVED') {
      throw new Error(`Product "${product.name}" is not available`)
    }
    if (vendorMap[product.vendor_id]?.status && vendorMap[product.vendor_id].status !== 'APPROVED') {
      throw new Error(`Seller for "${product.name}" is currently unavailable`)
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
    const commissionRate = parseFloat(vendorMap[vendorId]?.commission_rate ?? 10)
    const commissionAmount = Math.round(((lineTotal * commissionRate) / 100) * 100) / 100
    const vendorEarning = Math.round((lineTotal - commissionAmount) * 100) / 100
    const productImage = imagesByProduct[product.id] || null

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
    const { page, limit, from, to } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 50 })
    const statusFilter = req.query.status

    let query = supabase.from('orders').select('*', { count: 'exact' })
    let vendorIdFilter = null

    if (req.user.role === 'customer') {
      query = query.eq('customer_id', req.user.profileId)
    } else if (req.user.role === 'vendor') {
      const { data: vendorRow } = await supabase
        .from('vendors')
        .select('id, status')
        .eq('profile_id', req.user.profileId)
        .maybeSingle()

      if (!vendorRow || vendorRow.status !== 'APPROVED') {
        return res.status(200).json({
          success: true,
          data: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        })
      }

      vendorIdFilter = vendorRow.id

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
      const vendorSubtotal = Math.round(
        lineItems.reduce((sum, i) => sum + Number(i.subtotal || 0), 0) * 100,
      ) / 100
      return {
        ...order,
        items: lineItems,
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
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Order not found' })
    }

    let orderQuery = supabase.from('orders').select('*').eq('id', id)
    let vendorIdFilter = null

    if (req.user.role === 'customer') {
      orderQuery = orderQuery.eq('customer_id', req.user.profileId)
    } else if (req.user.role === 'vendor') {
      const { data: vendorRow } = await supabase
        .from('vendors')
        .select('id, status')
        .eq('profile_id', req.user.profileId)
        .maybeSingle()

      if (!vendorRow || vendorRow.status !== 'APPROVED') {
        return res.status(403).json({ success: false, message: 'Access denied' })
      }

      const { data: hasAccess } = await supabase
        .from('order_items')
        .select('order_id')
        .eq('vendor_id', vendorRow.id)
        .eq('order_id', id)
        .maybeSingle()

      if (!hasAccess) {
        return res.status(403).json({ success: false, message: 'Access denied - not your order' })
      }
      vendorIdFilter = vendorRow.id
    }

    const { data: order, error } = await orderQuery.single()

    if (error || !order) {
      return res.status(404).json({ success: false, message: 'Order not found' })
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

    // Scope payments & commissions strictly by role so vendors never see other vendors' financials
    let payments = []
    if (req.user.role === 'customer' || req.user.role === 'super_admin') {
      const { data: paymentRows } = await supabase.from('payments').select('*').eq('order_id', id)
      payments = paymentRows || []
    }

    let commissions = []
    if (req.user.role === 'super_admin') {
      const { data: commRows } = await supabase.from('commissions').select('*').eq('order_id', id)
      commissions = commRows || []
    } else if (req.user.role === 'vendor' && vendorIdFilter) {
      const { data: commRows } = await supabase
        .from('commissions')
        .select('*')
        .eq('order_id', id)
        .eq('vendor_id', vendorIdFilter)
      commissions = commRows || []
    }

    const vendorSubtotal = Math.round(
      mappedItems.reduce((sum, i) => sum + Number(i.subtotal || 0), 0) * 100,
    ) / 100

    return res.status(200).json({
      success: true,
      data: {
        ...order,
        items: mappedItems,
        vendor_subtotal: req.user.role === 'vendor' ? vendorSubtotal : undefined,
        display_total: req.user.role === 'vendor' ? vendorSubtotal : order.total,
        payments,
        commissions,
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

    const { shipping_address, address_id, coupon_code } = req.body || {}

    let resolvedAddress = normalizeShippingAddress(shipping_address)
    if (!resolvedAddress && address_id && isValidUuid(address_id)) {
      const { data: savedAddr } = await supabase
        .from('addresses')
        .select('*')
        .eq('id', address_id)
        .eq('user_id', req.user.profileId)
        .maybeSingle()
      if (savedAddr) {
        resolvedAddress = normalizeShippingAddress(savedAddr)
      }
    }

    if (!resolvedAddress) {
      return res.status(400).json({
        success: false,
        message: 'A complete shipping address (full_name, address_line1, city, state, postal_code) is required',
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
    if (coupon_code && String(coupon_code).trim()) {
      const normalizedCode = String(coupon_code).toUpperCase().trim()
      const { data: coupon } = await supabase
        .from('coupons')
        .select('*')
        .eq('code', normalizedCode)
        .eq('status', 'ACTIVE')
        .maybeSingle()

      if (!coupon) {
        return res.status(422).json({ success: false, message: 'Invalid or inactive coupon code' })
      }

      const now = new Date().toISOString()
      if (coupon.start_date && coupon.start_date > now) {
        return res.status(422).json({ success: false, message: 'Coupon has not started yet' })
      }
      if (coupon.end_date && coupon.end_date < now) {
        return res.status(422).json({ success: false, message: 'Coupon has expired' })
      }

      // Determine eligible subtotal (vendor- or product-restricted if configured)
      let eligibleItems = totals.orderItems
      if (coupon.vendor_id) {
        eligibleItems = eligibleItems.filter((item) => item.vendor_id === coupon.vendor_id)
      }
      if (Array.isArray(coupon.applicable_products) && coupon.applicable_products.length > 0) {
        const allowedSet = new Set(coupon.applicable_products)
        eligibleItems = eligibleItems.filter((item) => allowedSet.has(item.product_id))
      }
      if (eligibleItems.length === 0) {
        return res.status(422).json({
          success: false,
          message: 'This coupon does not apply to any items in your cart',
        })
      }

      const eligibleSubtotal = Math.round(
        eligibleItems.reduce((sum, i) => sum + i.subtotal, 0) * 100,
      ) / 100

      if (coupon.minimum_order && eligibleSubtotal < parseFloat(coupon.minimum_order)) {
        return res.status(422).json({
          success: false,
          message: `Minimum order of ${coupon.minimum_order} required`,
        })
      }
      if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) {
        return res.status(422).json({ success: false, message: 'Coupon usage limit reached' })
      }
      if (coupon.per_customer_limit) {
        const { data: priorUsage } = await supabase
          .from('coupon_usage')
          .select('id')
          .eq('coupon_id', coupon.id)
          .eq('user_id', req.user.profileId)
        if ((priorUsage?.length || 0) >= coupon.per_customer_limit) {
          return res.status(422).json({
            success: false,
            message: 'You have already reached the usage limit for this coupon',
          })
        }
      }

      if (String(coupon.discount_type).toUpperCase() === 'PERCENTAGE') {
        discount = Math.round(((eligibleSubtotal * parseFloat(coupon.discount_value)) / 100) * 100) / 100
        if (coupon.maximum_discount) {
          discount = Math.min(discount, parseFloat(coupon.maximum_discount))
        }
      } else {
        discount = parseFloat(coupon.discount_value)
      }
      discount = Math.min(discount, eligibleSubtotal)
      appliedCoupon = coupon
    }

    const finalTotal = Math.max(0, Math.round((totals.total - discount) * 100) / 100)

    // Idempotency: only reuse a very recent unpaid order if the cart composition and total match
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

    if (recentUnpaid && Math.abs(Number(recentUnpaid.total) - finalTotal) < 0.01) {
      const { data: recentItems } = await supabase
        .from('order_items')
        .select('product_id, quantity')
        .eq('order_id', recentUnpaid.id)

      const sig = (list) =>
        [...(list || [])]
          .map((i) => `${i.product_id}:${i.quantity}`)
          .sort()
          .join('|')

      if (sig(recentItems) === sig(totals.orderItems)) {
        return res.status(200).json({
          success: true,
          data: recentUnpaid,
          message: 'Resuming unpaid order',
        })
      }
    }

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
        shipping_address: resolvedAddress,
        billing_address: resolvedAddress,
      })
      .select()
      .single()

    if (oErr || !order) {
      console.error('[orders/create] Order insert error:', oErr)
      return res.status(500).json({ success: false, message: 'Failed to create order' })
    }

    let { data: orderItems, error: oiErr } = await supabase
      .from('order_items')
      .insert(totals.orderItems.map((item) => ({ ...item, order_id: order.id })))
      .select()

    // Fallback if migration 004 not applied yet
    if (oiErr?.message?.includes('status')) {
      const withoutStatus = totals.orderItems.map((item) => {
        const rest = { ...item, order_id: order.id }
        delete rest.status
        return rest
      })
      const retry = await supabase.from('order_items').insert(withoutStatus).select()
      orderItems = retry.data
      oiErr = retry.error
    }

    if (oiErr || !orderItems) {
      console.error('[orders/create] Order items error:', oiErr)
      await supabase.from('orders').delete().eq('id', order.id)
      return res.status(500).json({ success: false, message: 'Failed to create order items' })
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
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Order not found' })
    }

    const { data: order, error } = await supabase
      .from('orders')
      .select('status, payment_status, order_number, customer_id')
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

    // Sync item statuses to CANCELLED as well
    await supabase
      .from('order_items')
      .update({ status: 'CANCELLED' })
      .eq('order_id', id)

    const { data: items } = await supabase
      .from('order_items')
      .select('id, product_id, quantity, vendor_id, vendors(profile_id)')
      .eq('order_id', id)

    // Remove provisional commissions & ledger entries for the cancelled order
    const { data: cancelledComms } = await supabase
      .from('commissions')
      .select('id')
      .eq('order_id', id)
    const cancelLedgerRefs = [
      ...(items || []).map((i) => i.id),
      ...(cancelledComms || []).map((c) => c.id),
    ]
    if (cancelLedgerRefs.length > 0) {
      await supabase
        .from('vendor_ledger')
        .delete()
        .in('reference_id', cancelLedgerRefs)
        .in('type', ['SALE', 'COMMISSION'])
    }
    await supabase.from('commissions').delete().eq('order_id', id)

    // ONLY restore stock if stock was actually decremented (SALE inventory_transaction exists)
    const { data: saleTxRows } = await supabase
      .from('inventory_transactions')
      .select('product_id')
      .eq('reference_id', id)
      .eq('type', 'SALE')

    const decrementedProducts = new Set((saleTxRows || []).map((r) => r.product_id))

    if (items && decrementedProducts.size > 0) {
      for (const item of items) {
        if (!decrementedProducts.has(item.product_id)) continue

        const { error: rpcErr } = await supabase.rpc('increment_product_stock', {
          p_product_id: item.product_id,
          p_qty: item.quantity,
        })
        if (rpcErr) {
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

        // Restore OUT_OF_STOCK back to APPROVED if stock returned
        await supabase
          .from('products')
          .update({ status: 'APPROVED' })
          .eq('id', item.product_id)
          .eq('status', 'OUT_OF_STOCK')

        await supabase.from('inventory_transactions').insert({
          product_id: item.product_id,
          vendor_id: item.vendor_id,
          type: 'RETURN',
          quantity: item.quantity,
          reference_id: id,
          notes: `Stock restored after customer cancelled order ${order.order_number}`,
        })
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
    const { status, item_id: itemId } = req.body || {}

    if (!['super_admin', 'vendor'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden - insufficient permissions' })
    }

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
    const { status } = req.body || {}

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
