/**
 * VAAHAY Coupon Routes
 *
 * POST /api/coupons/validate - Validate and calculate discount
 * GET /api/coupons - List (vendor own or admin all)
 * POST /api/coupons - Create coupon
 * PUT /api/coupons/:id - Update coupon
 * DELETE /api/coupons/:id - Delete coupon
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'

const router = express.Router()

/**
 * POST /api/coupons/validate
 * Body: { code, subtotal, product_ids? }
 */
router.post('/validate', requireAuth, async (req, res) => {
 try {
 const { code, subtotal, product_ids } = req.body

 if (!code || subtotal === undefined) {
 return res.status(400).json({ success: false, message: 'code and subtotal are required' })
 }

 const { data: coupon } = await supabase
 .from('coupons')
 .select('*')
 .eq('code', code.toUpperCase().trim())
 .eq('is_active', true)
 .single()

 if (!coupon) {
 return res.status(404).json({ success: false, message: 'Invalid coupon code' })
 }

 const now = new Date().toISOString()
 if (coupon.valid_from && coupon.valid_from > now) {
 return res.status(422).json({ success: false, message: 'Coupon has not started yet' })
 }
 if (coupon.valid_until && coupon.valid_until < now) {
 return res.status(422).json({ success: false, message: 'Coupon has expired' })
 }

 // Check minimum order
 const sub = parseFloat(subtotal)
 if (coupon.min_order_amount && sub < parseFloat(coupon.min_order_amount)) {
 return res.status(422).json({
 success: false,
 message: `Minimum order of ${coupon.min_order_amount} required`,
 })
 }

 // Check vendor-specific coupon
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
 applicable = cartItems?.some(ci => ci.products?.vendor_id === coupon.vendor_id)
 }
 if (!applicable) {
 return res.status(422).json({ success: false, message: 'This coupon is not applicable to your cart items' })
 }
 }

 // Check per-customer usage
 const { data: usage } = await supabase
 .from('coupon_usage')
 .select('id')
 .eq('coupon_id', coupon.id)
 .eq('user_id', req.user.profileId)

 if (coupon.per_customer_limit && (usage?.length || 0) >= coupon.per_customer_limit) {
 return res.status(422).json({ success: false, message: 'You have exceeded the usage limit for this coupon' })
 }

 // Check total usage
 const { count } = await supabase
 .from('coupon_usage')
 .select('*', { count: 'exact', head: true })
 .eq('coupon_id', coupon.id)

 if (coupon.usage_limit && (count || 0) >= coupon.usage_limit) {
 return res.status(422).json({ success: false, message: 'This coupon has reached its usage limit' })
 }

 // Calculate discount
 let discountAmount = 0
 if (coupon.discount_type === 'percentage') {
 discountAmount = Math.round((sub * parseFloat(coupon.discount_value) / 100) * 100) / 100
 } else {
 discountAmount = parseFloat(coupon.discount_value)
 }

 discountAmount = Math.min(discountAmount, sub)
 if (coupon.max_discount_amount) {
 discountAmount = Math.min(discountAmount, parseFloat(coupon.max_discount_amount))
 }

 res.json({
 success: true,
 data: {
 coupon,
 discountAmount: Math.round(discountAmount * 100) / 100,
 finalTotal: Math.round((sub - discountAmount) * 100) / 100,
 },
 })
 } catch (err) {
 console.error('[coupons/validate]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * GET /api/coupons
 */
router.get('/', requireAuth, async (req, res) => {
 try {
 let query = supabase.from('coupons').select('*')

 // Vendors see their own coupons
 if (req.user.role === 'vendor') {
 const { data: vendor } = await supabase
 .from('vendors').select('id').eq('profile_id', req.user.profileId).single()

 if (vendor) {
 query = query.or(`vendor_id.is.null,vendor_id.eq.${vendor.id}`)
 }
 }

 const { data, error } = await query.order('created_at', { ascending: false })

 if (error) throw error
 res.json({ success: true, data: data || [] })
 } catch (err) {
 console.error('[coupons]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.post('/', requireAuth, async (req, res) => {
 try {
 const { code, discount_type, discount_value, min_order_amount, max_discount_amount, valid_from, valid_until, usage_limit, per_customer_limit, vendor_id, applicable_products, is_active } = req.body

 const couponData = {
 code: code.toUpperCase().trim(),
 discount_type,
 discount_value: parseFloat(discount_value),
 min_order_amount: min_order_amount ? parseFloat(min_order_amount) : null,
 max_discount_amount: max_discount_amount ? parseFloat(max_discount_amount) : null,
 valid_from: valid_from || new Date().toISOString(),
 valid_until: valid_until || null,
 usage_limit: parseInt(usage_limit) || 0,
 per_customer_limit: parseInt(per_customer_limit) || 1,
 applicable_products: applicable_products || null,
 is_active: is_active !== undefined ? is_active : true,
 }

 // Vendors can only create their own coupons
 if (req.user.role === 'vendor') {
 const { data: vendor } = await supabase
 .from('vendors').select('id').eq('profile_id', req.user.profileId).single()

 if (!vendor) return res.status(403).json({ success: false, message: 'Vendor profile not found' })
 couponData.vendor_id = vendor.id
 } else if (vendor_id) {
 couponData.vendor_id = vendor_id
 }

 const { data, error } = await supabase.from('coupons').insert(couponData).select().single()

 if (error) return res.status(400).json({ success: false, message: error.message })
 res.status(201).json({ success: true, data, message: 'Coupon created' })
 } catch (err) {
 console.error('[coupons POST]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/:id', requireAuth, async (req, res) => {
 try {
 const { id } = req.params
 const updates = req.body

 if (updates.code) updates.code = updates.code.toUpperCase().trim()
 if (updates.discount_value) updates.discount_value = parseFloat(updates.discount_value)

 const { data, error } = await supabase
 .from('coupons').update(updates).eq('id', id).select().single()

 if (error || !data) return res.status(404).json({ success: false, message: 'Coupon not found' })
 res.json({ success: true, data, message: 'Coupon updated' })
 } catch (err) {
 console.error('[coupons PUT]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.delete('/:id', requireAuth, async (req, res) => {
 try {
 const { error } = await supabase.from('coupons').delete().eq('id', req.params.id)
 if (error) return res.status(400).json({ success: false, message: error.message })
 res.json({ success: true, message: 'Coupon deleted' })
 } catch (err) {
 console.error('[coupons DELETE]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

export default router
