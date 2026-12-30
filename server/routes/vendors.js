/**
 * VAAHAY Vendor Routes
 *
 * POST /api/vendors/register - Register as vendor (PENDING)
 * GET /api/vendors/me - Current vendor profile
 * PUT /api/vendors/me - Update vendor profile
 * GET /api/vendors/me/products - Approved vendor's own products (with images & category)
 * GET /api/vendors/me/orders - Approved vendor's own order items
 * GET /api/vendors/me/earnings - Approved vendor's real earnings summary
 * GET /api/vendors/me/ledger - Approved vendor's ledger transactions
 * POST /api/vendors/me/payouts - Approved vendor requests payout
 * GET /api/vendors/me/payouts - Approved vendor payout history
 * GET /api/vendors/:id - Public approved vendor info
 * GET /api/vendors/:id/products - Public approved vendor products
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { notifyAdmins } from '../utils/notifications.js'
import { isValidUuid, parsePagination, parseFiniteNumber } from '../utils/sanitize.js'

const router = express.Router()

// ─── helpers ────────────────────────────────────────────────────────────────

async function getVendorForProfile(profileId) {
  const { data, error } = await supabase
    .from('vendors')
    .select('*')
    .eq('profile_id', profileId)
    .maybeSingle()

  if (error || !data) return null
  return data
}

async function requireApprovedVendor(req, res) {
  if (req.user.role !== 'vendor') {
    res.status(403).json({ success: false, message: 'Forbidden – vendor access only' })
    return null
  }
  const vendor = await getVendorForProfile(req.user.profileId)
  if (!vendor) {
    res.status(403).json({ success: false, message: 'Vendor profile not found' })
    return null
  }
  if (vendor.status !== 'APPROVED') {
    res.status(403).json({ success: false, message: `Vendor account is ${vendor.status}` })
    return null
  }
  return vendor
}

async function computeVendorFinancials(vendorId) {
  const [{ data: commissions }, { data: ledger }, { data: payouts }] = await Promise.all([
    supabase
      .from('commissions')
      .select('gross_amount, commission_rate, commission_amount, vendor_amount, order_id, created_at')
      .eq('vendor_id', vendorId),
    supabase
      .from('vendor_ledger')
      .select('id, type, amount, reference_type, reference_id, description, created_at')
      .eq('vendor_id', vendorId)
      .order('created_at', { ascending: false }),
    supabase
      .from('payouts')
      .select('id, amount, status, requested_at, paid_at')
      .eq('vendor_id', vendorId),
  ])

  const grossSales = (commissions || []).reduce((s, c) => s + parseFloat(c.gross_amount || 0), 0)
  const totalCommission = (commissions || []).reduce((s, c) => s + parseFloat(c.commission_amount || 0), 0)
  const totalEarnings = (commissions || []).reduce((s, c) => s + parseFloat(c.vendor_amount || 0), 0)

  const refunds = (ledger || [])
    .filter((entry) => entry.type === 'REFUND')
    .reduce((s, entry) => s + Math.abs(parseFloat(entry.amount || 0)), 0)

  const paidAmount = (payouts || [])
    .filter((p) => p.status === 'PAID')
    .reduce((s, p) => s + parseFloat(p.amount || 0), 0)

  const reservedPayouts = (payouts || [])
    .filter((p) => ['REQUESTED', 'APPROVED', 'PROCESSING'].includes(p.status))
    .reduce((s, p) => s + parseFloat(p.amount || 0), 0)

  const availableBalance = Math.max(0, totalEarnings - refunds - paidAmount - reservedPayouts)

  const r2 = (n) => Math.round(n * 100) / 100

  return {
    gross_sales: r2(grossSales),
    grossSales: r2(grossSales),
    commission: r2(totalCommission),
    totalCommission: r2(totalCommission),
    totalEarnings: r2(totalEarnings),
    refunds: r2(refunds),
    paid_amount: r2(paidAmount),
    totalPaid: r2(paidAmount),
    pending_balance: r2(reservedPayouts),
    totalPending: r2(availableBalance),
    available_balance: r2(availableBalance),
    availableBalance: r2(availableBalance),
    ledger: ledger || [],
  }
}

async function attachImagesToProducts(products) {
  if (!products.length) return products
  const ids = products.map((p) => p.id)
  const { data: images } = await supabase
    .from('product_images')
    .select('id, product_id, image_url, is_primary, sort_order')
    .in('product_id', ids)
    .order('sort_order', { ascending: true })

  const byProduct = {}
  for (const img of images || []) {
    if (!byProduct[img.product_id]) byProduct[img.product_id] = []
    byProduct[img.product_id].push(img)
  }

  return products.map((p) => {
    const list = byProduct[p.id] || []
    const primary = list.find((i) => i.is_primary) || list[0]
    return {
      ...p,
      image_url: primary?.image_url || null,
      images: list,
    }
  })
}

// ─── routes ─────────────────────────────────────────────────────────────────

/**
 * POST /api/vendors/register
 */
