/**
 * VAAHAY Admin Routes
 * All routes require super_admin role.
 *
 * Requires admin.js middleware (requireAdmin)
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { notifyUser, notifyAdmins } from '../utils/notifications.js'
import {
  enrichOrderItemsForUser,
  ensurePlatformVendorId,
  isPlatformVendorId,
  getPlatformVendorIds,
} from '../utils/ownership.js'
import { updateOrderItemStatus, updateOwnedItemsStatus } from '../utils/orderItemStatus.js'

const router = express.Router()

// Helper: get date range from query params
function dateRange(req) {
 const { from, to } = req.query
 let fromClause = ''
 let toClause = ''
 const params = []

 if (from) { params.push(from); fromClause = `AND created_at >= $${params.length}` }
 if (to) { params.push(to); toClause = `AND created_at <= $${params.length}` }

 return { fromClause, toClause, params }
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

router.get('/dashboard', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { data: orderStats } = await supabase
 .from('orders')
 .select('total, status')

 const { data: vendorStats } = await supabase
 .from('vendors')
 .select('status')

 const { data: productStats } = await supabase
 .from('products')
 .select('status')

 const { data: customerStats } = await supabase
 .from('profiles')
 .select('role')

 const totalSales = (orderStats || []).reduce((s, o) => s + parseFloat(o.total || 0), 0)
 const totalOrders = (orderStats || []).length
 const pendingVendors = (vendorStats || []).filter(v => v.status === 'PENDING').length
 const activeVendors = (vendorStats || []).filter(v => v.status === 'APPROVED').length
 const totalCustomers = (customerStats || []).filter(c => c.role === 'customer').length
 const pendingProducts = (productStats || []).filter(p => p.status === 'PENDING_REVIEW').length

 // Calculate commission from commissions table
 const { data: commissions } = await supabase
 .from('commissions').select('commission_amount')

 const totalCommission = (commissions || []).reduce((s, c) => s + parseFloat(c.commission_amount || 0), 0)

 // Pending payouts
 const { data: pendingPayouts } = await supabase
 .from('payouts').select('amount').eq('status', 'PENDING')

 const totalPendingPayouts = (pendingPayouts || []).reduce((s, p) => s + parseFloat(p.amount || 0), 0)

 res.json({
 success: true,
 data: {
 totalSales: Math.round(totalSales * 100) / 100,
 totalCommission: Math.round(totalCommission * 100) / 100,
 totalOrders,
 activeVendors,
 totalCustomers,
 pendingVendors,
 pendingProducts,
 totalPendingPayouts: Math.round(totalPendingPayouts * 100) / 100,
 },
 })
 } catch (err) {
 console.error('[admin/dashboard]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Vendors ──────────────────────────────────────────────────────────────────

router.get('/vendors', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { search, status, page = '1', limit = '20' } = req.query
 const offset = (parseInt(page) - 1) * parseInt(limit)

 let query = supabase
 .from('vendors')
 .select('*', { count: 'exact' })

 if (search) {
 query = query.or(`store_name.ilike.%${search}%,store_slug.ilike.%${search}%`)
 }
 if (status) {
 query = query.eq('status', status)
 }

 const { data, error, count } = await query
 .order('created_at', { ascending: false })
 .range(offset, offset + parseInt(limit) - 1)

 if (error) throw error
 res.json({ success: true, data: data || [], total: count || 0, page: parseInt(page), limit: parseInt(limit) })
 } catch (err) {
 console.error('[admin/vendors]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.get('/vendors/:id', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { id } = req.params

 const { data: vendor } = await supabase
 .from('vendors').select('*').eq('id', id).single()

 if (!vendor) return res.status(404).json({ success: false, message: 'Vendor not found' })

 const { data: products } = await supabase
 .from('products').select('*').eq('vendor_id', id).order('created_at', { ascending: false })

 const { data: orders } = await supabase
 .from('order_items').select('*, orders!inner(*)').eq('vendor_id', id)

 const { data: earnings } = await supabase
 .from('commissions').select('*').eq('vendor_id', id)

 const totalEarnings = (earnings || []).reduce((s, e) => s + parseFloat(e.vendor_amount || 0), 0)

 res.json({ success: true, data: { ...vendor, products: products || [], orders: orders || [], earnings: earnings || [], totalEarnings } })
 } catch (err) {
 console.error('[admin/vendors/:id]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/vendors/:id/status', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { id } = req.params
 const { status, rejection_reason } = req.body

 if (!['APPROVED', 'REJECTED', 'SUSPENDED', 'BLOCKED'].includes(status)) {
 return res.status(400).json({ success: false, message: 'Invalid status' })
 }

 const updates = { status, updated_at: new Date().toISOString() }
 if (status === 'REJECTED' && rejection_reason) updates.rejection_reason = rejection_reason
 if (status === 'APPROVED') updates.rejection_reason = null

 const { data, error } = await supabase
 .from('vendors').update(updates).eq('id', id).select().single()

 if (error || !data) return res.status(404).json({ success: false, message: 'Vendor not found' })

 // Create notification for vendor
 const { data: vendorProfile } = await supabase
 .from('vendors')
 .select('profile_id')
 .eq('id', id)
 .maybeSingle()

 if (vendorProfile) {
 await notifyUser({
 userId: vendorProfile.profile_id,
 title: `Vendor ${status.toLowerCase()}`,
 message: status === 'APPROVED'
 ? 'Your vendor application has been approved. You can now start selling.'
 : `Your vendor application was ${status.toLowerCase()}.${rejection_reason ? ' Reason: ' + rejection_reason : ''}`,
 type: 'info',
 data: { vendor_id: id, status },
 })
 }

 res.json({ success: true, data, message: `Vendor ${status.toLowerCase()} successfully` })
 } catch (err) {
 console.error('[admin/vendors/:id/status]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Products ─────────────────────────────────────────────────────────────────

router.get('/products', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { search, status, vendor_id, page = '1', limit = '20' } = req.query
 const offset = (parseInt(page) - 1) * parseInt(limit)

 let query = supabase
 .from('products')
 .select('*, vendors(store_name)', { count: 'exact' })

 if (search) query = query.or(`name.ilike.%${search}%,sku.ilike.%${search}%`)
 if (status) query = query.eq('status', status)
 if (vendor_id) query = query.eq('vendor_id', vendor_id)

 const { data, error, count } = await query
 .order('created_at', { ascending: false })
 .range(offset, offset + parseInt(limit) - 1)

 if (error) throw error
 res.json({ success: true, data: data || [], total: count || 0 })
 } catch (err) {
 console.error('[admin/products]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * POST /api/admin/products
 * Create product as Super Admin.
 * vendor_id optional — if omitted, assigns the platform store "VAAHAY Official"
 * (schema requires vendor_id NOT NULL; admin does not need to pick a vendor).
 * Default status: APPROVED (immediately public).
 */
