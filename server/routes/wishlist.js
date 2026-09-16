/**
 * VAAHAY Wishlist Routes
 *
 * GET /api/wishlist - Get user's wishlist
 * POST /api/wishlist/items - Add to wishlist
 * DELETE /api/wishlist/items/:productId - Remove from wishlist
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'

const router = express.Router()

/**
 * GET /api/wishlist
 */
router.get('/', requireAuth, async (req, res) => {
 try {
 const { data: wishlist, error } = await supabase
 .from('wishlist')
 .select(`
 id, product_id, created_at,
 products (
 id, name, price, image_url, status, average_rating,
 vendors ( id, store_name, logo_url )
 )
 `)
 .eq('user_id', req.user.profileId)
 .order('created_at', { ascending: false })

 if (error) {
 return res.status(500).json({ success: false, message: 'Failed to fetch wishlist' })
 }

 return res.status(200).json({ success: true, data: wishlist || [] })
 } catch (err) {
 console.error('[wishlist] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * POST /api/wishlist/items
 * Body: { product_id }
 */
router.post('/items', requireAuth, async (req, res) => {
 try {
 const { product_id } = req.body

 if (!product_id) {
 return res.status(400).json({ success: false, message: 'product_id is required' })
 }

 // Verify product exists
 const { data: product, error } = await supabase
 .from('products')
 .select('id, status')
 .eq('id', product_id)
 .single()

 if (error || !product) {
 return res.status(404).json({ success: false, message: 'Product not found' })
 }

 // Check if already in wishlist
 const { data: existing } = await supabase
 .from('wishlist')
 .select('id')
 .eq('user_id', req.user.profileId)
 .eq('product_id', product_id)
 .maybeSingle()

 if (existing) {
 return res.status(409).json({ success: false, message: 'Product already in wishlist' })
 }

 const { data, error: iErr } = await supabase
 .from('wishlist')
 .insert({ user_id: req.user.profileId, product_id })
 .select()
 .single()

 if (iErr || !data) {
 return res.status(500).json({ success: false, message: 'Failed to add to wishlist' })
 }

 return res.status(201).json({ success: true, data, message: 'Added to wishlist' })
 } catch (err) {
 console.error('[wishlist] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * DELETE /api/wishlist/items/:productId
 */
router.delete('/items/:productId', requireAuth, async (req, res) => {
 try {
 const { error } = await supabase
 .from('wishlist')
 .delete()
 .eq('user_id', req.user.profileId)
 .eq('product_id', req.params.productId)

 if (error) {
 return res.status(500).json({ success: false, message: 'Failed to remove from wishlist' })
 }

 return res.status(200).json({ success: true, message: 'Removed from wishlist' })
 } catch (err) {
 console.error('[wishlist] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

export default router
