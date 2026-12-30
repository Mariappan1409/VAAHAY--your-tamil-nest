/**
 * VAAHAY Coupon Routes
 *
 * Schema columns: code, discount_type ('PERCENTAGE'|'FIXED'), discount_value,
 *   minimum_order, maximum_discount, start_date, end_date, usage_limit,
 *   per_customer_limit, used_count, vendor_id, applicable_products, status ('ACTIVE'|'INACTIVE'|'EXPIRED')
 *
 * POST /api/coupons/validate - Validate and calculate discount (authenticated customer/user)
 * GET /api/coupons - List coupons (approved vendor own only, or super_admin all)
 * POST /api/coupons - Create coupon (approved vendor own only, or super_admin)
 * PUT /api/coupons/:id - Update coupon (owner vendor or super_admin)
 * DELETE /api/coupons/:id - Delete coupon (owner vendor or super_admin)
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { isValidUuid, parseFiniteNumber, parsePositiveInt } from '../utils/sanitize.js'

const router = express.Router()

async function getApprovedVendor(profileId) {
  const { data } = await supabase
    .from('vendors')
    .select('id, status')
    .eq('profile_id', profileId)
    .maybeSingle()
  if (!data || data.status !== 'APPROVED') return null
  return data
}

function normalizeDiscountType(raw) {
  const val = String(raw || '').toUpperCase().trim()
  if (val === 'PERCENTAGE' || val === 'FIXED') return val
  return null
}

/**
 * POST /api/coupons/validate
 * Body: { code, subtotal }
 */