router.post('/products', requireAuth, requireAdmin, async (req, res) => {
 try {
 const {
 name,
 description,
 short_description,
 price,
 compare_price,
 category_id,
 stock,
 sku,
 weight,
 is_featured,
 vendor_id,
 status,
 images,
 } = req.body

 if (!name || price === undefined || price === null) {
 return res.status(400).json({ success: false, message: 'Name and price are required' })
 }
 if (!category_id) {
 return res.status(400).json({ success: false, message: 'category_id is required' })
 }

 let resolvedVendorId = vendor_id
 if (!resolvedVendorId) {
 resolvedVendorId = await ensurePlatformVendorId()
 if (!resolvedVendorId) {
 return res.status(500).json({
 success: false,
 message: 'Failed to resolve platform vendor for admin product',
 })
 }
 }

 const baseSlug = String(name)
 .toLowerCase()
 .trim()
 .replace(/[^a-z0-9]+/g, '-')
 .replace(/^-+|-+$/g, '')
 const slug = `${baseSlug || 'product'}-${Date.now()}`

 const productData = {
 name: name.trim(),
 slug,
 description: description?.trim() || null,
 short_description: short_description?.trim() || null,
 price: parseFloat(price),
 compare_price: compare_price !== undefined && compare_price !== null ? parseFloat(compare_price) : null,
 category_id,
 stock: Math.max(parseInt(stock) || 0, 0),
 sku: sku?.trim() || null,
 weight: weight !== undefined && weight !== null ? parseFloat(weight) : null,
 is_featured: Boolean(is_featured),
 vendor_id: resolvedVendorId,
 status: status || 'APPROVED',
 }

 const { data: product, error } = await supabase
 .from('products')
 .insert(productData)
 .select()
 .single()

 if (error) {
 console.error('[admin/products POST]', error)
 return res.status(500).json({ success: false, message: error.message || 'Failed to create product' })
 }

 if (Array.isArray(images) && images.length > 0) {
 const imageRows = images.map((url, i) => ({
 product_id: product.id,
 image_url: typeof url === 'string' ? url : url.url,
 sort_order: i,
 is_primary: i === 0,
 }))
 await supabase.from('product_images').insert(imageRows)
 }

 res.status(201).json({ success: true, data: product, message: 'Product created' })
 } catch (err) {
 console.error('[admin/products POST]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})


router.put('/products/:id/status', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { id } = req.params
 const { status, rejection_reason } = req.body

 if (!['APPROVED', 'REJECTED', 'DISABLED', 'DRAFT'].includes(status)) {
 return res.status(400).json({ success: false, message: 'Invalid status' })
 }

 const updates = { status, updated_at: new Date().toISOString() }
 if (status === 'REJECTED' && rejection_reason) updates.rejection_reason = rejection_reason
 if (status === 'APPROVED') updates.rejection_reason = null

 const { data: product } = await supabase
 .from('products').select('vendor_id').eq('id', id).single()

 const { data, error } = await supabase
 .from('products').update(updates).eq('id', id).select().single()

 if (error || !data) return res.status(404).json({ success: false, message: 'Product not found' })

 // Notify vendor
 if (product) {
 const { data: vendor } = await supabase
 .from('vendors')
 .select('profile_id')
 .eq('id', product.vendor_id)
 .maybeSingle()

 if (vendor) {
 await notifyUser({
 userId: vendor.profile_id,
 title: `Product ${status.toLowerCase()}`,
 message: `Your product "${data.name}" has been ${status.toLowerCase()}.`,
 type: 'info',
 data: { product_id: id, status },
 })
 }
 }

 res.json({ success: true, data, message: `Product ${status.toLowerCase()} successfully` })
 } catch (err) {
 console.error('[admin/products/:id/status]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Orders ───────────────────────────────────────────────────────────────────

router.get('/orders', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { status, search, page = '1', limit = '20' } = req.query
 const offset = (parseInt(page) - 1) * parseInt(limit)

 let query = supabase
 .from('orders')
 .select(`
 *,
 order_items (
 id, product_id, vendor_id, product_name, product_image, quantity, unit_price, subtotal, status,
 vendors ( id, store_name )
 )
 `, { count: 'exact' })

 if (status) query = query.eq('status', status)
 if (search) query = query.or(`order_number.ilike.%${search}%`)

 let { data, error, count } = await query
 .order('created_at', { ascending: false })
 .range(offset, offset + parseInt(limit) - 1)

 if (error?.message?.includes('status')) {
 const retry = await supabase
 .from('orders')
 .select(`
 *,
 order_items (
 id, product_id, vendor_id, product_name, product_image, quantity, unit_price, subtotal,
 vendors ( id, store_name )
 )
 `, { count: 'exact' })
 .order('created_at', { ascending: false })
 .range(offset, offset + parseInt(limit) - 1)
 data = retry.data
 error = retry.error
 count = retry.count
 if (status) {
 // client-side filter when nested status unavailable
 }
 }

 if (error) throw error

 const customerIds = [...new Set((data || []).map((o) => o.customer_id).filter(Boolean))]
 let profilesById = {}
 if (customerIds.length) {
 const { data: profiles } = await supabase
 .from('profiles')
 .select('id, full_name, phone')
 .in('id', customerIds)
 profilesById = (profiles || []).reduce((acc, p) => {
 acc[p.id] = p
 return acc
 }, {})
 }

 const enriched = (data || []).map((order) => {
 const items = order.order_items || []
 const vendorNames = [...new Set(items.map((i) => i.vendors?.store_name).filter(Boolean))]
 const customer = profilesById[order.customer_id] || null
 return {
 ...order,
 customer,
 vendor: vendorNames.length
 ? { store_name: vendorNames.join(', ') }
 : null,
 vendors: vendorNames,
 order_items: items,
 }
 })

 // Attach ownership flags for processing UI
 const withFlags = []
 for (const order of enriched) {
 const flagged = await enrichOrderItemsForUser(req.user, order.order_items || [])
 withFlags.push({
 ...order,
 order_items: flagged.map((item) => ({
 ...item,
 vendor: item.vendors || null,
 })),
 can_process_any: flagged.some((i) => i.can_process),
 })
 }

 res.json({ success: true, data: withFlags, total: count || 0 })
 } catch (err) {
 console.error('[admin/orders]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/orders/:id/status', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { id } = req.params
 const { status, item_id: itemId } = req.body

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
 return res.json({ success: true, data: result.data.order, item: result.data.item })
 }

 // Whole-order body without item_id: only VAAHAY-owned items
 const result = await updateOwnedItemsStatus({
 user: req.user,
 orderId: id,
 status,
 })
 if (!result.ok) {
 return res.status(result.status).json({ success: false, message: result.message })
 }
 res.json({
 success: true,
 data: result.data,
 updated_items: result.updated_items || [],
 message: 'Updated only VAAHAY-owned items on this order',
 })
 } catch (err) {
 console.error('[admin/orders/:id/status]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/orders/:id/items/:itemId/status', requireAuth, requireAdmin, async (req, res) => {
 try {
 const result = await updateOrderItemStatus({
 user: req.user,
 orderId: req.params.id,
 itemId: req.params.itemId,
 status: req.body.status,
 })
 if (!result.ok) {
 return res.status(result.status).json({ success: false, message: result.message })
 }
 res.json({ success: true, data: result.data.item, order: result.data.order })
 } catch (err) {
 console.error('[admin/orders/item-status]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.get('/orders/:id', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { id } = req.params

 const { data: order } = await supabase
 .from('orders').select('*, order_items(*), payments(*)').eq('id', id).single()

 if (!order) return res.status(404).json({ success: false, message: 'Order not found' })
 res.json({ success: true, data: order })
 } catch (err) {
 console.error('[admin/orders/:id]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Customers ───────────────────────────────────────────────────────────────

router.get('/customers', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { search, page = '1', limit = '20' } = req.query
 const offset = (parseInt(page) - 1) * parseInt(limit)

 let query = supabase
 .from('profiles')
 .select('*', { count: 'exact' })
 .eq('role', 'customer')

 if (search) query = query.or(`full_name.ilike.%${search}%,phone.ilike.%${search}%`)

 const { data, error, count } = await query
 .order('created_at', { ascending: false })
 .range(offset, offset + parseInt(limit) - 1)

 if (error) throw error

 // Enrich email from auth (profiles has no email column). Never expose passwords.
 const enriched = await Promise.all(
 (data || []).map(async (profile) => {
 let email = null
 if (profile.auth_user_id) {
 const { data: authData } = await supabase.auth.admin.getUserById(profile.auth_user_id)
 email = authData?.user?.email || null
 }
 return {
 id: profile.id,
 full_name: profile.full_name,
 phone: profile.phone,
 avatar_url: profile.avatar_url,
 role: profile.role,
 created_at: profile.created_at,
 email,
 status: 'ACTIVE',
 }
 })
 )

 res.json({ success: true, data: enriched, total: count || 0 })
 } catch (err) {
 console.error('[admin/customers]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.get('/customers/:id', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { id } = req.params

 const { data: customer } = await supabase
 .from('profiles').select('*').eq('id', id).single()

 if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' })

 let email = null
 if (customer.auth_user_id) {
 const { data: authData } = await supabase.auth.admin.getUserById(customer.auth_user_id)
 email = authData?.user?.email || null
 }

 const { data: orders } = await supabase
 .from('orders').select('*').eq('customer_id', id).order('created_at', { ascending: false })

 const { data: addresses } = await supabase
 .from('addresses').select('*').eq('user_id', id)

 const totalSpend = (orders || []).reduce((s, o) => s + parseFloat(o.total || 0), 0)

 res.json({
 success: true,
 data: {
 id: customer.id,
 full_name: customer.full_name,
 phone: customer.phone,
 avatar_url: customer.avatar_url,
 role: customer.role,
 created_at: customer.created_at,
 email,
 status: 'ACTIVE',
 orders: orders || [],
 addresses: addresses || [],
 order_count: (orders || []).length,
 total_spend: totalSpend,
 },
 })
 } catch (err) {
 console.error('[admin/customers/:id]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Inventory ────────────────────────────────────────────────────────────────

router.get('/inventory', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { search, page = '1', limit = '50' } = req.query
 const offset = (parseInt(page) - 1) * parseInt(limit)
 const platformIds = await getPlatformVendorIds()

 let query = supabase
 .from('products')
 .select('id, name, sku, stock, status, vendor_id, low_stock_threshold, vendors(id, store_name, store_slug)', {
 count: 'exact',
 })

 if (search) {
 query = query.or(`name.ilike.%${search}%,sku.ilike.%${search}%`)
 }

 const { data, error, count } = await query
 .order('updated_at', { ascending: false })
 .range(offset, offset + parseInt(limit) - 1)

 if (error) throw error

 const items = (data || []).map((p) => {
 const isPlatform = platformIds.has(p.vendor_id)
 return {
 id: p.id,
 name: p.name,
 sku: p.sku,
 stock: p.stock,
 status: p.status,
 vendor_id: p.vendor_id,
 store_name: p.vendors?.store_name || '—',
 owner_type: isPlatform ? 'vaahay' : 'vendor',
 can_edit: isPlatform,
 low_stock: p.stock <= (p.low_stock_threshold || 10),
 }
 })

 res.json({ success: true, data: items, total: count || 0 })
 } catch (err) {
 console.error('[admin/inventory]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/inventory/:productId', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { productId } = req.params
 const stock = parseInt(req.body.stock, 10)
 if (Number.isNaN(stock) || stock < 0) {
 return res.status(400).json({ success: false, message: 'stock must be a non-negative integer' })
 }

 const { data: product } = await supabase
 .from('products')
 .select('id, vendor_id, name, stock')
 .eq('id', productId)
 .single()

 if (!product) return res.status(404).json({ success: false, message: 'Product not found' })

 if (!(await isPlatformVendorId(product.vendor_id))) {
 return res.status(403).json({
 success: false,
 message: 'Super Admin can only update inventory for VAAHAY-owned products',
 })
 }

 const { data: updated, error } = await supabase
 .from('products')
 .update({ stock, updated_at: new Date().toISOString() })
 .eq('id', productId)
 .select('id, name, sku, stock, status, vendor_id')
 .single()

 if (error || !updated) {
 return res.status(500).json({ success: false, message: 'Failed to update stock' })
 }

 res.json({ success: true, data: { ...updated, can_edit: true, owner_type: 'vaahay' } })
 } catch (err) {
 console.error('[admin/inventory/:id]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Commissions ──────────────────────────────────────────────────────────────

router.get('/commissions', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { vendor_id, page = '1', limit = '50' } = req.query
 const offset = (parseInt(page) - 1) * parseInt(limit)

 let query = supabase
 .from('commissions').select('*, vendors(store_name)', { count: 'exact' })

 if (vendor_id) query = query.eq('vendor_id', vendor_id)

 const { data, error, count } = await query
 .order('created_at', { ascending: false })
 .range(offset, offset + parseInt(limit) - 1)

 if (error) throw error

 const totalCommission = (data || []).reduce((s, c) => s + parseFloat(c.commission_amount || 0), 0)

 res.json({ success: true, data: data || [], total: count || 0, totalCommission })
 } catch (err) {
 console.error('[admin/commissions]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Payouts ──────────────────────────────────────────────────────────────────

router.get('/payouts', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { status, page = '1', limit = '20' } = req.query
 const offset = (parseInt(page) - 1) * parseInt(limit)

 let query = supabase
 .from('payouts').select('*, vendors(store_name)', { count: 'exact' })

 if (status) query = query.eq('status', status)

 const { data, error, count } = await query
 .order('created_at', { ascending: false })
 .range(offset, offset + parseInt(limit) - 1)

 if (error) throw error
 res.json({ success: true, data: data || [], total: count || 0 })
 } catch (err) {
 console.error('[admin/payouts]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/payouts/:id/status', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { id } = req.params
 const { status, notes } = req.body

 if (!['APPROVED', 'PROCESSING', 'PAID', 'REJECTED'].includes(status)) {
 return res.status(400).json({ success: false, message: 'Invalid status' })
 }

 const updates = { status, updated_at: new Date().toISOString() }
 if (status === 'PAID') updates.paid_at = new Date().toISOString()
 if (status === 'APPROVED') updates.approved_at = new Date().toISOString()
 if (notes) updates.notes = notes
 if (status === 'REJECTED' && req.body.rejection_reason) updates.rejection_reason = req.body.rejection_reason

 const { data: payout } = await supabase
 .from('payouts').select('vendor_id, amount').eq('id', id).single()

 const { data, error } = await supabase
 .from('payouts').update(updates).eq('id', id).select().single()

 if (error || !data) return res.status(404).json({ success: false, message: 'Payout not found' })

 // If paid, create ledger entry
 if (status === 'PAID' && payout) {
 await supabase.from('vendor_ledger').insert({
 vendor_id: payout.vendor_id,
 type: 'PAYOUT',
 amount: parseFloat(payout.amount),
 reference_type: 'payout',
 reference_id: id,
 description: `Payout of ${payout.amount} processed`,
 created_at: new Date().toISOString(),
 })
 }

 // Notify vendor
 await supabase.from('notifications').insert({
 user_id: payout.vendor_id,
 title: `Payout ${status.toLowerCase()}`,
 message: `Your payout request of ${payout.amount} has been ${status.toLowerCase()}.`,
 type: 'payout_status',
 data: { payout_id: id, status },
 })

 res.json({ success: true, data, message: `Payout ${status.toLowerCase()}` })
 } catch (err) {
 console.error('[admin/payouts/:id/status]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Analytics ────────────────────────────────────────────────────────────────

router.get('/analytics/sales', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { range = '30d' } = req.query

 let fromDate
 const now = new Date()
 switch (range) {
 case '7d': fromDate = new Date(now - 7 * 24 * 60 * 60 * 1000); break
 case '30d': fromDate = new Date(now - 30 * 24 * 60 * 60 * 1000); break
 case '90d': fromDate = new Date(now - 90 * 24 * 60 * 60 * 1000); break
 default: fromDate = new Date(now - 30 * 24 * 60 * 60 * 1000)
 }

 const { data: orders } = await supabase
 .from('orders')
 .select('total, created_at, status')
 .gte('created_at', fromDate.toISOString())

 const { data: commissions } = await supabase
 .from('commissions')
 .select('commission_amount, vendor_amount, created_at')
 .gte('created_at', fromDate.toISOString())

 // Group by date
 const byDate = {}
 for (const o of (orders || [])) {
 const day = o.created_at.slice(0, 10)
 if (!byDate[day]) byDate[day] = { gross: 0, orders: 0 }
 byDate[day].gross += parseFloat(o.total || 0)
 byDate[day].orders += 1
 }

 const series = Object.entries(byDate).map(([label, v]) => ({
 label,
 gross: Math.round(v.gross * 100) / 100,
 orders: v.orders,
 }))

 res.json({ success: true, data: { series, totalSales: orders?.reduce((s, o) => s + parseFloat(o.total || 0), 0), totalOrders: orders?.length } })
 } catch (err) {
 console.error('[admin/analytics/sales]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.get('/analytics/categories', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { data: products } = await supabase
 .from('products').select('category_id, categories(name)')

 const byCat = {}
 for (const p of (products || [])) {
 const cat = p.categories?.name || p.category_id || 'Uncategorized'
 byCat[cat] = (byCat[cat] || 0) + 1
 }

 res.json({ success: true, data: Object.entries(byCat).map(([name, count]) => ({ name, count })) })
 } catch (err) {
 console.error('[admin/analytics/categories]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.get('/analytics/vendors', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { data: vendors } = await supabase
 .from('vendors').select('id, store_name, status')

 const result = await Promise.all(
 (vendors || []).map(async (v) => {
 const { data: orders } = await supabase
 .from('order_items').select('subtotal').eq('vendor_id', v.id)
 const total = (orders || []).reduce((s, o) => s + parseFloat(o.subtotal || 0), 0)
 return { ...v, totalSales: Math.round(total * 100) / 100, orderCount: orders?.length || 0 }
 }),
 )

 res.json({ success: true, data: result })
 } catch (err) {
 console.error('[admin/analytics/vendors]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Categories ───────────────────────────────────────────────────────────────

router.get('/categories', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { data, error } = await supabase.from('categories').select('*').order('sort_order')
 if (error) throw error
 res.json({ success: true, data: data || [] })
 } catch (err) {
 console.error('[admin/categories]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.post('/categories', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { name, slug, description, image_url, parent_id, sort_order } = req.body
 const { data, error } = await supabase.from('categories').insert({
 name, slug, description, image_url, parent_id, sort_order: sort_order || 0,
 }).select().single()

 if (error) return res.status(400).json({ success: false, message: error.message })
 res.status(201).json({ success: true, data, message: 'Category created' })
 } catch (err) {
 console.error('[admin/categories POST]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/categories/:id', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { id } = req.params
 const { name, slug, description, image_url, parent_id, sort_order, is_active } = req.body

 const { data, error } = await supabase
 .from('categories').update({ name, slug, description, image_url, parent_id, sort_order, is_active }).eq('id', id).select().single()

 if (error || !data) return res.status(404).json({ success: false, message: 'Category not found' })
 res.json({ success: true, data, message: 'Category updated' })
 } catch (err) {
 console.error('[admin/categories PUT]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.delete('/categories/:id', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { error } = await supabase.from('categories').delete().eq('id', req.params.id)
 if (error) return res.status(400).json({ success: false, message: error.message })
 res.json({ success: true, message: 'Category deleted' })
 } catch (err) {
 console.error('[admin/categories DELETE]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Banners ──────────────────────────────────────────────────────────────────

router.get('/banners', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { data, error } = await supabase.from('banners').select('*').order('sort_order')
 if (error) throw error
 res.json({ success: true, data: data || [] })
 } catch (err) {
 console.error('[admin/banners]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.post('/banners', requireAuth, requireAdmin, async (req, res) => {
 try {
 const {
 title,
 description,
 subtitle,
 image_url,
 cta_text,
 cta_link,
 sort_order,
 start_date,
 end_date,
 is_active,
 } = req.body
 // Map subtitle → description if description omitted
 const desc = description ?? subtitle ?? null
 const { data, error } = await supabase.from('banners').insert({
 title,
 description: desc,
 image_url,
 cta_text,
 cta_link,
 sort_order: sort_order || 0,
 start_date,
 end_date,
 is_active: is_active !== undefined ? Boolean(is_active) : true,
 }).select().single()

 if (error) return res.status(400).json({ success: false, message: error.message })
 res.status(201).json({ success: true, data, message: 'Banner created' })
 } catch (err) {
 console.error('[admin/banners POST]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/banners/:id', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { id } = req.params
 const {
 title,
 description,
 subtitle,
 image_url,
 cta_text,
 cta_link,
 sort_order,
 is_active,
 start_date,
 end_date,
 } = req.body

 const updates = {
 title,
 image_url,
 cta_text,
 cta_link,
 sort_order,
 is_active,
 start_date,
 end_date,
 }
 if (description !== undefined || subtitle !== undefined) {
 updates.description = description ?? subtitle
 }

 const { data, error } = await supabase
 .from('banners').update(updates).eq('id', id).select().single()

 if (error || !data) return res.status(404).json({ success: false, message: 'Banner not found' })
 res.json({ success: true, data, message: 'Banner updated' })
 } catch (err) {
 console.error('[admin/banners PUT]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.delete('/banners/:id', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { error } = await supabase.from('banners').delete().eq('id', req.params.id)
 if (error) return res.status(400).json({ success: false, message: error.message })
 res.json({ success: true, message: 'Banner deleted' })
 } catch (err) {
 console.error('[admin/banners DELETE]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Reviews ──────────────────────────────────────────────────────────────────

router.get('/reviews', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { status, page = '1', limit = '20' } = req.query
 const offset = (parseInt(page) - 1) * parseInt(limit)

 let query = supabase
 .from('reviews')
 .select('*, products(name), profiles(full_name)', { count: 'exact' })

 if (status) query = query.eq('status', status)

 const { data, error, count } = await query
 .order('created_at', { ascending: false })
 .range(offset, offset + parseInt(limit) - 1)

 if (error) throw error
 res.json({ success: true, data: data || [], total: count || 0 })
 } catch (err) {
 console.error('[admin/reviews]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/reviews/:id/status', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { id } = req.params
 const { status } = req.body

 if (!['APPROVED', 'REJECTED', 'FLAGGED'].includes(status)) {
 return res.status(400).json({ success: false, message: 'Invalid status' })
 }

 const { data, error } = await supabase
 .from('reviews').update({ status, updated_at: new Date().toISOString() }).eq('id', id).select().single()

 if (error || !data) return res.status(404).json({ success: false, message: 'Review not found' })
 res.json({ success: true, data, message: `Review ${status.toLowerCase()}` })
 } catch (err) {
 console.error('[admin/reviews/:id/status]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Coupons ──────────────────────────────────────────────────────────────────

router.get('/coupons', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { data, error } = await supabase.from('coupons').select('*').order('created_at', { ascending: false })
 if (error) throw error
 res.json({ success: true, data: data || [] })
 } catch (err) {
 console.error('[admin/coupons]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.post('/coupons', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { code, discount_type, discount_value, minimum_order, maximum_discount, start_date, end_date, usage_limit, per_customer_limit, vendor_id, applicable_products, status } = req.body

 const { data, error } = await supabase.from('coupons').insert({
 code: code.toUpperCase().trim(),
 discount_type,
 discount_value: parseFloat(discount_value),
 minimum_order: parseFloat(minimum_order) || 0,
 maximum_discount: maximum_discount ? parseFloat(maximum_discount) : null,
 start_date, end_date,
 usage_limit: parseInt(usage_limit) || 0,
 per_customer_limit: parseInt(per_customer_limit) || 1,
 vendor_id: vendor_id || null,
 applicable_products: applicable_products || null,
 status: status || 'ACTIVE',
 }).select().single()

 if (error) return res.status(400).json({ success: false, message: error.message })
 res.status(201).json({ success: true, data, message: 'Coupon created' })
 } catch (err) {
 console.error('[admin/coupons POST]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/coupons/:id', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { id } = req.params
 const updates = req.body
 if (updates.code) updates.code = updates.code.toUpperCase().trim()
 if (updates.discount_value) updates.discount_value = parseFloat(updates.discount_value)
 if (updates.minimum_order) updates.minimum_order = parseFloat(updates.minimum_order)

 const { data, error } = await supabase
 .from('coupons').update(updates).eq('id', id).select().single()

 if (error || !data) return res.status(404).json({ success: false, message: 'Coupon not found' })
 res.json({ success: true, data, message: 'Coupon updated' })
 } catch (err) {
 console.error('[admin/coupons PUT]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.delete('/coupons/:id', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { error } = await supabase.from('coupons').delete().eq('id', req.params.id)
 if (error) return res.status(400).json({ success: false, message: error.message })
 res.json({ success: true, message: 'Coupon deleted' })
 } catch (err) {
 console.error('[admin/coupons DELETE]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Settings ─────────────────────────────────────────────────────────────────

router.get('/settings', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { data, error } = await supabase.from('settings').select('*')
 if (error) throw error
 const settings = {}
 for (const s of (data || [])) settings[s.key] = s.value
 res.json({ success: true, data: settings })
 } catch (err) {
 console.error('[admin/settings]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/settings/:key', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { key } = req.params
 const { value, description } = req.body

 const { data, error } = await supabase
 .from('settings').upsert({ key, value, description: description || key, updated_at: new Date().toISOString() }, { onConflict: 'key' }).select().single()

 if (error) return res.status(400).json({ success: false, message: error.message })
 res.json({ success: true, data, message: 'Setting updated' })
 } catch (err) {
 console.error('[admin/settings PUT]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Refunds ──────────────────────────────────────────────────────────────────

router.post('/refunds', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { order_id, order_item_id, amount, reason } = req.body

 if (!order_id || !order_item_id || !amount) {
 return res.status(400).json({ success: false, message: 'order_id, order_item_id, and amount are required' })
 }

 const { data: orderItem } = await supabase
 .from('order_items').select('*, orders!inner(user_id)').eq('id', order_item_id).single()

 if (!orderItem) return res.status(404).json({ success: false, message: 'Order item not found' })

 const { data: order } = await supabase
 .from('orders').select('payment_status').eq('id', order_id).single()

 if (!order || order.payment_status !== 'PAID') {
 return res.status(400).json({ success: false, message: 'Order must be paid to refund' })
 }

 const refundAmount = parseFloat(amount)

 // Update order status (order_items has no status column)
 await supabase.from('orders').update({ status: 'REFUNDED', payment_status: 'REFUNDED', updated_at: new Date().toISOString() }).eq('id', order_id)

 // Get commission to reverse
 const { data: commission } = await supabase
 .from('commissions').select('vendor_id, commission_rate, commission_amount, vendor_amount').eq('order_item_id', order_item_id).single()

 // Create ledger entries
 const ledgerEntries = [
 {
 vendor_id: commission?.vendor_id,
 type: 'REFUND',
 amount: refundAmount,
 reference_type: 'refund',
 reference_id: order_id,
 description: `Refund of ${refundAmount} for order ${order_id}`,
 },
 ]

 if (commission) {
 ledgerEntries.push({
 vendor_id: commission.vendor_id,
 type: 'COMMISSION',
 amount: parseFloat(commission.commission_amount || 0),
 reference_type: 'refund',
 reference_id: order_id,
 description: `Commission reversal for refund`,
 })
 }

 await supabase.from('vendor_ledger').insert(ledgerEntries)

 // Create payment record
 await supabase.from('payments').insert({
 order_id,
 amount: refundAmount,
 method: 'other',
 status: 'REFUNDED',
 transaction_id: `refund-${Date.now()}`,
 gateway_response: { demo: true, label: 'REFUND' },
 })

 res.json({ success: true, message: 'Refund processed successfully' })
 } catch (err) {
 console.error('[admin/refunds]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

// ─── Notifications ────────────────────────────────────────────────────────────

router.get('/notifications', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { data, error } = await supabase
 .from('notifications')
 .select('*')
 .eq('user_id', req.user.profileId)
 .order('created_at', { ascending: false })
 .limit(100)

 if (error) throw error
 const unreadCount = (data || []).filter((n) => !n.read).length
 res.json({ success: true, data: data || [], unreadCount })
 } catch (err) {
 console.error('[admin/notifications]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

router.put('/notifications/:id/read', requireAuth, requireAdmin, async (req, res) => {
 try {
 const { data, error } = await supabase
 .from('notifications')
 .update({ read: true })
 .eq('id', req.params.id)
 .eq('user_id', req.user.profileId)
 .select()
 .single()

 if (error || !data) {
 return res.status(404).json({ success: false, message: 'Notification not found' })
 }
 res.json({ success: true, data })
 } catch (err) {
 console.error('[admin/notifications/:id/read]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

export default router
