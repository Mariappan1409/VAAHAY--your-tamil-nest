/**
 * VAAHAY Payment Routes
 *
 * Schema: method IN (credit_card, debit_card, upi, net_banking, wallet, cod, other)
 *         status IN (PENDING, SUCCESS, FAILED, CANCELLED, REFUNDED)
 * Demo payments use method "other" with gateway_response.label = "DEMO PAYMENT".
 * Order.payment_status uses PAID/FAILED (orders table), not payments.status.
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyUser, notifyAdmins } from '../utils/notifications.js'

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
      await supabase.from('products').update({ status: 'OUT_OF_STOCK' }).eq('id', productId).eq('status', 'APPROVED')
    }
    return true
  }

  console.error('[payments] RPC decrement failed, falling back:', rpcErr.message)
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

  if (!updErr && product.stock - qty <= 0) {
    await supabase.from('products').update({ status: 'OUT_OF_STOCK' }).eq('id', productId).eq('status', 'APPROVED')
  }

  return !updErr
}

async function applyPaidInventory(orderId) {
  const { data: items } = await supabase
    .from('order_items')
    .select('id, product_id, vendor_id, quantity')
    .eq('order_id', orderId)

  for (const item of items || []) {
    const ok = await decrementStock(item.product_id, item.quantity)
    if (!ok) {
      console.error('[payments] Stock decrement failed for', item.product_id)
    }
    await supabase.from('inventory_transactions').insert({
      product_id: item.product_id,
      vendor_id: item.vendor_id,
      type: 'SALE',
      quantity: -item.quantity,
      reference_id: orderId,
      notes: `Sale after payment for order ${orderId}`,
    })
  }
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

router.post('/initiate', requireAuth, async (req, res) => {
  try {
    const { order_id, method } = req.body

    if (!order_id) {
      return res.status(400).json({ success: false, message: 'order_id is required' })
    }

    const { data: order, error } = await supabase
      .from('orders')
      .select('id, customer_id, total, status, payment_status')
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
      const { data: payment, error: payErr } = await supabase
        .from('payments')
        .insert({
          order_id,
          amount: order.total,
          method: 'cod',
          status: 'SUCCESS',
          transaction_id: `cod-${Date.now()}`,
          gateway_response: { demo: true, label: 'COD' },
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
          payment_status: 'PAID',
          payment_method: 'cod',
          status: 'CONFIRMED',
          updated_at: new Date().toISOString(),
        })
        .eq('id', order_id)

      await applyPaidInventory(order_id)
      await clearCustomerCart(req.user.profileId)

      const { data: paidOrder } = await supabase
        .from('orders')
        .select('order_number')
        .eq('id', order_id)
        .maybeSingle()
      const orderNumber = paidOrder?.order_number || order_id

      await notifyUser({
        userId: req.user.profileId,
        title: 'Payment successful',
        message: `COD confirmed for order #${orderNumber}.`,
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
        title: 'Payment received',
        message: `COD payment recorded for order #${orderNumber}.`,
        type: 'payment',
        data: { order_id, order_number: orderNumber },
      })

      return res.status(200).json({
        success: true,
        data: payment || { method: 'cod', status: 'SUCCESS', order_id },
        message: 'Cash on delivery confirmed',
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
        message: 'Demo payment ready',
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
          demo: true,
          label: 'DEMO PAYMENT',
          provider: 'vaahay-demo',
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
      message: 'Demo payment initiated',
    })
  } catch (err) {
    console.error('[payments/initiate]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.post('/:id/confirm', requireAuth, async (req, res) => {
  try {
    const { id } = req.params

    const { data: payment, error } = await supabase
      .from('payments')
      .select('*, orders!inner(customer_id, total, status, payment_status)')
      .eq('id', id)
      .single()

    if (error || !payment) {
      return res.status(404).json({ success: false, message: 'Payment not found' })
    }

    if (payment.orders.customer_id !== req.user.profileId) {
      return res.status(403).json({ success: false, message: 'Not your payment' })
    }

    if (payment.status === 'SUCCESS' || payment.orders.payment_status === 'PAID') {
      return res.status(200).json({
        success: true,
        data: payment,
        message: 'Payment already confirmed',
      })
    }

    if (payment.status === 'FAILED' || payment.status === 'CANCELLED') {
      return res.status(422).json({ success: false, message: `Payment already ${payment.status}` })
    }

    const { data: updated, error: updErr } = await supabase
      .from('payments')
      .update({
        status: 'SUCCESS',
        gateway_response: {
          ...(payment.gateway_response || {}),
          demo: true,
          label: 'DEMO PAYMENT',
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
        payment_method: 'other',
        status: 'CONFIRMED',
        updated_at: new Date().toISOString(),
      })
      .eq('id', payment.order_id)

    await applyPaidInventory(payment.order_id)
    await clearCustomerCart(req.user.profileId)

    const { data: paidOrder } = await supabase
      .from('orders')
      .select('order_number')
      .eq('id', payment.order_id)
      .maybeSingle()

    const orderNumber = paidOrder?.order_number || payment.order_id

    await notifyUser({
      userId: req.user.profileId,
      title: 'Payment successful',
      message: `Payment successful for order #${orderNumber}.`,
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
      message: `Payment received for order #${orderNumber}.`,
      type: 'payment',
      data: { order_id: payment.order_id, order_number: orderNumber },
    })

    return res.json({
      success: true,
      data: updated,
      message: 'Demo payment SUCCESS — order paid',
    })
  } catch (err) {
    console.error('[payments/confirm]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.post('/:id/fail', requireAuth, async (req, res) => {
  try {
    const { id } = req.params

    const { data: payment, error } = await supabase
      .from('payments')
      .select('*, orders!inner(customer_id)')
      .eq('id', id)
      .single()

    if (error || !payment) {
      return res.status(404).json({ success: false, message: 'Payment not found' })
    }

    if (payment.orders.customer_id !== req.user.profileId) {
      return res.status(403).json({ success: false, message: 'Not your payment' })
    }

    await supabase
      .from('payments')
      .update({
        status: 'FAILED',
        gateway_response: {
          ...(payment.gateway_response || {}),
          demo: true,
          label: 'DEMO PAYMENT',
          status: 'FAILED',
          failed_at: new Date().toISOString(),
        },
      })
      .eq('id', id)

    await supabase
      .from('orders')
      .update({ payment_status: 'FAILED' })
      .eq('id', payment.order_id)

    return res.json({ success: true, message: 'Demo payment FAILED' })
  } catch (err) {
    console.error('[payments/fail]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.get('/order/:orderId', requireAuth, async (req, res) => {
  try {
    const { orderId } = req.params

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
