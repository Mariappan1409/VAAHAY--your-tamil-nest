/**
 * VAAHAY Payment Routes
 *
 * Schema: method IN (credit_card, debit_card, upi, net_banking, wallet, cod, other)
 *         status IN (PENDING, SUCCESS, FAILED, CANCELLED, REFUNDED)
 * Order.payment_status uses PENDING/PAID/FAILED/REFUNDED.
 * Production refuses simulated payment confirmation; COD leaves payment_status = PENDING.
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUser, notifyAdmins } from '../utils/notifications.js'
import { demoPaymentsAllowed } from '../utils/paymentsMode.js'
import { isValidUuid } from '../utils/sanitize.js'

const router = express.Router()

const METHOD_MAP = {
  card: 'credit_card',
  credit_card: 'credit_card',
  debit_card: 'debit_card',
  upi: 'upi',
  net_banking: 'net_banking',
  wallet: 'wallet',
  cod: 'cod',
  other: 'other',
  demo: 'other',
  DEMO: 'other',
  CARD: 'credit_card',
  COD: 'cod',
  UPI: 'upi',
}

function normalizeMethod(method) {
  if (!method) return 'other'
  return METHOD_MAP[method] || METHOD_MAP[String(method).toLowerCase()] || 'other'
}

async function decrementStock(productId, qty) {
  const { error: rpcErr } = await supabase.rpc('decrement_product_stock', {
    p_product_id: productId,
    p_qty: qty,
  })

  if (!rpcErr) {
    const { data: product } = await supabase
      .from('products')
      .select('stock')
      .eq('id', productId)
      .single()
    if (product && product.stock <= 0) {
      await supabase
        .from('products')
        .update({ status: 'OUT_OF_STOCK' })
        .eq('id', productId)
        .eq('status', 'APPROVED')
    }
    return true
  }

  // If the RPC explicitly reported insufficient stock, do not bypass it with a non-atomic fallback
  if (/insufficient stock/i.test(rpcErr.message || '')) {
    return false
  }

  console.error('[payments] RPC decrement failed, falling back:', rpcErr.message)
  const { data: product } = await supabase
    .from('products')
    .select('stock')
    .eq('id', productId)
    .single()

  if (!product || product.stock < qty) return false

  const { data: updatedRows, error: updErr } = await supabase
    .from('products')
    .update({ stock: product.stock - qty })
    .eq('id', productId)
    .gte('stock', qty)
    .select('id, stock')

  if (updErr || !updatedRows || updatedRows.length === 0) return false

  if (updatedRows[0].stock <= 0) {
    await supabase
      .from('products')
      .update({ status: 'OUT_OF_STOCK' })
      .eq('id', productId)
      .eq('status', 'APPROVED')
  }

  return true
}

async function rollbackStock(decrementedItems) {
  for (const item of decrementedItems) {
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
    await supabase
      .from('products')
      .update({ status: 'APPROVED' })
      .eq('id', item.product_id)
      .eq('status', 'OUT_OF_STOCK')
  }
}

/**
 * Atomically reserve/decrement stock for all items in an order.
 * If ANY item lacks stock (e.g. concurrent purchase), rolls back all prior decrements
 * and returns { ok: false, message }.
 */
async function applyPaidInventory(orderId) {
  // Prevent double inventory deduction for the same order
  const { data: existingSales } = await supabase
    .from('inventory_transactions')
    .select('id')
    .eq('reference_id', orderId)
    .eq('type', 'SALE')
    .limit(1)

  if (existingSales && existingSales.length > 0) {
    return { ok: true, alreadyApplied: true }
  }

  const { data: items } = await supabase
    .from('order_items')
    .select('id, product_id, product_name, vendor_id, quantity')
    .eq('order_id', orderId)

  const decremented = []

  for (const item of items || []) {
    const ok = await decrementStock(item.product_id, item.quantity)
    if (!ok) {
      await rollbackStock(decremented)
      return {
        ok: false,
        message: `Insufficient stock for "${item.product_name || 'product'}". Order cannot be confirmed.`,
      }
    }
    decremented.push(item)
  }

  for (const item of decremented) {
    await supabase.from('inventory_transactions').insert({
      product_id: item.product_id,
      vendor_id: item.vendor_id,
      type: 'SALE',
      quantity: -item.quantity,
      reference_id: orderId,
      notes: `Sale after confirmation for order ${orderId}`,
    })
  }

  return { ok: true, alreadyApplied: false }
}

