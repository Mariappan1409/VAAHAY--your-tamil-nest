/**
 * VAAHAY Vendor Routes
 *
 * POST /api/vendors/register - Register as vendor
 * GET /api/vendors/me - Current vendor profile
 * PUT /api/vendors/me - Update vendor profile
 * GET /api/vendors/me/products - Vendor's own products
 * GET /api/vendors/me/orders - Vendor's order items (their items)
 * GET /api/vendors/me/earnings - Earnings summary
 * GET /api/vendors/me/ledger - Ledger transactions
 * POST /api/vendors/me/payouts - Request payout
 * GET /api/vendors/me/payouts - Payout history
 * GET /api/vendors/:id - Public vendor info
 * GET /api/vendors/:id/products - Public vendor products
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyAdmins } from '../utils/notifications.js'

const router = express.Router()

// ─── helpers ────────────────────────────────────────────────────────────────

/**
 * Get the vendor row for the current authenticated user.
 * Uses profile_id which links profiles → vendors.
 */
async function getVendorForProfile(profileId) {
 const { data, error } = await supabase
 .from('vendors')
 .select('*')
 .eq('profile_id', profileId)
 .single()

 if (error || !data) return null
 return data
}

async function getVendorOrFail(req, res) {
 const vendor = await getVendorForProfile(req.user.profileId)
 if (!vendor) {
 return res.status(403).json({ success: false, message: 'Vendor profile not found' })
 }
 return vendor
}

// ─── routes ─────────────────────────────────────────────────────────────────

/**
 * POST /api/vendors/register
 * Body: { store_name, slug?, description, business_type, country, state, city, address, tax_number|gst_number, business_name }
 */
