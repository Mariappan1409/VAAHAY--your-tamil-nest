/**
 * Shared order-item status update with ownership enforcement + order rollup.
 */

import { supabase } from '../config/supabase.js'
import { notifyUser } from './notifications.js'
import {
  ITEM_STATUSES,
  ITEM_TRANSITIONS,
  canProcessOrderItem,
  rollupOrderStatus,
} from './ownership.js'

export async function updateOrderItemStatus({ user, orderId, itemId, status }) {
  if (!ITEM_STATUSES.includes(status)) {
    return { ok: false, status: 400, message: `Invalid status. Allowed: ${ITEM_STATUSES.join(', ')}` }
  }

  const { data: order, error: oErr } = await supabase
    .from('orders')
    .select('id, customer_id, order_number, status')
    .eq('id', orderId)
    .single()

  if (oErr || !order) {
    return { ok: false, status: 404, message: 'Order not found' }
  }

  const { data: item, error: iErr } = await supabase
    .from('order_items')
    .select('id, vendor_id, product_id, quantity, status, product_name, order_id')
    .eq('id', itemId)
    .eq('order_id', orderId)
    .single()

  if (iErr || !item) {
    return { ok: false, status: 404, message: 'Order item not found' }
  }

  const allowed = await canProcessOrderItem(user, item.vendor_id)
  if (!allowed) {
    return {
      ok: false,
      status: 403,
      message:
        user.role === 'super_admin'
          ? 'Super Admin can only process VAAHAY-owned order items'
          : 'You can only process order items for your own products',
    }
  }

  const current = item.status || 'PLACED'
  const transitions = ITEM_TRANSITIONS[current] || []
  if (current !== status && !transitions.includes(status)) {
    return {
      ok: false,
      status: 422,
      message: `Cannot change item status from ${current} to ${status}`,
    }
  }

  const { data: updatedItem, error: uErr } = await supabase
    .from('order_items')
    .update({ status })
    .eq('id', itemId)
    .select(`
      id, order_id, product_id, vendor_id, product_name, product_image,
      quantity, unit_price, subtotal, status, commission_rate, commission_amount, vendor_earning,
      vendors ( id, store_name )
    `)
    .single()

  if (uErr || !updatedItem) {
    console.error('[updateOrderItemStatus]', uErr?.message)
    return {
      ok: false,
      status: 500,
      message: uErr?.message?.includes('status')
        ? 'order_items.status missing — apply migration 004_order_item_status.sql'
        : 'Failed to update order item status',
    }
  }

  // Restore inventory if cancelling an item whose stock was decremented on payment/COD
  if (status === 'CANCELLED' && current !== 'CANCELLED') {
    const { data: saleTx } = await supabase
      .from('inventory_transactions')
      .select('id')
      .eq('reference_id', orderId)
      .eq('product_id', item.product_id)
      .eq('type', 'SALE')
      .limit(1)
      .maybeSingle()

    const { data: existingReturn } = await supabase
      .from('inventory_transactions')
      .select('id')
      .eq('reference_id', item.id)
      .eq('product_id', item.product_id)
      .eq('type', 'RETURN')
      .limit(1)
      .maybeSingle()

    if (saleTx && !existingReturn) {
      const { error: rpcErr } = await supabase.rpc('increment_product_stock', {
        p_product_id: item.product_id,
        p_qty: item.quantity,
      })
      if (rpcErr) {
        const { data: prod } = await supabase
          .from('products')
          .select('stock')
          .eq('id', item.product_id)
          .single()
        if (prod) {
          await supabase
            .from('products')
            .update({ stock: prod.stock + item.quantity })
            .eq('id', item.product_id)
        }
      }
      await supabase.from('inventory_transactions').insert({
        product_id: item.product_id,
        vendor_id: item.vendor_id,
        type: 'RETURN',
        quantity: item.quantity,
        reference_id: item.id,
        notes: `Stock restored after item cancellation on order ${order.order_number}`,
      })
    }
  }

  const { data: allItems } = await supabase
    .from('order_items')
    .select('status')
    .eq('order_id', orderId)

  const rolled = rollupOrderStatus((allItems || []).map((i) => i.status))
  const { data: updatedOrder } = await supabase
    .from('orders')
    .update({ status: rolled, updated_at: new Date().toISOString() })
    .eq('id', orderId)
    .select()
    .single()

  const statusMessages = {
    CONFIRMED: 'has been confirmed',
    PROCESSING: 'is now being processed',
    PACKED: 'has been packed',
    SHIPPED: 'has been shipped',
    DELIVERED: 'has been delivered',
    CANCELLED: 'has been cancelled',
  }
  const phrase = statusMessages[status] || `is now ${status}`
  const productLabel = item.product_name || 'an item'

  await notifyUser({
    userId: order.customer_id,
    title: `Order item ${status.toLowerCase()}`,
    message: `Your order #${order.order_number}: ${productLabel} ${phrase}.`,
    type: 'order',
    data: {
      order_id: orderId,
      order_item_id: itemId,
      order_number: order.order_number,
      status,
      product_name: item.product_name,
    },
  })

  return {
    ok: true,
    status: 200,
    data: {
      item: {
        ...updatedItem,
        vendor: updatedItem.vendors || null,
      },
      order: updatedOrder,
    },
  }
}

/**
 * Vendor/admin advances ALL of their processable items on an order to `status`
 * (used by existing UI that still calls order-level status update).
 */
export async function updateOwnedItemsStatus({ user, orderId, status }) {
  const { data: order } = await supabase
    .from('orders')
    .select('id, customer_id, order_number')
    .eq('id', orderId)
    .single()

  if (!order) return { ok: false, status: 404, message: 'Order not found' }

  const { data: items } = await supabase
    .from('order_items')
    .select('id, vendor_id, status, product_name')
    .eq('order_id', orderId)

  const processable = []
  for (const item of items || []) {
    if (await canProcessOrderItem(user, item.vendor_id)) {
      processable.push(item)
    }
  }

  if (!processable.length) {
    return {
      ok: false,
      status: 403,
      message:
        user.role === 'super_admin'
          ? 'No VAAHAY-owned items on this order to process'
          : 'No order items belonging to you on this order',
    }
  }

  const results = []
  for (const item of processable) {
    const r = await updateOrderItemStatus({
      user,
      orderId,
      itemId: item.id,
      status,
    })
    if (!r.ok && r.status !== 422) {
      return r
    }
    if (r.ok) results.push(r.data.item)
  }

  const { data: updatedOrder } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .single()

  return {
    ok: true,
    status: 200,
    data: updatedOrder,
    updated_items: results,
  }
}