router.post('/validate', requireAuth, async (req, res) => {
  try {
    const { code, subtotal } = req.body || {}

    if (!code || subtotal === undefined || subtotal === null) {
      return res.status(400).json({ success: false, message: 'code and subtotal are required' })
    }

    const sub = parseFiniteNumber(subtotal)
    if (sub === null || Number.isNaN(sub) || sub < 0) {
      return res.status(400).json({ success: false, message: 'subtotal must be a non-negative number' })
    }

    const { data: coupon } = await supabase
      .from('coupons')
      .select('*')
      .eq('code', String(code).toUpperCase().trim())
      .eq('status', 'ACTIVE')
      .maybeSingle()

    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Invalid coupon code' })
    }

    const now = new Date().toISOString()
    if (coupon.start_date && coupon.start_date > now) {
      return res.status(422).json({ success: false, message: 'Coupon has not started yet' })
    }
    if (coupon.end_date && coupon.end_date < now) {
      return res.status(422).json({ success: false, message: 'Coupon has expired' })
    }

    if (coupon.minimum_order && sub < parseFloat(coupon.minimum_order)) {
      return res.status(422).json({
        success: false,
        message: `Minimum order of ${coupon.minimum_order} required`,
      })
    }

    if (coupon.vendor_id) {
      const { data: cart } = await supabase
        .from('cart')
        .select('id')
        .eq('user_id', req.user.profileId)
        .maybeSingle()

      let applicable = false
      if (cart) {
        const { data: cartItems } = await supabase
          .from('cart_items')
          .select('product_id, products(vendor_id)')
          .eq('cart_id', cart.id)
        applicable = (cartItems || []).some((ci) => ci.products?.vendor_id === coupon.vendor_id)
      }
      if (!applicable) {
        return res.status(422).json({
          success: false,
          message: 'This coupon is not applicable to your cart items',
        })
      }
    }

    const { data: usage } = await supabase
      .from('coupon_usage')
      .select('id')
      .eq('coupon_id', coupon.id)
      .eq('user_id', req.user.profileId)

    if (coupon.per_customer_limit && (usage?.length || 0) >= coupon.per_customer_limit) {
      return res.status(422).json({
        success: false,
        message: 'You have exceeded the usage limit for this coupon',
      })
    }

    if (coupon.usage_limit && (coupon.used_count || 0) >= coupon.usage_limit) {
      return res.status(422).json({
        success: false,
        message: 'This coupon has reached its usage limit',
      })
    }

    let discountAmount = 0
    if (String(coupon.discount_type).toUpperCase() === 'PERCENTAGE') {
      discountAmount = Math.round(((sub * parseFloat(coupon.discount_value)) / 100) * 100) / 100
      if (coupon.maximum_discount) {
        discountAmount = Math.min(discountAmount, parseFloat(coupon.maximum_discount))
      }
    } else {
      discountAmount = parseFloat(coupon.discount_value)
    }

    discountAmount = Math.min(discountAmount, sub)

    return res.json({
      success: true,
      data: {
        coupon,
        discountAmount: Math.round(discountAmount * 100) / 100,
        finalTotal: Math.round((sub - discountAmount) * 100) / 100,
      },
    })
  } catch (err) {
    console.error('[coupons/validate]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * GET /api/coupons - Approved vendor (own only) or super_admin (all)
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    if (!['vendor', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden – insufficient permissions' })
    }

    let query = supabase.from('coupons').select('*')

    if (req.user.role === 'vendor') {
      const vendor = await getApprovedVendor(req.user.profileId)
      if (!vendor) {
        return res.status(403).json({ success: false, message: 'Approved vendor profile required' })
      }
      query = query.eq('vendor_id', vendor.id)
    }

    const { data, error } = await query.order('created_at', { ascending: false })
    if (error) throw error

    return res.json({ success: true, data: data || [] })
  } catch (err) {
    console.error('[coupons]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * POST /api/coupons - Approved vendor (own) or super_admin
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    if (!['vendor', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden – insufficient permissions' })
    }

    const body = req.body || {}
    const code = String(body.code || '').toUpperCase().trim()
    const discountType = normalizeDiscountType(body.discount_type)
    const discountValue = parseFiniteNumber(body.discount_value)

    if (!code || !discountType || discountValue === null || Number.isNaN(discountValue) || discountValue <= 0) {
      return res.status(400).json({
        success: false,
        message: 'code, valid discount_type (PERCENTAGE or FIXED), and positive discount_value are required',
      })
    }

    if (discountType === 'PERCENTAGE' && discountValue > 100) {
      return res.status(400).json({ success: false, message: 'Percentage discount cannot exceed 100' })
    }

    const startDate = body.start_date || body.valid_from || new Date().toISOString()
    const defaultEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    const endDate = body.end_date || body.valid_until || defaultEnd

    if (new Date(endDate) <= new Date(startDate)) {
      return res.status(400).json({ success: false, message: 'end_date must be after start_date' })
    }

    const rawMin = body.minimum_order ?? body.min_order_amount ?? 0
    const minOrder = parseFiniteNumber(rawMin)
    if (minOrder === null || Number.isNaN(minOrder) || minOrder < 0) {
      return res.status(400).json({ success: false, message: 'minimum_order must be non-negative' })
    }

    const rawMax = body.maximum_discount ?? body.max_discount_amount
    const maxDiscount = rawMax !== undefined && rawMax !== null && rawMax !== '' ? parseFiniteNumber(rawMax) : null
    if (maxDiscount !== null && (Number.isNaN(maxDiscount) || maxDiscount <= 0)) {
      return res.status(400).json({ success: false, message: 'maximum_discount must be positive' })
    }

    const rawLimit = body.usage_limit
    const usageLimit =
      rawLimit !== undefined && rawLimit !== null && rawLimit !== '' && Number(rawLimit) !== 0
        ? parsePositiveInt(rawLimit)
        : null
    if (Number.isNaN(usageLimit)) {
      return res.status(400).json({ success: false, message: 'usage_limit must be a positive integer' })
    }

    const perCustomerLimit =
      body.per_customer_limit !== undefined && body.per_customer_limit !== ''
        ? parsePositiveInt(body.per_customer_limit)
        : 1
    if (perCustomerLimit === null || Number.isNaN(perCustomerLimit)) {
      return res.status(400).json({ success: false, message: 'per_customer_limit must be a positive integer' })
    }

    const couponData = {
      code,
      discount_type: discountType,
      discount_value: discountValue,
      minimum_order: minOrder,
      maximum_discount: maxDiscount,
      start_date: startDate,
      end_date: endDate,
      usage_limit: usageLimit,
      per_customer_limit: perCustomerLimit,
      applicable_products: body.applicable_products || null,
      status: ['ACTIVE', 'INACTIVE', 'EXPIRED'].includes(body.status) ? body.status : 'ACTIVE',
      vendor_id: null,
    }

    if (req.user.role === 'vendor') {
      const vendor = await getApprovedVendor(req.user.profileId)
      if (!vendor) {
        return res.status(403).json({ success: false, message: 'Approved vendor profile required' })
      }
      couponData.vendor_id = vendor.id
    } else if (body.vendor_id) {
      couponData.vendor_id = body.vendor_id
    }

    const { data, error } = await supabase.from('coupons').insert(couponData).select().single()
    if (error) return res.status(400).json({ success: false, message: error.message })

    return res.status(201).json({ success: true, data, message: 'Coupon created' })
  } catch (err) {
    console.error('[coupons POST]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * PUT /api/coupons/:id - Owner vendor or super_admin
 */
router.put('/:id', requireAuth, async (req, res) => {
  try {
    if (!['vendor', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden – insufficient permissions' })
    }

    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Coupon not found' })
    }

    const { data: existing } = await supabase
      .from('coupons')
      .select('id, vendor_id')
      .eq('id', id)
      .single()

    if (!existing) return res.status(404).json({ success: false, message: 'Coupon not found' })

    if (req.user.role === 'vendor') {
      const vendor = await getApprovedVendor(req.user.profileId)
      if (!vendor || existing.vendor_id !== vendor.id) {
        return res.status(403).json({ success: false, message: 'You can only modify your own coupons' })
      }
    }

    const body = req.body || {}
    const updates = {}
    if (body.code !== undefined) updates.code = String(body.code).toUpperCase().trim()
    if (body.discount_type !== undefined) {
      const dt = normalizeDiscountType(body.discount_type)
      if (!dt) return res.status(400).json({ success: false, message: 'Invalid discount_type' })
      updates.discount_type = dt
    }
    if (body.discount_value !== undefined) {
      const val = parseFiniteNumber(body.discount_value)
      if (val === null || Number.isNaN(val) || val <= 0) {
        return res.status(400).json({ success: false, message: 'discount_value must be positive' })
      }
      updates.discount_value = val
    }
    if (body.minimum_order !== undefined) {
      const val = parseFiniteNumber(body.minimum_order)
      if (val === null || Number.isNaN(val) || val < 0) {
        return res.status(400).json({ success: false, message: 'minimum_order must be non-negative' })
      }
      updates.minimum_order = val
    }
    if (body.maximum_discount !== undefined) {
      updates.maximum_discount =
        body.maximum_discount === null || body.maximum_discount === ''
          ? null
          : parseFiniteNumber(body.maximum_discount)
    }
    if (body.usage_limit !== undefined) {
      updates.usage_limit =
        body.usage_limit === null || body.usage_limit === '' || Number(body.usage_limit) === 0
          ? null
          : parsePositiveInt(body.usage_limit)
    }
    if (body.per_customer_limit !== undefined) {
      updates.per_customer_limit = parsePositiveInt(body.per_customer_limit) || 1
    }
    if (body.start_date !== undefined) updates.start_date = body.start_date
    if (body.end_date !== undefined) updates.end_date = body.end_date
    if (body.status !== undefined && ['ACTIVE', 'INACTIVE', 'EXPIRED'].includes(body.status)) {
      updates.status = body.status
    }

    const { data, error } = await supabase
      .from('coupons')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) return res.status(400).json({ success: false, message: error?.message || 'Coupon not found' })
    return res.json({ success: true, data, message: 'Coupon updated' })
  } catch (err) {
    console.error('[coupons PUT]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * DELETE /api/coupons/:id - Owner vendor or super_admin
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    if (!['vendor', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden – insufficient permissions' })
    }

    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Coupon not found' })
    }

    const { data: existing } = await supabase
      .from('coupons')
      .select('id, vendor_id')
      .eq('id', id)
      .single()

    if (!existing) return res.status(404).json({ success: false, message: 'Coupon not found' })

    if (req.user.role === 'vendor') {
      const vendor = await getApprovedVendor(req.user.profileId)
      if (!vendor || existing.vendor_id !== vendor.id) {
        return res.status(403).json({ success: false, message: 'You can only delete your own coupons' })
      }
    }

    const { error } = await supabase.from('coupons').delete().eq('id', id)
    if (error) return res.status(400).json({ success: false, message: error.message })
    return res.json({ success: true, message: 'Coupon deleted' })
  } catch (err) {
    console.error('[coupons DELETE]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