router.post('/register', requireAuth, async (req, res) => {
  try {
    const {
      store_name,
      slug: rawSlug,
      description,
      business_type,
      country,
      state,
      city,
      address,
      tax_number,
      gst_number,
      business_name,
    } = req.body

    if (!store_name || !String(store_name).trim()) {
      return res.status(400).json({ success: false, message: 'store_name is required' })
    }

    const baseSlug = String(rawSlug || store_name)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'store'

    let slug = baseSlug
    // Ensure unique slug
    for (let i = 0; i < 5; i++) {
      const candidate = i === 0 ? slug : `${baseSlug}-${Date.now().toString(36).slice(-4)}`
      const { data: existing } = await supabase
        .from('vendors')
        .select('id')
        .eq('store_slug', candidate)
        .maybeSingle()
      if (!existing) {
        slug = candidate
        break
      }
      slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`
    }

    const { data: alreadyAVendor } = await supabase
      .from('vendors')
      .select('id, status')
      .eq('profile_id', req.user.profileId)
      .maybeSingle()

    if (alreadyAVendor) {
      return res.status(409).json({
        success: false,
        message: 'You already have a vendor profile',
        data: alreadyAVendor,
      })
    }

    // Ensure profile role is vendor before creating store
    await supabase
      .from('profiles')
      .update({ role: 'vendor', updated_at: new Date().toISOString() })
      .eq('id', req.user.profileId)

    const { data, error } = await supabase
      .from('vendors')
      .insert({
        profile_id: req.user.profileId,
        store_name: store_name.trim(),
        store_slug: slug,
        description: description || null,
        business_type: business_type || null,
        business_name: business_name || store_name.trim(),
        country: country || 'India',
        state: state || null,
        city: city || null,
        address: address || null,
        tax_number: tax_number || gst_number || null,
        status: 'PENDING',
        commission_rate: 10,
      })
      .select()
      .single()

    if (error || !data) {
      console.error('[vendor/register] Supabase error:', error)
      return res.status(500).json({
        success: false,
        message: error?.message || 'Failed to create vendor profile',
      })
    }

    await notifyAdmins({
      title: 'New vendor registration',
      message: `New vendor registration requires approval: ${data.store_name}.`,
      type: 'info',
      data: { vendor_id: data.id, store_name: data.store_name },
    })

    return res.status(201).json({
      success: true,
      data,
      message: 'Registration successful. Your seller account is waiting for approval.',
    })
  } catch (err) {
    console.error('[vendor/register] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})


/**
 * GET /api/vendors/me
 */
router.get('/me', requireAuth, async (req, res) => {
 try {
 const vendor = await getVendorOrFail(req, res)
 if (!vendor) return

 return res.status(200).json({ success: true, data: vendor })
 } catch (err) {
 console.error('[vendor/me] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * PUT /api/vendors/me
 */
router.put('/me', requireAuth, async (req, res) => {
 try {
 const vendor = await getVendorForProfile(req.user.profileId)
 if (!vendor) {
 return res.status(403).json({ success: false, message: 'Vendor profile not found' })
 }

 const allowed = [
 'store_name', 'description', 'country', 'state', 'city', 'address',
 'business_type', 'business_name', 'tax_number', 'phone',
 'logo_url', 'banner_url',
 ]

 const updates = {}
 for (const key of allowed) {
 if (req.body[key] !== undefined) updates[key] = req.body[key]
 }
 updates.updated_at = new Date().toISOString()

 const { data, error } = await supabase
 .from('vendors')
 .update(updates)
 .eq('id', vendor.id)
 .select()
 .single()

 if (error || !data) {
 return res.status(500).json({ success: false, message: 'Failed to update vendor profile' })
 }

 return res.status(200).json({ success: true, data })
 } catch (err) {
 console.error('[vendor/me] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * GET /api/vendors/me/products
 */
router.get('/me/products', requireAuth, async (req, res) => {
 try {
 const vendor = await getVendorForProfile(req.user.profileId)
 if (!vendor) {
 return res.status(403).json({ success: false, message: 'Vendor profile not found' })
 }

 const { data, error } = await supabase
 .from('products')
 .select('*')
 .eq('vendor_id', vendor.id)
 .order('created_at', { ascending: false })

 if (error) {
 return res.status(500).json({ success: false, message: 'Failed to fetch products' })
 }

 return res.status(200).json({ success: true, data: data || [] })
 } catch (err) {
 console.error('[vendor/me/products] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * GET /api/vendors/me/orders - order items for this vendor's products
 */
router.get('/me/orders', requireAuth, async (req, res) => {
 try {
 const vendor = await getVendorForProfile(req.user.profileId)
 if (!vendor) {
 return res.status(403).json({ success: false, message: 'Vendor profile not found' })
 }

 const { data, error } = await supabase
 .from('order_items')
 .select(`
 id, order_id, product_id, quantity, unit_price, total, status, created_at, updated_at,
 orders ( id, order_number, status, created_at, customer_id ),
 products ( id, name, image_url )
 `)
 .eq('vendor_id', vendor.id)
 .order('created_at', { ascending: false })

 if (error) {
 return res.status(500).json({ success: false, message: 'Failed to fetch orders' })
 }

 return res.status(200).json({ success: true, data: data || [] })
 } catch (err) {
 console.error('[vendor/me/orders] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * GET /api/vendors/me/earnings
 */
router.get('/me/earnings', requireAuth, async (req, res) => {
 try {
 const vendor = await getVendorForProfile(req.user.profileId)
 if (!vendor) {
 return res.status(403).json({ success: false, message: 'Vendor profile not found' })
 }

 const { data: commissions } = await supabase
 .from('commissions')
 .select('gross_amount, commission_rate, commission_amount, vendor_amount, status, created_at')
 .eq('vendor_id', vendor.id)

 const { data: ledger } = await supabase
 .from('vendor_ledger')
 .select('type, amount, reference_type, description, created_at')
 .eq('vendor_id', vendor.id)

 let totalEarnings = 0
 let totalCommission = 0
 let totalPaid = 0
 let totalPending = 0

 for (const c of (commissions || [])) {
 totalEarnings += parseFloat(c.vendor_amount || 0)
 totalCommission += parseFloat(c.commission_amount || 0)
 // No status field on commissions - all pending until payout
 totalPending += parseFloat(c.vendor_amount || 0)
 }

 return res.status(200).json({
 success: true,
 data: {
 totalEarnings: Math.round(totalEarnings * 100) / 100,
 totalCommission: Math.round(totalCommission * 100) / 100,
 totalPaid: Math.round(totalPaid * 100) / 100,
 totalPending: Math.round(totalPending * 100) / 100,
 ledger: ledger || [],
 },
 })
 } catch (err) {
 console.error('[vendor/me/earnings] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * GET /api/vendors/me/ledger
 */
router.get('/me/ledger', requireAuth, async (req, res) => {
 try {
 const vendor = await getVendorForProfile(req.user.profileId)
 if (!vendor) {
 return res.status(403).json({ success: false, message: 'Vendor profile not found' })
 }

 const { data, error } = await supabase
 .from('vendor_ledger')
 .select('*')
 .eq('vendor_id', vendor.id)
 .order('created_at', { ascending: false })

 if (error) {
 return res.status(500).json({ success: false, message: 'Failed to fetch ledger' })
 }

 return res.status(200).json({ success: true, data: data || [] })
 } catch (err) {
 console.error('[vendor/me/ledger] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * POST /api/vendors/me/payouts
 * Body: { amount }
 */
router.post('/me/payouts', requireAuth, async (req, res) => {
 try {
 const vendor = await getVendorForProfile(req.user.profileId)
 if (!vendor) {
 return res.status(403).json({ success: false, message: 'Vendor profile not found' })
 }

 if (vendor.status !== 'APPROVED') {
 return res.status(403).json({ success: false, message: 'Vendor account must be approved' })
 }

 const amount = parseFloat(req.body.amount)
 if (isNaN(amount) || amount <= 0) {
 return res.status(400).json({ success: false, message: 'Amount must be a positive number' })
 }

 // Check available balance
 const { data: commissions } = await supabase
 .from('commissions')
 .select('vendor_amount, status')
 .eq('vendor_id', vendor.id)
 .in('status', ['PENDING', 'APPROVED'])

 const available = (commissions || []).reduce((sum, c) => sum + parseFloat(c.vendor_amount || 0), 0)

 if (amount > available) {
 return res.status(422).json({
 success: false,
 message: `Requested amount exceeds available balance of ${available.toFixed(2)}`,
 data: { available_balance: available },
 })
 }

 const { data, error } = await supabase
 .from('payouts')
 .insert({
 vendor_id: vendor.id,
 amount,
 currency: 'INR',
 status: 'PENDING',
 })
 .select()
 .single()

 if (error || !data) {
 return res.status(500).json({ success: false, message: 'Failed to create payout request' })
 }

 return res.status(201).json({ success: true, data, message: 'Payout request submitted' })
 } catch (err) {
 console.error('[vendor/me/payouts] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * GET /api/vendors/me/payouts
 */
router.get('/me/payouts', requireAuth, async (req, res) => {
 try {
 const vendor = await getVendorOrFail(req, res)
 if (!vendor) return

 const { data, error } = await supabase
 .from('payouts')
 .select('*')
 .eq('vendor_id', vendor.id)
 .order('created_at', { ascending: false })

 if (error) {
 return res.status(500).json({ success: false, message: 'Failed to fetch payouts' })
 }

 return res.status(200).json({ success: true, data: data || [] })
 } catch (err) {
 console.error('[vendor/me/payouts] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * GET /api/vendors/:id - public vendor info
 */
router.get('/:id', async (req, res) => {
 try {
 const { id } = req.params

 const { data, error } = await supabase
 .from('vendors')
 .select('id, store_name, store_slug, description, logo_url, banner_url, city, state, created_at')
 .eq('id', id)
 .eq('status', 'APPROVED')
 .single()

 if (error || !data) {
 return res.status(404).json({ success: false, message: 'Vendor not found' })
 }

 return res.status(200).json({ success: true, data })
 } catch (err) {
 console.error('[vendor/:id] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * GET /api/vendors/:id/products - public vendor products
 */
router.get('/:id/products', async (req, res) => {
 try {
 const { id } = req.params

 const { data, error } = await supabase
 .from('products')
 .select('*')
 .eq('vendor_id', id)
 .eq('status', 'APPROVED')
 .order('created_at', { ascending: false })

 if (error) {
 return res.status(500).json({ success: false, message: 'Failed to fetch products' })
 }

 return res.status(200).json({ success: true, data: data || [] })
 } catch (err) {
 console.error('[vendor/:id/products] Unexpected error:', err)
 return res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

export default router