router.post('/register', requireAuth, async (req, res) => {
  try {
    if (req.user.role === 'super_admin') {
      return res.status(403).json({
        success: false,
        message: 'Super Admin accounts cannot register as vendors.',
      })
    }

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
    } = req.body || {}

    if (!store_name || !String(store_name).trim()) {
      return res.status(400).json({ success: false, message: 'store_name is required' })
    }

    const cleanedStoreName = String(store_name).trim()
    if (cleanedStoreName.length < 2 || cleanedStoreName.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'store_name must be between 2 and 120 characters',
      })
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

    const baseSlug =
      String(rawSlug || cleanedStoreName)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'store'

    let slug = baseSlug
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
      slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}-${i}`
    }

    const previousRole = req.user.role
    const { data, error } = await supabase
      .from('vendors')
      .insert({
        profile_id: req.user.profileId,
        store_name: cleanedStoreName,
        store_slug: slug,
        description: description ? String(description).trim() : null,
        business_type: business_type ? String(business_type).trim() : null,
        business_name: business_name ? String(business_name).trim() : cleanedStoreName,
        country: country ? String(country).trim() : 'India',
        state: state ? String(state).trim() : null,
        city: city ? String(city).trim() : null,
        address: address ? String(address).trim() : null,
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

    const { error: roleErr } = await supabase
      .from('profiles')
      .update({ role: 'vendor', updated_at: new Date().toISOString() })
      .eq('id', req.user.profileId)

    if (roleErr) {
      console.error('[vendor/register] Role update failed, rolling back vendor:', roleErr.message)
      await supabase.from('vendors').delete().eq('id', data.id)
      await supabase
        .from('profiles')
        .update({ role: previousRole, updated_at: new Date().toISOString() })
        .eq('id', req.user.profileId)
      return res.status(500).json({ success: false, message: 'Failed to finalize vendor registration' })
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
    const vendor = await getVendorForProfile(req.user.profileId)
    if (!vendor) {
      return res.status(403).json({ success: false, message: 'Vendor profile not found' })
    }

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
      'store_name',
      'description',
      'country',
      'state',
      'city',
      'address',
      'business_type',
      'business_name',
      'tax_number',
      'logo_url',
      'banner_url',
    ]

    const updates = {}
    for (const key of allowed) {
      if (req.body?.[key] !== undefined) {
        if (key === 'store_name') {
          const cleaned = String(req.body[key]).trim()
          if (!cleaned) {
            return res.status(400).json({ success: false, message: 'store_name cannot be empty' })
          }
          updates[key] = cleaned
        } else {
          updates[key] = req.body[key]
        }
      }
    }
    updates.updated_at = new Date().toISOString()

    // If phone is supplied, store on profiles.phone (vendors table has no phone column)
    if (req.body?.phone !== undefined) {
      await supabase
        .from('profiles')
        .update({ phone: req.body.phone || null, updated_at: new Date().toISOString() })
        .eq('id', req.user.profileId)
    }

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
    const vendor = await requireApprovedVendor(req, res)
    if (!vendor) return

    const { from, to } = parsePagination(req.query, { defaultLimit: 50, maxLimit: 200 })

    const { data, error, count } = await supabase
      .from('products')
      .select('*, categories(id, name)', { count: 'exact' })
      .eq('vendor_id', vendor.id)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to fetch products' })
    }

    const enriched = await attachImagesToProducts(data || [])
    return res.status(200).json({
      success: true,
      data: enriched,
      total: count ?? enriched.length,
    })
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
    const vendor = await requireApprovedVendor(req, res)
    if (!vendor) return

    const { data, error } = await supabase
      .from('order_items')
      .select(`
        id, order_id, product_id, product_name, product_image, quantity, unit_price, subtotal,
        commission_rate, commission_amount, vendor_earning, status, created_at,
        orders ( id, order_number, status, payment_status, created_at, shipping_address )
      `)
      .eq('vendor_id', vendor.id)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('[vendor/me/orders] error:', error.message)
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
    const vendor = await requireApprovedVendor(req, res)
    if (!vendor) return

    const financials = await computeVendorFinancials(vendor.id)
    return res.status(200).json({ success: true, data: financials })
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
    const vendor = await requireApprovedVendor(req, res)
    if (!vendor) return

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
 * Body: { amount, notes? }
 */
router.post('/me/payouts', requireAuth, async (req, res) => {
  try {
    const vendor = await requireApprovedVendor(req, res)
    if (!vendor) return

    const amount = parseFiniteNumber(req.body?.amount)
    if (amount === null || Number.isNaN(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Amount must be a positive number' })
    }

    const financials = await computeVendorFinancials(vendor.id)
    if (amount > financials.available_balance) {
      return res.status(422).json({
        success: false,
        message: `Requested amount exceeds available balance of ${financials.available_balance.toFixed(2)}`,
        data: { available_balance: financials.available_balance },
      })
    }

    const { data, error } = await supabase
      .from('payouts')
      .insert({
        vendor_id: vendor.id,
        amount: Math.round(amount * 100) / 100,
        status: 'REQUESTED',
        notes: req.body?.notes ? String(req.body.notes).trim() : null,
      })
      .select()
      .single()

    if (error || !data) {
      console.error('[vendor/me/payouts] insert error:', error?.message)
      return res.status(500).json({ success: false, message: 'Failed to create payout request' })
    }

    await notifyAdmins({
      title: 'New payout request',
      message: `${vendor.store_name} requested a payout of ₹${amount.toFixed(2)}.`,
      type: 'payment',
      data: { payout_id: data.id, vendor_id: vendor.id, amount },
    })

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
    const vendor = await requireApprovedVendor(req, res)
    if (!vendor) return

    const { data, error } = await supabase
      .from('payouts')
      .select('*')
      .eq('vendor_id', vendor.id)
      .order('requested_at', { ascending: false })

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
 * GET /api/vendors/:id - public approved vendor info
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Vendor not found' })
    }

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
 * GET /api/vendors/:id/products - public approved vendor products
 */
router.get('/:id/products', async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Vendor not found' })
    }

    const { data: vendor } = await supabase
      .from('vendors')
      .select('id')
      .eq('id', id)
      .eq('status', 'APPROVED')
      .maybeSingle()

    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' })
    }

    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('vendor_id', id)
      .eq('status', 'APPROVED')
      .order('created_at', { ascending: false })

    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to fetch products' })
    }

    const enriched = await attachImagesToProducts(data || [])
    return res.status(200).json({ success: true, data: enriched })
  } catch (err) {
    console.error('[vendor/:id/products] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