async function clearCustomerCart(profileId) {
  if (!profileId) return
  const { data: cart } = await supabase
    .from('cart')
    .select('id')
    .eq('user_id', profileId)
    .maybeSingle()
  if (cart?.id) {
    await supabase.from('cart_items').delete().eq('cart_id', cart.id)
  }
}

router.get('/config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  return res.json({ success: true, data: { demo: demoPaymentsAllowed() } })
})

router.post('/initiate', requireAuth, async (req, res) => {
  try {
    const { order_id, method } = req.body || {}

    if (!order_id || !isValidUuid(order_id)) {
      return res.status(400).json({ success: false, message: 'A valid order_id is required' })
    }

    const { data: order, error } = await supabase
      .from('orders')
      .select('id, order_number, customer_id, total, status, payment_status, payment_method')
      .eq('id', order_id)
      .eq('customer_id', req.user.profileId)
      .single()

    if (error || !order) {
      return res.status(404).json({ success: false, message: 'Order not found' })
    }

    if (order.status === 'CANCELLED') {
      return res.status(422).json({ success: false, message: 'Cannot pay for a cancelled order' })
    }

    if (order.payment_status === 'PAID') {
      return res.status(422).json({ success: false, message: 'Order is already paid' })
    }

    const payMethod = normalizeMethod(method)

    if (payMethod === 'cod') {
      // Idempotency guard: prevent double COD confirmation & double stock decrement
      const { data: existingCod } = await supabase
        .from('payments')
        .select('*')
        .eq('order_id', order_id)
        .eq('method', 'cod')
        .in('status', ['PENDING', 'SUCCESS'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (existingCod && order.status !== 'PLACED') {
        return res.status(200).json({
          success: true,
          data: existingCod,
          message: 'Cash on delivery order is already confirmed.',
        })
      }

      // Reserve inventory BEFORE confirming COD order to prevent concurrent overselling
      const inv = await applyPaidInventory(order_id)
      if (!inv.ok) {
        return res.status(409).json({ success: false, message: inv.message })
      }

      const simulated = demoPaymentsAllowed()
      const { data: payment, error: payErr } = await supabase
        .from('payments')
        .insert({
          order_id,
          amount: order.total,
          method: 'cod',
          status: simulated ? 'SUCCESS' : 'PENDING',
          transaction_id: `cod-${Date.now()}`,
          gateway_response: {
            simulated,
            label: simulated ? 'SIMULATED_COD' : 'COD',
            collected: false,
          },
        })
        .select()
        .single()

      if (payErr) {
        console.error('[payments/initiate] COD error:', payErr)
        return res.status(500).json({ success: false, message: 'Payment failed' })
      }

      await supabase
        .from('orders')
        .update({
          payment_status: simulated ? 'PAID' : 'PENDING',
          payment_method: 'cod',
          status: 'CONFIRMED',
          updated_at: new Date().toISOString(),
        })
        .eq('id', order_id)

      await supabase
        .from('order_items')
        .update({ status: 'CONFIRMED' })
        .eq('order_id', order_id)
        .eq('status', 'PLACED')

      await clearCustomerCart(req.user.profileId)

      const orderNumber = order.order_number || order_id

      await notifyUser({
        userId: req.user.profileId,
        title: simulated ? 'Simulated COD recorded' : 'Cash on delivery confirmed',
        message: simulated
          ? `Simulated COD recorded for order #${orderNumber}. No money was collected.`
          : `Cash on delivery placed for order #${orderNumber}. Payment is still pending.`,
        type: 'payment',
        data: { order_id, order_number: orderNumber },
      })
      await notifyUser({
        userId: req.user.profileId,
        title: 'Order confirmed',
        message: `Your order #${orderNumber} has been confirmed.`,
        type: 'order',
        data: { order_id, order_number: orderNumber, status: 'CONFIRMED' },
      })
      await notifyAdmins({
        title: simulated ? 'Simulated COD received' : 'COD order confirmed',
        message: simulated
          ? `Simulated COD recorded for order #${orderNumber}.`
          : `COD order #${orderNumber} is confirmed and unpaid.`,
        type: 'payment',
        data: { order_id, order_number: orderNumber },
      })

      return res.status(200).json({
        success: true,
        data: payment || { method: 'cod', status: simulated ? 'SUCCESS' : 'PENDING', order_id },
        message: simulated
          ? 'Simulated cash on delivery recorded. No money was collected.'
          : 'Order placed. Cash on delivery is unpaid until it is collected.',
      })
    }

    if (!demoPaymentsAllowed()) {
      return res.status(503).json({
        success: false,
        message: 'Card and UPI payments are not connected. No charge was made.',
      })
    }

    // Reuse existing PENDING payment to avoid duplicates on double-click
    const { data: existing } = await supabase
      .from('payments')
      .select('*')
      .eq('order_id', order_id)
      .eq('status', 'PENDING')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (existing) {
      return res.status(200).json({
        success: true,
        data: existing,
        message: 'Simulated payment is ready. No money will be charged.',
      })
    }

    const transactionId = `demo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

    const { data: payment, error: payErr } = await supabase
      .from('payments')
      .insert({
        order_id,
        amount: order.total,
        method: payMethod,
        status: 'PENDING',
        transaction_id: transactionId,
        gateway_response: {
          simulated: true,
          label: 'SIMULATED_PAYMENT',
          provider: 'none',
          amount: order.total,
          currency: 'INR',
        },
      })
      .select()
      .single()

    if (payErr || !payment) {
      console.error('[payments/initiate] error:', payErr)
      return res.status(500).json({ success: false, message: payErr?.message || 'Payment initiation failed' })
    }

    return res.status(200).json({
      success: true,
      data: payment,
      message: 'Simulated payment started. No money will be charged.',
    })
  } catch (err) {
    console.error('[payments/initiate]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.post('/:id/confirm', requireAuth, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Payment not found' })
    }

    const { data: payment, error } = await supabase
      .from('payments')
      .select('*, orders!inner(customer_id, order_number, total, status, payment_status)')
      .eq('id', id)
      .single()

    if (error || !payment) {
      return res.status(404).json({ success: false, message: 'Payment not found' })
    }

    if (payment.orders.customer_id !== req.user.profileId) {
      return res.status(403).json({ success: false, message: 'Not your payment' })
    }

    if (!demoPaymentsAllowed()) {
      return res.status(403).json({
        success: false,
        message: 'Simulated payment confirmation is disabled. No charge was made.',
      })
    }

    if (payment.orders.status === 'CANCELLED') {
      return res.status(422).json({ success: false, message: 'Cannot confirm payment for a cancelled order' })
    }

    if (payment.status === 'SUCCESS' || payment.orders.payment_status === 'PAID') {
      return res.status(200).json({
        success: true,
        data: payment,
        message: 'Payment already confirmed',
      })
    }

    if (payment.status === 'FAILED' || payment.status === 'CANCELLED' || payment.status === 'REFUNDED') {
      return res.status(422).json({ success: false, message: `Payment already ${payment.status}` })
    }

    // Reserve stock atomically BEFORE marking payment SUCCESS
    const inv = await applyPaidInventory(payment.order_id)
    if (!inv.ok) {
      return res.status(409).json({ success: false, message: inv.message })
    }

    const { data: updated, error: updErr } = await supabase
      .from('payments')
      .update({
        status: 'SUCCESS',
        gateway_response: {
          ...(payment.gateway_response || {}),
          simulated: true,
          label: 'SIMULATED_PAYMENT',
          status: 'SUCCESS',
          confirmed_at: new Date().toISOString(),
        },
      })
      .eq('id', id)
      .select()
      .single()

    if (updErr) {
      console.error('[payments/confirm] update error:', updErr)
      return res.status(500).json({ success: false, message: 'Failed to confirm payment' })
    }

    await supabase
      .from('orders')
      .update({
        payment_status: 'PAID',
        payment_method: payment.method || 'other',
        status: 'CONFIRMED',
        updated_at: new Date().toISOString(),
      })
      .eq('id', payment.order_id)

    await supabase
      .from('order_items')
      .update({ status: 'CONFIRMED' })
      .eq('order_id', payment.order_id)
      .eq('status', 'PLACED')

    await clearCustomerCart(req.user.profileId)

    const orderNumber = payment.orders.order_number || payment.order_id

    await notifyUser({
      userId: req.user.profileId,
      title: 'Payment successful',
      message: `Simulated payment recorded for order #${orderNumber}.`,
      type: 'payment',
      data: { order_id: payment.order_id, order_number: orderNumber },
    })

    await notifyUser({
      userId: req.user.profileId,
      title: 'Order confirmed',
      message: `Your order #${orderNumber} has been confirmed.`,
      type: 'order',
      data: { order_id: payment.order_id, order_number: orderNumber, status: 'CONFIRMED' },
    })

    await notifyAdmins({
      title: 'Payment received',
      message: `Simulated payment recorded for order #${orderNumber}.`,
      type: 'payment',
      data: { order_id: payment.order_id, order_number: orderNumber },
    })

    return res.json({
      success: true,
      data: updated,
      message: 'Simulated payment recorded as paid. No money was charged.',
    })
  } catch (err) {
    console.error('[payments/confirm]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.post('/:id/fail', requireAuth, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Payment not found' })
    }

    const { data: payment, error } = await supabase
      .from('payments')
      .select('*, orders!inner(customer_id, payment_status)')
      .eq('id', id)
      .single()

    if (error || !payment) {
      return res.status(404).json({ success: false, message: 'Payment not found' })
    }

    if (payment.orders.customer_id !== req.user.profileId) {
      return res.status(403).json({ success: false, message: 'Not your payment' })
    }

    if (!demoPaymentsAllowed()) {
      return res.status(403).json({
        success: false,
        message: 'Simulated payment failure is disabled.',
      })
    }

    if (
      payment.status === 'SUCCESS' ||
      payment.status === 'REFUNDED' ||
      payment.orders.payment_status === 'PAID'
    ) {
      return res.status(422).json({
        success: false,
        message: 'Cannot fail a payment that is already completed',
      })
    }

    await supabase
      .from('payments')
      .update({
        status: 'FAILED',
        gateway_response: {
          ...(payment.gateway_response || {}),
          simulated: true,
          label: 'SIMULATED_PAYMENT',
          status: 'FAILED',
          failed_at: new Date().toISOString(),
        },
      })
      .eq('id', id)

    await supabase
      .from('orders')
      .update({ status: 'CANCELLED', payment_status: 'FAILED', updated_at: new Date().toISOString() })
      .eq('id', payment.order_id)

    await supabase
      .from('order_items')
      .update({ status: 'CANCELLED' })
      .eq('order_id', payment.order_id)

    // Remove provisional commissions & ledger entries for this failed unpaid order
    const { data: failedItems } = await supabase
      .from('order_items')
      .select('id')
      .eq('order_id', payment.order_id)
    const { data: failedComms } = await supabase
      .from('commissions')
      .select('id')
      .eq('order_id', payment.order_id)
    const ledgerRefIds = [
      ...(failedItems || []).map((i) => i.id),
      ...(failedComms || []).map((c) => c.id),
    ]
    if (ledgerRefIds.length > 0) {
      await supabase
        .from('vendor_ledger')
        .delete()
        .in('reference_id', ledgerRefIds)
        .in('type', ['SALE', 'COMMISSION'])
    }
    await supabase.from('commissions').delete().eq('order_id', payment.order_id)

    return res.json({ success: true, message: 'Simulated payment was marked failed. No money was charged.' })
  } catch (err) {
    console.error('[payments/fail]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.get('/order/:orderId', requireAuth, async (req, res) => {
  try {
    const { orderId } = req.params
    if (!isValidUuid(orderId)) {
      return res.status(404).json({ success: false, message: 'Order not found' })
    }

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('customer_id')
      .eq('id', orderId)
      .maybeSingle()

    if (orderError) throw orderError
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' })
    if (order.customer_id !== req.user.profileId && req.user.role !== 'super_admin') {
      return res.status(403).json({ success: false, message: 'Not your order' })
    }

    const { data, error } = await supabase
      .from('payments')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false })

    if (error) throw error

    return res.json({ success: true, data: data || [] })
  } catch (err) {
    console.error('[payments/order]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
