/**
 * VAAHAY Review Routes
 *
 * GET /api/reviews/product/:productId - Public approved reviews
 * POST /api/reviews - Authenticated customer only
 * PUT /api/reviews/:id/vendor-reply - Owner vendor (or super_admin for platform product) replies
 * GET /api/reviews/my-reviews - Customer's own reviews
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { isPlatformVendorId } from '../utils/ownership.js'
import { isValidUuid } from '../utils/sanitize.js'

const router = express.Router()

function mapPublicReview(r) {
  return {
    id: r.id,
    rating: r.rating,
    title: r.title,
    comment: r.comment,
    user: r.profiles?.full_name || 'Customer',
    date: r.created_at ? String(r.created_at).slice(0, 10) : null,
    created_at: r.created_at,
    vendor_reply: r.vendor_reply,
    is_verified_purchase: r.is_verified_purchase,
  }
}

/**
 * GET /api/reviews/product/:productId
 * Public — APPROVED reviews only
 */
router.get('/product/:productId', async (req, res) => {
  try {
    const { productId } = req.params
    if (!isValidUuid(productId)) {
      return res.json({ success: true, data: [], averageRating: 0, total: 0 })
    }

    const { data, error } = await supabase
      .from('reviews')
      .select(`
        id, rating, title, comment, is_verified_purchase, vendor_reply, vendor_replied_at, created_at,
        profiles ( id, full_name, avatar_url )
      `)
      .eq('product_id', productId)
      .eq('status', 'APPROVED')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('[reviews/product]', error.message)
      return res.status(500).json({ success: false, message: 'Failed to fetch reviews' })
    }

    const reviews = (data || []).map(mapPublicReview)
    const avgRating = reviews.length
      ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
      : 0

    return res.json({
      success: true,
      data: reviews,
      averageRating: avgRating,
      total: reviews.length,
    })
  } catch (err) {
    console.error('[reviews/product]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * POST /api/reviews
 * Body: { product_id, rating, comment, title?, order_item_id? }
 * customer_id always from authenticated session — never from body.
 * status = PENDING (admin approval workflow).
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'customer') {
      return res.status(403).json({
        success: false,
        message: 'Only logged-in customers can submit reviews',
      })
    }

    const { product_id, order_item_id, rating, title, comment } = req.body || {}
    const ratingNum = parseInt(rating, 10)
    const text = String(comment || '').trim()

    if (!product_id || !isValidUuid(product_id)) {
      return res.status(400).json({ success: false, message: 'A valid product_id is required' })
    }
    if (!ratingNum || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ success: false, message: 'rating must be between 1 and 5' })
    }
    if (!text || text.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'Review text is required and must be under 2000 characters',
      })
    }

    const { data: product } = await supabase
      .from('products')
      .select('id, vendor_id, name, status')
      .eq('id', product_id)
      .single()

    if (!product || !['APPROVED', 'OUT_OF_STOCK'].includes(product.status)) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    // One review per customer per product
    const { data: existing } = await supabase
      .from('reviews')
      .select('id')
      .eq('product_id', product_id)
      .eq('customer_id', req.user.profileId)
      .maybeSingle()

    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'You have already reviewed this product',
      })
    }

    let resolvedOrderItemId = order_item_id || null
    let verified = false

    if (resolvedOrderItemId) {
      if (!isValidUuid(resolvedOrderItemId)) {
        return res.status(400).json({ success: false, message: 'Invalid order_item_id' })
      }
      const { data: orderItem } = await supabase
        .from('order_items')
        .select('id, product_id, orders!inner(customer_id)')
        .eq('id', resolvedOrderItemId)
        .eq('product_id', product_id)
        .single()

      const orderCustomerId = Array.isArray(orderItem?.orders)
        ? orderItem.orders[0]?.customer_id
        : orderItem?.orders?.customer_id

      if (!orderItem || orderCustomerId !== req.user.profileId) {
        return res.status(403).json({
          success: false,
          message: 'You can only attach a review to your own purchase',
        })
      }
      verified = true
    } else {
      const { data: purchased } = await supabase
        .from('order_items')
        .select('id, orders!inner(customer_id, payment_status)')
        .eq('product_id', product_id)
        .eq('orders.customer_id', req.user.profileId)
        .limit(1)
        .maybeSingle()

      if (purchased?.id) {
        resolvedOrderItemId = purchased.id
        verified = true
      }
    }

    const { data, error } = await supabase
      .from('reviews')
      .insert({
        product_id,
        customer_id: req.user.profileId,
        vendor_id: product.vendor_id,
        order_item_id: resolvedOrderItemId,
        rating: ratingNum,
        title: title?.trim() || null,
        comment: text,
        is_verified_purchase: verified,
        status: 'PENDING',
      })
      .select()
      .single()

    if (error) {
      console.error('[reviews POST]', error.message)
      return res.status(500).json({ success: false, message: error.message || 'Failed to submit review' })
    }

    return res.status(201).json({
      success: true,
      data,
      message: 'Review submitted and pending approval',
    })
  } catch (err) {
    console.error('[reviews POST]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/:id/vendor-reply', requireAuth, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Review not found' })
    }

    if (!['vendor', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden – only product owners can reply to reviews' })
    }

    const replyText = String(req.body?.vendor_reply || '').trim()
    if (!replyText || replyText.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'vendor_reply is required and must be under 2000 characters',
      })
    }

    const { data: review } = await supabase
      .from('reviews')
      .select('id, vendor_id, product_id, products!inner(vendor_id)')
      .eq('id', id)
      .single()

    if (!review) return res.status(404).json({ success: false, message: 'Review not found' })

    const productVendorId = review.products?.vendor_id || review.vendor_id

    if (req.user.role === 'vendor') {
      const { data: vendor } = await supabase
        .from('vendors')
        .select('id, status')
        .eq('profile_id', req.user.profileId)
        .maybeSingle()

      if (!vendor || vendor.status !== 'APPROVED' || vendor.id !== productVendorId) {
        return res.status(403).json({
          success: false,
          message: 'You can only reply to reviews for your own products',
        })
      }
    } else if (req.user.role === 'super_admin') {
      if (!(await isPlatformVendorId(productVendorId))) {
        return res.status(403).json({
          success: false,
          message: 'Super Admin can only reply to reviews for VAAHAY-owned products',
        })
      }
    }

    const { data, error } = await supabase
      .from('reviews')
      .update({ vendor_reply: replyText, vendor_replied_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single()

    if (error || !data) return res.status(404).json({ success: false, message: 'Review not found' })

    return res.json({ success: true, data, message: 'Reply added' })
  } catch (err) {
    console.error('[reviews/:id/vendor-reply]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.get('/my-reviews', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('reviews')
      .select('*')
      .eq('customer_id', req.user.profileId)
      .order('created_at', { ascending: false })

    if (error) throw error
    return res.json({ success: true, data: data || [] })
  } catch (err) {
    console.error('[reviews/my-reviews]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
