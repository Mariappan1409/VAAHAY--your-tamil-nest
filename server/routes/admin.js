/**
 * VAAHAY Admin Routes
 * All routes require super_admin role.
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { notifyUser } from '../utils/notifications.js'
import {
  enrichOrderItemsForUser,
  ensurePlatformVendorId,
  isPlatformVendorId,
  getPlatformVendorIds,
} from '../utils/ownership.js'
import { updateOrderItemStatus, updateOwnedItemsStatus } from '../utils/orderItemStatus.js'
import { emailForProfile } from '../utils/profileEmail.js'
import {
  isValidUuid,
  sanitizeSearch,
  parsePagination,
  parseFiniteNumber,
  parseNonNegativeInt,
  parsePositiveInt,
} from '../utils/sanitize.js'

const router = express.Router()

function rangeToStartDate(range = '30d') {
  const now = Date.now()
  const day = 24 * 60 * 60 * 1000
  switch (range) {
    case '7d':
      return new Date(now - 7 * day)
    case '3m':
    case '90d':
      return new Date(now - 90 * day)
    case '6m':
      return new Date(now - 180 * day)
    case '1y':
      return new Date(now - 365 * day)
    case '30d':
    default:
      return new Date(now - 30 * day)
  }
}

function slugifyText(value, fallback = 'item') {
  const base = String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return base || `${fallback}-${Date.now()}`
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

router.get('/dashboard', requireAuth, requireAdmin, async (req, res) => {
  try {
    const range = req.query.range || '30d'
    const fromDate = rangeToStartDate(range).toISOString()

    const [
      { data: orderStats },
      { data: recentOrders },
      { count: pendingVendors },
      { count: activeVendors },
      { count: totalCustomers },
      { count: pendingProducts },
      { count: totalProducts },
      { data: commissions },
      { data: pendingPayouts },
      { data: rangeOrders },
    ] = await Promise.all([
      supabase.from('orders').select('total, status'),
      supabase
        .from('orders')
        .select('id, order_number, total, status, payment_status, created_at')
        .order('created_at', { ascending: false })
        .limit(5),
      supabase.from('vendors').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
      supabase.from('vendors').select('id', { count: 'exact', head: true }).eq('status', 'APPROVED'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'customer'),
      supabase.from('products').select('id', { count: 'exact', head: true }).eq('status', 'PENDING_REVIEW'),
      supabase.from('products').select('id', { count: 'exact', head: true }),
      supabase.from('commissions').select('commission_amount'),
      supabase.from('payouts').select('amount').eq('status', 'REQUESTED'),
      supabase
        .from('orders')
        .select('total, created_at, status')
        .gte('created_at', fromDate)
        .order('created_at', { ascending: true }),
    ])

    const nonCancelled = (orderStats || []).filter((o) => o.status !== 'CANCELLED')
    const totalSales = nonCancelled.reduce((s, o) => s + parseFloat(o.total || 0), 0)
    const totalOrders = (orderStats || []).length
    const totalCommission = (commissions || []).reduce((s, c) => s + parseFloat(c.commission_amount || 0), 0)
    const totalPendingPayouts = (pendingPayouts || []).reduce((s, p) => s + parseFloat(p.amount || 0), 0)

    const byDate = {}
    for (const o of rangeOrders || []) {
      if (o.status === 'CANCELLED') continue
      const day = String(o.created_at || '').slice(0, 10)
      if (!day) continue
      if (!byDate[day]) byDate[day] = { gross: 0, orders: 0 }
      byDate[day].gross += parseFloat(o.total || 0)
      byDate[day].orders += 1
    }

    const salesSeries = Object.entries(byDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, v]) => ({
        label,
        gross: Math.round(v.gross * 100) / 100,
        orders: v.orders,
      }))

    return res.json({
      success: true,
      data: {
        totalSales: Math.round(totalSales * 100) / 100,
        totalCommission: Math.round(totalCommission * 100) / 100,
        totalOrders,
        totalProducts: totalProducts || 0,
        activeVendors: activeVendors || 0,
        totalCustomers: totalCustomers || 0,
        pendingVendors: pendingVendors || 0,
        pendingProducts: pendingProducts || 0,
        totalPendingPayouts: Math.round(totalPendingPayouts * 100) / 100,
        salesSeries,
        recentOrders: recentOrders || [],
      },
    })
  } catch (err) {
    console.error('[admin/dashboard]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Vendors ──────────────────────────────────────────────────────────────────

router.get('/vendors', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status } = req.query
    const safeSearch = sanitizeSearch(req.query.search)
    const { page, limit, from, to } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 })

    let query = supabase.from('vendors').select('*', { count: 'exact' })

    if (safeSearch) {
      query = query.or(`store_name.ilike.%${safeSearch}%,store_slug.ilike.%${safeSearch}%`)
    }
    if (status) {
      query = query.eq('status', status)
    }

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) throw error
    return res.json({ success: true, data: data || [], total: count || 0, page, limit })
  } catch (err) {
    console.error('[admin/vendors]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.get('/vendors/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Vendor not found' })
    }

    const { data: vendor } = await supabase
      .from('vendors')
      .select('*, profiles(id, full_name, phone, email)')
      .eq('id', id)
      .single()

    if (!vendor) return res.status(404).json({ success: false, message: 'Vendor not found' })

    const [{ data: products }, { data: orders }, { data: earnings }] = await Promise.all([
      supabase.from('products').select('*').eq('vendor_id', id).order('created_at', { ascending: false }),
      supabase.from('order_items').select('*, orders!inner(*)').eq('vendor_id', id),
      supabase.from('commissions').select('*').eq('vendor_id', id),
    ])

    const grossSales = (orders || []).reduce((s, o) => s + parseFloat(o.subtotal || 0), 0)
    const totalEarnings = (earnings || []).reduce((s, e) => s + parseFloat(e.vendor_amount || 0), 0)

    return res.json({
      success: true,
      data: {
        ...vendor,
        owner_name: vendor.profiles?.full_name || null,
        phone: vendor.profiles?.phone || null,
        email: vendor.profiles?.email || null,
        products: products || [],
        orders: orders || [],
        earnings: earnings || [],
        grossSales: Math.round(grossSales * 100) / 100,
        totalEarnings: Math.round(totalEarnings * 100) / 100,
      },
    })
  } catch (err) {
    console.error('[admin/vendors/:id]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/vendors/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Vendor not found' })
    }

    const { status, rejection_reason } = req.body || {}

    if (!['APPROVED', 'REJECTED', 'SUSPENDED', 'BLOCKED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' })
    }

    const updates = { status, updated_at: new Date().toISOString() }
    if (status === 'REJECTED' && rejection_reason) updates.rejection_reason = rejection_reason
    if (status === 'APPROVED') updates.rejection_reason = null

    const { data, error } = await supabase
      .from('vendors')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) return res.status(404).json({ success: false, message: 'Vendor not found' })

    if (data.profile_id) {
      await notifyUser({
        userId: data.profile_id,
        title: `Vendor ${status.toLowerCase()}`,
        message:
          status === 'APPROVED'
            ? 'Your vendor application has been approved. You can now start selling.'
            : `Your vendor application was ${status.toLowerCase()}.${rejection_reason ? ' Reason: ' + rejection_reason : ''}`,
        type: 'info',
        data: { vendor_id: id, status },
      })
    }

    return res.json({ success: true, data, message: `Vendor ${status.toLowerCase()} successfully` })
  } catch (err) {
    console.error('[admin/vendors/:id/status]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Products ─────────────────────────────────────────────────────────────────

router.get('/products', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status, vendor_id } = req.query
    const safeSearch = sanitizeSearch(req.query.search)
    const { from, to } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 })

    if (vendor_id && !isValidUuid(vendor_id)) {
      return res.json({ success: true, data: [], total: 0 })
    }

    let query = supabase
      .from('products')
      .select('*, vendors(store_name), categories(id, name)', { count: 'exact' })

    if (safeSearch) query = query.or(`name.ilike.%${safeSearch}%,sku.ilike.%${safeSearch}%`)
    if (status) query = query.eq('status', status)
    if (vendor_id) query = query.eq('vendor_id', vendor_id)

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) throw error

    const products = data || []
    const ids = products.map((p) => p.id)
    if (ids.length) {
      const { data: imgs } = await supabase
        .from('product_images')
        .select('product_id, image_url, is_primary, sort_order')
        .in('product_id', ids)
        .order('sort_order', { ascending: true })

      const byProduct = {}
      for (const img of imgs || []) {
        if (!byProduct[img.product_id]) byProduct[img.product_id] = []
        byProduct[img.product_id].push(img)
      }
      for (const p of products) {
        const list = byProduct[p.id] || []
        const primary = list.find((i) => i.is_primary) || list[0]
        p.image_url = primary?.image_url || null
        p.images = list.map((i) => i.image_url)
      }
    }

    return res.json({ success: true, data: products, total: count || 0 })
  } catch (err) {
    console.error('[admin/products]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * POST /api/admin/products
 * Create platform-owned product as Super Admin (defaults to VAAHAY Official & APPROVED).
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
    } = req.body || {}

    if (!name || !String(name).trim() || price === undefined || price === null || price === '') {
      return res.status(400).json({ success: false, message: 'Name and price are required' })
    }
    if (!category_id || !isValidUuid(category_id)) {
      return res.status(400).json({ success: false, message: 'A valid category_id is required' })
    }

    const parsedPrice = parseFiniteNumber(price)
    if (parsedPrice === null || Number.isNaN(parsedPrice) || parsedPrice < 0) {
      return res.status(400).json({ success: false, message: 'Price must be a non-negative number' })
    }

    const parsedCompare = parseFiniteNumber(compare_price)
    if (parsedCompare !== null && (Number.isNaN(parsedCompare) || parsedCompare < 0)) {
      return res.status(400).json({ success: false, message: 'Compare price must be a non-negative number' })
    }

    const parsedWeight = parseFiniteNumber(weight)
    if (parsedWeight !== null && (Number.isNaN(parsedWeight) || parsedWeight < 0)) {
      return res.status(400).json({ success: false, message: 'Weight must be a non-negative number' })
    }

    const parsedStock = stock === undefined || stock === null || stock === '' ? 0 : parseNonNegativeInt(stock)
    if (Number.isNaN(parsedStock)) {
      return res.status(400).json({ success: false, message: 'Stock must be a non-negative integer' })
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

    const slug = `${slugifyText(name, 'product')}-${Date.now()}`
    const validStatuses = ['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'DISABLED', 'OUT_OF_STOCK']
    const resolvedStatus = validStatuses.includes(status) ? status : 'APPROVED'

    const productData = {
      name: String(name).trim(),
      slug,
      description: description?.trim() || null,
      short_description: short_description?.trim() || null,
      price: parsedPrice,
      compare_price: parsedCompare,
      category_id,
      stock: parsedStock,
      sku: sku?.trim() || null,
      weight: parsedWeight,
      is_featured: Boolean(is_featured),
      vendor_id: resolvedVendorId,
      status: resolvedStatus,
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
      const imageRows = images
        .map((url, i) => ({
          product_id: product.id,
          image_url: typeof url === 'string' ? url : url?.url || url?.image_url,
          sort_order: i,
          is_primary: i === 0,
        }))
        .filter((r) => Boolean(r.image_url))

      if (imageRows.length) {
        await supabase.from('product_images').insert(imageRows)
      }
    }

    return res.status(201).json({ success: true, data: product, message: 'Product created' })
  } catch (err) {
    console.error('[admin/products POST]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * PUT /api/admin/products/:id
 * Super Admin can toggle is_featured / status on any product,
 * and can edit full details of platform-owned (VAAHAY) products.
 */
router.put('/products/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    const { data: existing } = await supabase
      .from('products')
      .select('id, vendor_id, status')
      .eq('id', id)
      .single()

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    const body = req.body || {}
    const isPlatform = await isPlatformVendorId(existing.vendor_id)
    const detailKeys = [
      'name',
      'description',
      'short_description',
      'price',
      'compare_price',
      'category_id',
      'stock',
      'sku',
      'weight',
      'images',
    ]
    const wantsDetailEdit = detailKeys.some((k) => body[k] !== undefined)

    if (wantsDetailEdit && !isPlatform) {
      return res.status(403).json({
        success: false,
        message: 'Super Admin can only edit product details for VAAHAY-owned products',
      })
    }

    const updates = { updated_at: new Date().toISOString() }

    if (body.is_featured !== undefined) {
      updates.is_featured = Boolean(body.is_featured)
    }
    if (body.status !== undefined) {
      if (!['APPROVED', 'REJECTED', 'DISABLED', 'DRAFT', 'PENDING_REVIEW', 'OUT_OF_STOCK'].includes(body.status)) {
        return res.status(400).json({ success: false, message: 'Invalid status' })
      }
      updates.status = body.status
    }

    if (isPlatform) {
      if (body.name !== undefined) {
        const cleaned = String(body.name).trim()
        if (!cleaned) return res.status(400).json({ success: false, message: 'Name cannot be empty' })
        updates.name = cleaned
      }
      if (body.description !== undefined) updates.description = body.description ? String(body.description).trim() : null
      if (body.short_description !== undefined) {
        updates.short_description = body.short_description ? String(body.short_description).trim() : null
      }
      if (body.sku !== undefined) updates.sku = body.sku ? String(body.sku).trim() : null
      if (body.category_id !== undefined) {
        if (!isValidUuid(body.category_id)) {
          return res.status(400).json({ success: false, message: 'Invalid category_id' })
        }
        updates.category_id = body.category_id
      }
      if (body.price !== undefined) {
        const parsed = parseFiniteNumber(body.price)
        if (parsed === null || Number.isNaN(parsed) || parsed < 0) {
          return res.status(400).json({ success: false, message: 'Price must be a non-negative number' })
        }
        updates.price = parsed
      }
      if (body.compare_price !== undefined) {
        const parsed = parseFiniteNumber(body.compare_price)
        if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
          return res.status(400).json({ success: false, message: 'Compare price must be non-negative' })
        }
        updates.compare_price = parsed
      }
      if (body.weight !== undefined) {
        const parsed = parseFiniteNumber(body.weight)
        if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
          return res.status(400).json({ success: false, message: 'Weight must be non-negative' })
        }
        updates.weight = parsed
      }
      if (body.stock !== undefined) {
        const parsed = parseNonNegativeInt(body.stock)
        if (parsed === null || Number.isNaN(parsed)) {
          return res.status(400).json({ success: false, message: 'Stock must be a non-negative integer' })
        }
        updates.stock = parsed
      }
    }

    const { data, error } = await supabase
      .from('products')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) {
      return res.status(500).json({ success: false, message: 'Failed to update product' })
    }

    if (isPlatform && Array.isArray(body.images)) {
      await supabase.from('product_images').delete().eq('product_id', id)
      const imageRows = body.images
        .map((url, i) => ({
          product_id: id,
          image_url: typeof url === 'string' ? url : url?.url || url?.image_url,
          sort_order: i,
          is_primary: i === 0,
        }))
        .filter((r) => Boolean(r.image_url))
      if (imageRows.length) await supabase.from('product_images').insert(imageRows)
    }

    return res.json({ success: true, data })
  } catch (err) {
    console.error('[admin/products PUT]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.get('/products/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    const { data: product, error } = await supabase
      .from('products')
      .select('*, vendors(id, store_name, store_slug), categories(id, name), product_images(image_url, is_primary, sort_order)')
      .eq('id', req.params.id)
      .single()

    if (error || !product) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    return res.json({ success: true, data: product })
  } catch (err) {
    console.error('[admin/products/:id]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/products/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    const { status, rejection_reason } = req.body || {}

    if (!['APPROVED', 'REJECTED', 'DISABLED', 'DRAFT', 'PENDING_REVIEW'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' })
    }

    const updates = { status, updated_at: new Date().toISOString() }
    if (status === 'REJECTED' && rejection_reason) updates.rejection_reason = rejection_reason
    if (status === 'APPROVED') updates.rejection_reason = null

    const { data: product } = await supabase
      .from('products')
      .select('vendor_id')
      .eq('id', id)
      .single()

    const { data, error } = await supabase
      .from('products')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) return res.status(404).json({ success: false, message: 'Product not found' })

    if (product) {
      const { data: vendor } = await supabase
        .from('vendors')
        .select('profile_id')
        .eq('id', product.vendor_id)
        .maybeSingle()

      if (vendor?.profile_id) {
        await notifyUser({
          userId: vendor.profile_id,
          title: `Product ${status.toLowerCase()}`,
          message: `Your product "${data.name}" has been ${status.toLowerCase()}.`,
          type: 'info',
          data: { product_id: id, status },
        })
      }
    }

    return res.json({ success: true, data, message: `Product ${status.toLowerCase()} successfully` })
  } catch (err) {
    console.error('[admin/products/:id/status]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Orders ───────────────────────────────────────────────────────────────────

router.get('/orders', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status } = req.query
    const safeSearch = sanitizeSearch(req.query.search)
    const { from, to } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 })

    let query = supabase
      .from('orders')
      .select(
        `
        *,
        order_items (
          id, product_id, vendor_id, product_name, product_image, quantity, unit_price, subtotal, status,
          vendors ( id, store_name )
        )
        `,
        { count: 'exact' },
      )

    if (status) query = query.eq('status', status)
    if (safeSearch) query = query.or(`order_number.ilike.%${safeSearch}%`)

    let { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error?.message?.includes('status')) {
      let retryQuery = supabase
        .from('orders')
        .select(
          `
          *,
          order_items (
            id, product_id, vendor_id, product_name, product_image, quantity, unit_price, subtotal,
            vendors ( id, store_name )
          )
          `,
          { count: 'exact' },
        )
      if (status) retryQuery = retryQuery.eq('status', status)
      if (safeSearch) retryQuery = retryQuery.or(`order_number.ilike.%${safeSearch}%`)
      const retry = await retryQuery.order('created_at', { ascending: false }).range(from, to)
      data = retry.data
      error = retry.error
      count = retry.count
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
        vendor: vendorNames.length ? { store_name: vendorNames.join(', ') } : null,
        vendors: vendorNames,
        order_items: items,
      }
    })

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

    return res.json({ success: true, data: withFlags, total: count || 0 })
  } catch (err) {
    console.error('[admin/orders]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/orders/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    const { status, item_id: itemId } = req.body || {}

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

    const result = await updateOwnedItemsStatus({
      user: req.user,
      orderId: id,
      status,
    })
    if (!result.ok) {
      return res.status(result.status).json({ success: false, message: result.message })
    }
    return res.json({
      success: true,
      data: result.data,
      updated_items: result.updated_items || [],
      message: 'Updated only VAAHAY-owned items on this order',
    })
  } catch (err) {
    console.error('[admin/orders/:id/status]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/orders/:id/items/:itemId/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const result = await updateOrderItemStatus({
      user: req.user,
      orderId: req.params.id,
      itemId: req.params.itemId,
      status: req.body?.status,
    })
    if (!result.ok) {
      return res.status(result.status).json({ success: false, message: result.message })
    }
    return res.json({ success: true, data: result.data.item, order: result.data.order })
  } catch (err) {
    console.error('[admin/orders/item-status]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.get('/orders/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Order not found' })
    }

    const { data: order } = await supabase
      .from('orders')
      .select('*, order_items(*, vendors(id, store_name)), payments(*)')
      .eq('id', id)
      .single()

    if (!order) return res.status(404).json({ success: false, message: 'Order not found' })

    const [{ data: customer }, flaggedItems] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name, phone, email')
        .eq('id', order.customer_id)
        .maybeSingle(),
      enrichOrderItemsForUser(req.user, order.order_items || []),
    ])

    const email = customer ? await emailForProfile(customer) : null

    return res.json({
      success: true,
      data: {
        ...order,
        customer: customer
          ? {
              id: customer.id,
              full_name: customer.full_name,
              phone: customer.phone,
              email,
            }
          : null,
        order_items: flaggedItems.map((item) => ({
          ...item,
          vendor: item.vendors || null,
        })),
      },
    })
  } catch (err) {
    console.error('[admin/orders/:id]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Customers ───────────────────────────────────────────────────────────────

router.get('/customers', requireAuth, requireAdmin, async (req, res) => {
  try {
    const safeSearch = sanitizeSearch(req.query.search)
    const { from, to } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 })

    let query = supabase
      .from('profiles')
      .select('id, full_name, phone, avatar_url, role, email, firebase_uid, auth_user_id, created_at', {
        count: 'exact',
      })
      .eq('role', 'customer')

    if (safeSearch) {
      query = query.or(
        `full_name.ilike.%${safeSearch}%,phone.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%`,
      )
    }

    let { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to)

    // Fallback if migration 006 (email column) is not yet applied
    if (error && /email/i.test(error.message || '')) {
      let fallback = supabase
        .from('profiles')
        .select('id, full_name, phone, avatar_url, role, auth_user_id, created_at', { count: 'exact' })
        .eq('role', 'customer')
      if (safeSearch) {
        fallback = fallback.or(`full_name.ilike.%${safeSearch}%,phone.ilike.%${safeSearch}%`)
      }
      const retry = await fallback.order('created_at', { ascending: false }).range(from, to)
      data = retry.data
      error = retry.error
      count = retry.count
    }

    if (error) throw error

    const enriched = await Promise.all(
      (data || []).map(async (profile) => {
        const email = await emailForProfile(profile)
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
      }),
    )

    return res.json({ success: true, data: enriched, total: count || 0 })
  } catch (err) {
    console.error('[admin/customers]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.get('/customers/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Customer not found' })
    }

    const { data: customer } = await supabase
      .from('profiles')
      .select('id, full_name, phone, avatar_url, role, email, firebase_uid, auth_user_id, created_at')
      .eq('id', id)
      .eq('role', 'customer')
      .single()

    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' })

    const [email, { data: orders }, { data: addresses }] = await Promise.all([
      emailForProfile(customer),
      supabase.from('orders').select('*').eq('customer_id', id).order('created_at', { ascending: false }),
      supabase.from('addresses').select('*').eq('user_id', id),
    ])

    const totalSpend = (orders || []).reduce((s, o) => s + parseFloat(o.total || 0), 0)

    return res.json({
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
        total_spend: Math.round(totalSpend * 100) / 100,
      },
    })
  } catch (err) {
    console.error('[admin/customers/:id]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Inventory ────────────────────────────────────────────────────────────────

router.get('/inventory', requireAuth, requireAdmin, async (req, res) => {
  try {
    const safeSearch = sanitizeSearch(req.query.search)
    const { from, to } = parsePagination(req.query, { defaultLimit: 50, maxLimit: 100 })
    const platformIds = await getPlatformVendorIds()

    let query = supabase
      .from('products')
      .select('id, name, sku, stock, status, vendor_id, low_stock_threshold, vendors(id, store_name, store_slug)', {
        count: 'exact',
      })

    if (safeSearch) {
      query = query.or(`name.ilike.%${safeSearch}%,sku.ilike.%${safeSearch}%`)
    }

    const { data, error, count } = await query
      .order('updated_at', { ascending: false })
      .range(from, to)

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

    return res.json({ success: true, data: items, total: count || 0 })
  } catch (err) {
    console.error('[admin/inventory]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/inventory/:productId', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { productId } = req.params
    if (!isValidUuid(productId)) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    const stock = parseNonNegativeInt(req.body?.stock)
    if (stock === null || Number.isNaN(stock)) {
      return res.status(400).json({ success: false, message: 'stock must be a non-negative integer' })
    }

    const { data: product } = await supabase
      .from('products')
      .select('id, vendor_id, name, stock, status')
      .eq('id', productId)
      .single()

    if (!product) return res.status(404).json({ success: false, message: 'Product not found' })

    if (!(await isPlatformVendorId(product.vendor_id))) {
      return res.status(403).json({
        success: false,
        message: 'Super Admin can only update inventory for VAAHAY-owned products',
      })
    }

    const updates = { stock, updated_at: new Date().toISOString() }
    if (stock === 0 && product.status === 'APPROVED') updates.status = 'OUT_OF_STOCK'
    else if (stock > 0 && product.status === 'OUT_OF_STOCK') updates.status = 'APPROVED'

    const { data: updated, error } = await supabase
      .from('products')
      .update(updates)
      .eq('id', productId)
      .select('id, name, sku, stock, status, vendor_id')
      .single()

    if (error || !updated) {
      return res.status(500).json({ success: false, message: 'Failed to update stock' })
    }

    return res.json({ success: true, data: { ...updated, can_edit: true, owner_type: 'vaahay' } })
  } catch (err) {
    console.error('[admin/inventory/:id]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Commissions ──────────────────────────────────────────────────────────────

router.get('/commissions', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { vendor_id } = req.query
    const { from, to } = parsePagination(req.query, { defaultLimit: 50, maxLimit: 100 })

    if (vendor_id && !isValidUuid(vendor_id)) {
      return res.json({ success: true, data: [], total: 0, totalCommission: 0 })
    }

    let query = supabase.from('commissions').select('*, vendors(store_name)', { count: 'exact' })
    if (vendor_id) query = query.eq('vendor_id', vendor_id)

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) throw error

    const totalCommission = Math.round(
      (data || []).reduce((s, c) => s + parseFloat(c.commission_amount || 0), 0) * 100,
    ) / 100

    return res.json({ success: true, data: data || [], total: count || 0, totalCommission })
  } catch (err) {
    console.error('[admin/commissions]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Payouts ──────────────────────────────────────────────────────────────────

router.get('/payouts', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status } = req.query
    const { from, to } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 })

    let query = supabase.from('payouts').select('*, vendors(store_name)', { count: 'exact' })
    if (status) query = query.eq('status', status)

    const { data, error, count } = await query
      .order('requested_at', { ascending: false })
      .range(from, to)

    if (error) throw error
    return res.json({ success: true, data: data || [], total: count || 0 })
  } catch (err) {
    console.error('[admin/payouts]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/payouts/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Payout not found' })
    }

    const { status, notes, rejection_reason } = req.body || {}

    if (!['APPROVED', 'PROCESSING', 'PAID', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' })
    }

    const { data: payout } = await supabase
      .from('payouts')
      .select('id, vendor_id, amount, status')
      .eq('id', id)
      .single()

    if (!payout) return res.status(404).json({ success: false, message: 'Payout not found' })

    if (payout.status === 'PAID' && status === 'PAID') {
      return res.json({ success: true, data: payout, message: 'Payout already marked as paid' })
    }
    if (payout.status === 'PAID' && status !== 'PAID') {
      return res.status(422).json({ success: false, message: 'Cannot change status of an already paid payout' })
    }

    const updates = { status }
    if (status === 'PAID') updates.paid_at = new Date().toISOString()
    if (status === 'APPROVED') updates.approved_at = new Date().toISOString()
    if (notes !== undefined) updates.notes = notes
    if (status === 'REJECTED' && rejection_reason) updates.rejection_reason = rejection_reason

    const { data, error } = await supabase
      .from('payouts')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) return res.status(404).json({ success: false, message: 'Payout not found' })

    // Record ledger entry once when transitioning to PAID
    if (status === 'PAID') {
      await supabase.from('vendor_ledger').insert({
        vendor_id: payout.vendor_id,
        type: 'PAYOUT',
        amount: parseFloat(payout.amount),
        reference_type: 'payout',
        reference_id: id,
        description: `Payout of ${payout.amount} processed`,
      })
    }

    // Notify vendor's profile (notifications.user_id references profiles.id, NOT vendors.id)
    const { data: vendor } = await supabase
      .from('vendors')
      .select('profile_id')
      .eq('id', payout.vendor_id)
      .maybeSingle()

    if (vendor?.profile_id) {
      await notifyUser({
        userId: vendor.profile_id,
        title: `Payout ${status.toLowerCase()}`,
        message: `Your payout request of ₹${Number(payout.amount).toLocaleString('en-IN')} has been ${status.toLowerCase()}.`,
        type: 'payment',
        data: { payout_id: id, status },
      })
    }

    return res.json({ success: true, data, message: `Payout ${status.toLowerCase()}` })
  } catch (err) {
    console.error('[admin/payouts/:id/status]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Analytics ────────────────────────────────────────────────────────────────

router.get('/analytics/sales', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { range = '30d' } = req.query
    const fromDate = rangeToStartDate(range)

    const { data: orders } = await supabase
      .from('orders')
      .select('total, created_at, status')
      .gte('created_at', fromDate.toISOString())

    const nonCancelled = (orders || []).filter((o) => o.status !== 'CANCELLED')

    const byDate = {}
    for (const o of nonCancelled) {
      const day = String(o.created_at || '').slice(0, 10)
      if (!day) continue
      if (!byDate[day]) byDate[day] = { gross: 0, orders: 0 }
      byDate[day].gross += parseFloat(o.total || 0)
      byDate[day].orders += 1
    }

    const series = Object.entries(byDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, v]) => ({
        label,
        gross: Math.round(v.gross * 100) / 100,
        orders: v.orders,
      }))

    const totalSales = Math.round(
      nonCancelled.reduce((s, o) => s + parseFloat(o.total || 0), 0) * 100,
    ) / 100

    return res.json({
      success: true,
      data: {
        series,
        totalSales,
        totalOrders: nonCancelled.length,
      },
    })
  } catch (err) {
    console.error('[admin/analytics/sales]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.get('/analytics/categories', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const { data: products } = await supabase
      .from('products')
      .select('category_id, categories(name)')

    const byCat = {}
    for (const p of products || []) {
      const cat = p.categories?.name || p.category_id || 'Uncategorized'
      byCat[cat] = (byCat[cat] || 0) + 1
    }

    return res.json({ success: true, data: Object.entries(byCat).map(([name, count]) => ({ name, count })) })
  } catch (err) {
    console.error('[admin/analytics/categories]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.get('/analytics/vendors', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [{ data: vendors }, { data: orderItems }] = await Promise.all([
      supabase.from('vendors').select('id, store_name, status'),
      supabase.from('order_items').select('vendor_id, subtotal'),
    ])

    const statsByVendor = {}
    for (const item of orderItems || []) {
      if (!item.vendor_id) continue
      if (!statsByVendor[item.vendor_id]) {
        statsByVendor[item.vendor_id] = { totalSales: 0, orderCount: 0 }
      }
      statsByVendor[item.vendor_id].totalSales += parseFloat(item.subtotal || 0)
      statsByVendor[item.vendor_id].orderCount += 1
    }

    const result = (vendors || []).map((v) => {
      const s = statsByVendor[v.id] || { totalSales: 0, orderCount: 0 }
      return {
        ...v,
        totalSales: Math.round(s.totalSales * 100) / 100,
        orderCount: s.orderCount,
      }
    })

    return res.json({ success: true, data: result })
  } catch (err) {
    console.error('[admin/analytics/vendors]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Reports (Real DB-backed marketplace reports) ─────────────────────────────

router.get('/reports/:type', requireAuth, requireAdmin, async (req, res) => {
  try {
    const type = String(req.params.type || 'sales').toLowerCase()
    const { from: fromQuery, vendor_id, country } = req.query
    const fromIso = fromQuery ? new Date(`${fromQuery}T00:00:00.000Z`).toISOString() : null

    if (vendor_id && !isValidUuid(vendor_id)) {
      return res.status(400).json({ success: false, message: 'Invalid vendor_id' })
    }

    const [{ data: vendors }, { data: orders }, { data: orderItems }, { data: commissions }, { data: payouts }, { data: products }, { data: customers }] =
      await Promise.all([
        supabase.from('vendors').select('id, store_name, country, status, created_at'),
        (() => {
          let q = supabase.from('orders').select('id, order_number, total, status, payment_status, created_at, shipping_address')
          if (fromIso) q = q.gte('created_at', fromIso)
          return q
        })(),
        (() => {
          let q = supabase.from('order_items').select('id, order_id, vendor_id, product_id, quantity, subtotal, commission_amount, vendor_earning, created_at')
          if (fromIso) q = q.gte('created_at', fromIso)
          if (vendor_id) q = q.eq('vendor_id', vendor_id)
          return q
        })(),
        (() => {
          let q = supabase.from('commissions').select('id, vendor_id, gross_amount, commission_amount, vendor_amount, created_at')
          if (fromIso) q = q.gte('created_at', fromIso)
          if (vendor_id) q = q.eq('vendor_id', vendor_id)
          return q
        })(),
        (() => {
          let q = supabase.from('payouts').select('id, vendor_id, amount, status, requested_at')
          if (fromIso) q = q.gte('requested_at', fromIso)
          if (vendor_id) q = q.eq('vendor_id', vendor_id)
          return q
        })(),
        (() => {
          let q = supabase.from('products').select('id, vendor_id, status, stock, price, created_at')
          if (vendor_id) q = q.eq('vendor_id', vendor_id)
          return q
        })(),
        (() => {
          let q = supabase.from('profiles').select('id, created_at').eq('role', 'customer')
          if (fromIso) q = q.gte('created_at', fromIso)
          return q
        })(),
      ])

    const vendorById = Object.fromEntries((vendors || []).map((v) => [v.id, v]))
    const countryFilter = country && country !== 'ALL' ? String(country).toLowerCase() : null

    const filteredVendors = (vendors || []).filter((v) => {
      if (vendor_id && v.id !== vendor_id) return false
      if (countryFilter && String(v.country || '').toLowerCase() !== countryFilter) return false
      return true
    })
    const allowedVendorIds = new Set(filteredVendors.map((v) => v.id))

    const filteredItems = (orderItems || []).filter((i) =>
      countryFilter ? allowedVendorIds.has(i.vendor_id) : true,
    )
    const filteredOrders = (orders || []).filter((o) => {
      if (countryFilter) {
        const orderCountry = String(o.shipping_address?.country || '').toLowerCase()
        if (orderCountry && orderCountry !== countryFilter) return false
      }
      if (vendor_id) {
        return filteredItems.some((i) => i.order_id === o.id)
      }
      return true
    })
    const filteredCommissions = (commissions || []).filter((c) =>
      countryFilter ? allowedVendorIds.has(c.vendor_id) : true,
    )
    const filteredPayouts = (payouts || []).filter((p) =>
      countryFilter ? allowedVendorIds.has(p.vendor_id) : true,
    )
    const filteredProducts = (products || []).filter((p) =>
      countryFilter ? allowedVendorIds.has(p.vendor_id) : true,
    )

    const r2 = (n) => Math.round(n * 100) / 100
    const periodLabel = fromQuery ? `Since ${fromQuery}` : 'All time'
    const nonCancelledOrders = filteredOrders.filter(
      (o) => o.status !== 'CANCELLED' && o.payment_status !== 'FAILED',
    )

    const grossSales = r2(
      vendor_id || countryFilter
        ? filteredItems.reduce((s, i) => s + parseFloat(i.subtotal || 0), 0)
        : nonCancelledOrders.reduce((s, o) => s + parseFloat(o.total || 0), 0),
    )
    const totalCommission = r2(filteredCommissions.reduce((s, c) => s + parseFloat(c.commission_amount || 0), 0))
    const totalVendorEarnings = r2(filteredCommissions.reduce((s, c) => s + parseFloat(c.vendor_amount || 0), 0))
    const paidPayouts = r2(
      filteredPayouts.filter((p) => p.status === 'PAID').reduce((s, p) => s + parseFloat(p.amount || 0), 0),
    )
    const pendingPayouts = r2(
      filteredPayouts
        .filter((p) => ['REQUESTED', 'APPROVED', 'PROCESSING'].includes(p.status))
        .reduce((s, p) => s + parseFloat(p.amount || 0), 0),
    )

    let metrics = []
    if (type.includes('vendor')) {
      metrics = [
        { metric: 'Total vendors', value: filteredVendors.length, detail: `${filteredVendors.filter((v) => v.status === 'APPROVED').length} approved`, period: periodLabel },
        { metric: 'Pending vendors', value: filteredVendors.filter((v) => v.status === 'PENDING').length, detail: 'Awaiting review', period: periodLabel },
        { metric: 'Vendor gross sales', value: grossSales, format: 'currency', detail: `${filteredItems.length} line items`, period: periodLabel },
        { metric: 'Vendor net earnings', value: totalVendorEarnings, format: 'currency', detail: 'After platform commission', period: periodLabel },
      ]
    } else if (type.includes('customer')) {
      metrics = [
        { metric: 'Customers registered', value: (customers || []).length, detail: 'Active customer profiles', period: periodLabel },
        { metric: 'Orders placed', value: filteredOrders.length, detail: `${nonCancelledOrders.length} active`, period: periodLabel },
        { metric: 'Gross order value', value: grossSales, format: 'currency', detail: 'Non-cancelled orders', period: periodLabel },
      ]
    } else if (type.includes('commission')) {
      metrics = [
        { metric: 'Total commission', value: totalCommission, format: 'currency', detail: `${filteredCommissions.length} ledger rows`, period: periodLabel },
        { metric: 'Gross item volume', value: r2(filteredCommissions.reduce((s, c) => s + parseFloat(c.gross_amount || 0), 0)), format: 'currency', detail: 'Commissioned sales', period: periodLabel },
        { metric: 'Vendor earnings', value: totalVendorEarnings, format: 'currency', detail: 'Payable to vendors', period: periodLabel },
      ]
    } else if (type.includes('payout')) {
      metrics = [
        { metric: 'Total payout requests', value: filteredPayouts.length, detail: 'All statuses', period: periodLabel },
        { metric: 'Pending payouts', value: pendingPayouts, format: 'currency', detail: 'Requested / Processing', period: periodLabel },
        { metric: 'Paid payouts', value: paidPayouts, format: 'currency', detail: 'Disbursed', period: periodLabel },
      ]
    } else if (type.includes('product')) {
      metrics = [
        { metric: 'Total products', value: filteredProducts.length, detail: `${filteredProducts.filter((p) => p.status === 'APPROVED').length} approved`, period: periodLabel },
        { metric: 'Pending review', value: filteredProducts.filter((p) => p.status === 'PENDING_REVIEW').length, detail: 'Awaiting approval', period: periodLabel },
        { metric: 'Out of stock', value: filteredProducts.filter((p) => (p.stock || 0) <= 0).length, detail: 'Zero inventory', period: periodLabel },
      ]
    } else if (type.includes('order')) {
      metrics = [
        { metric: 'Total orders', value: filteredOrders.length, detail: `${nonCancelledOrders.length} non-cancelled`, period: periodLabel },
        { metric: 'Delivered orders', value: filteredOrders.filter((o) => o.status === 'DELIVERED').length, detail: 'Fulfilled', period: periodLabel },
        { metric: 'Cancelled orders', value: filteredOrders.filter((o) => o.status === 'CANCELLED').length, detail: 'Cancelled', period: periodLabel },
        { metric: 'Gross order value', value: grossSales, format: 'currency', detail: 'Non-cancelled total', period: periodLabel },
      ]
    } else {
      // Sales report (default)
      metrics = [
        { metric: 'Gross sales', value: grossSales, format: 'currency', detail: `${nonCancelledOrders.length} active orders`, period: periodLabel },
        { metric: 'Platform commission', value: totalCommission, format: 'currency', detail: `${filteredCommissions.length} items`, period: periodLabel },
        { metric: 'Orders', value: filteredOrders.length, detail: `${filteredOrders.filter((o) => o.payment_status === 'PAID').length} paid`, period: periodLabel },
        { metric: 'Vendor net earnings', value: totalVendorEarnings, format: 'currency', detail: vendor_id ? vendorById[vendor_id]?.store_name || 'Vendor' : 'All vendors', period: periodLabel },
      ]
    }

    return res.json({
      success: true,
      data: {
        type,
        period: periodLabel,
        generatedAt: new Date().toISOString(),
        metrics,
      },
    })
  } catch (err) {
    console.error('[admin/reports]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Categories ───────────────────────────────────────────────────────────────

router.get('/categories', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('categories').select('*').order('sort_order')
    if (error) throw error
    return res.json({ success: true, data: data || [] })
  } catch (err) {
    console.error('[admin/categories]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.post('/categories', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { name, slug, description, image_url, parent_id, sort_order, is_active } = req.body || {}
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Category name is required' })
    }

    const resolvedSlug = slug && String(slug).trim() ? slugifyText(slug, 'category') : slugifyText(name, 'category')
    const { data, error } = await supabase
      .from('categories')
      .insert({
        name: String(name).trim(),
        slug: resolvedSlug,
        description: description ? String(description).trim() : null,
        image_url: image_url || null,
        parent_id: parent_id || null,
        sort_order: Number.isFinite(Number(sort_order)) ? parseInt(sort_order, 10) : 0,
        is_active: is_active !== undefined ? Boolean(is_active) : true,
      })
      .select()
      .single()

    if (error) return res.status(400).json({ success: false, message: error.message })
    return res.status(201).json({ success: true, data, message: 'Category created' })
  } catch (err) {
    console.error('[admin/categories POST]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/categories/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Category not found' })
    }

    const { name, slug, description, image_url, parent_id, sort_order, is_active } = req.body || {}
    const updates = {}
    if (name !== undefined) {
      const cleaned = String(name).trim()
      if (!cleaned) return res.status(400).json({ success: false, message: 'Category name cannot be empty' })
      updates.name = cleaned
    }
    if (slug !== undefined && String(slug).trim()) updates.slug = slugifyText(slug, 'category')
    if (description !== undefined) updates.description = description ? String(description).trim() : null
    if (image_url !== undefined) updates.image_url = image_url || null
    if (parent_id !== undefined) updates.parent_id = parent_id || null
    if (sort_order !== undefined) updates.sort_order = Number.isFinite(Number(sort_order)) ? parseInt(sort_order, 10) : 0
    if (is_active !== undefined) updates.is_active = Boolean(is_active)

    const { data, error } = await supabase
      .from('categories')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) return res.status(404).json({ success: false, message: error?.message || 'Category not found' })
    return res.json({ success: true, data, message: 'Category updated' })
  } catch (err) {
    console.error('[admin/categories PUT]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.delete('/categories/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Category not found' })
    }
    const { error } = await supabase.from('categories').delete().eq('id', req.params.id)
    if (error) return res.status(400).json({ success: false, message: error.message })
    return res.json({ success: true, message: 'Category deleted' })
  } catch (err) {
    console.error('[admin/categories DELETE]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Banners ──────────────────────────────────────────────────────────────────

router.get('/banners', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('banners').select('*').order('sort_order')
    if (error) throw error
    return res.json({ success: true, data: data || [] })
  } catch (err) {
    console.error('[admin/banners]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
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
    } = req.body || {}

    if (!title || !String(title).trim() || !image_url || !String(image_url).trim()) {
      return res.status(400).json({ success: false, message: 'title and image_url are required' })
    }

    const startVal = start_date ? String(start_date).trim() : null
    const endVal = end_date ? String(end_date).trim() : null
    if (startVal && endVal && new Date(endVal) <= new Date(startVal)) {
      return res.status(400).json({ success: false, message: 'end_date must be after start_date' })
    }

    const desc = description ?? subtitle ?? null
    const { data, error } = await supabase
      .from('banners')
      .insert({
        title: String(title).trim(),
        description: desc,
        image_url: String(image_url).trim(),
        cta_text: cta_text || null,
        cta_link: cta_link || null,
        sort_order: Number.isFinite(Number(sort_order)) ? parseInt(sort_order, 10) : 0,
        start_date: startVal,
        end_date: endVal,
        is_active: is_active !== undefined ? Boolean(is_active) : true,
      })
      .select()
      .single()

    if (error) return res.status(400).json({ success: false, message: error.message })
    return res.status(201).json({ success: true, data, message: 'Banner created' })
  } catch (err) {
    console.error('[admin/banners POST]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/banners/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Banner not found' })
    }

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
    } = req.body || {}

    const updates = { updated_at: new Date().toISOString() }
    if (title !== undefined) updates.title = String(title).trim()
    if (image_url !== undefined) updates.image_url = String(image_url).trim()
    if (cta_text !== undefined) updates.cta_text = cta_text || null
    if (cta_link !== undefined) updates.cta_link = cta_link || null
    if (sort_order !== undefined) updates.sort_order = Number.isFinite(Number(sort_order)) ? parseInt(sort_order, 10) : 0
    if (is_active !== undefined) updates.is_active = Boolean(is_active)
    if (start_date !== undefined) updates.start_date = start_date || null
    if (end_date !== undefined) updates.end_date = end_date || null
    if (description !== undefined || subtitle !== undefined) {
      updates.description = description ?? subtitle
    }

    const { data, error } = await supabase
      .from('banners')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) return res.status(404).json({ success: false, message: 'Banner not found' })
    return res.json({ success: true, data, message: 'Banner updated' })
  } catch (err) {
    console.error('[admin/banners PUT]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.delete('/banners/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Banner not found' })
    }
    const { error } = await supabase.from('banners').delete().eq('id', req.params.id)
    if (error) return res.status(400).json({ success: false, message: error.message })
    return res.json({ success: true, message: 'Banner deleted' })
  } catch (err) {
    console.error('[admin/banners DELETE]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Reviews ──────────────────────────────────────────────────────────────────

router.get('/reviews', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status } = req.query
    const { from, to } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 100 })

    let query = supabase
      .from('reviews')
      .select('*, products(name), profiles(full_name)', { count: 'exact' })

    if (status) query = query.eq('status', status)

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) throw error
    return res.json({ success: true, data: data || [], total: count || 0 })
  } catch (err) {
    console.error('[admin/reviews]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/reviews/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Review not found' })
    }

    const status = req.body?.status || req.body?.action
    if (!['APPROVED', 'REJECTED', 'FLAGGED', 'PENDING'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' })
    }

    const { data, error } = await supabase
      .from('reviews')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single()

    if (error || !data) return res.status(404).json({ success: false, message: 'Review not found' })
    return res.json({ success: true, data, message: `Review ${status.toLowerCase()}` })
  } catch (err) {
    console.error('[admin/reviews/:id/status]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Coupons ──────────────────────────────────────────────────────────────────

router.get('/coupons', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('coupons').select('*').order('created_at', { ascending: false })
    if (error) throw error
    return res.json({ success: true, data: data || [] })
  } catch (err) {
    console.error('[admin/coupons]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.post('/coupons', requireAuth, requireAdmin, async (req, res) => {
  try {
    const body = req.body || {}
    const code = String(body.code || '').toUpperCase().trim()
    const discountType = String(body.discount_type || '').toUpperCase().trim()
    const discountValue = parseFiniteNumber(body.discount_value)

    if (!code || !['PERCENTAGE', 'FIXED'].includes(discountType) || discountValue === null || Number.isNaN(discountValue) || discountValue <= 0) {
      return res.status(400).json({
        success: false,
        message: 'code, valid discount_type (PERCENTAGE or FIXED), and positive discount_value are required',
      })
    }

    if (discountType === 'PERCENTAGE' && discountValue > 100) {
      return res.status(400).json({ success: false, message: 'Percentage discount cannot exceed 100' })
    }

    const startDate = body.start_date || new Date().toISOString()
    const endDate = body.end_date || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    if (new Date(endDate) <= new Date(startDate)) {
      return res.status(400).json({ success: false, message: 'end_date must be after start_date' })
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

    const maxDiscount =
      body.maximum_discount !== undefined && body.maximum_discount !== null && body.maximum_discount !== ''
        ? parseFiniteNumber(body.maximum_discount)
        : null

    const { data, error } = await supabase
      .from('coupons')
      .insert({
        code,
        discount_type: discountType,
        discount_value: discountValue,
        minimum_order: Math.max(parseFiniteNumber(body.minimum_order) || 0, 0),
        maximum_discount: maxDiscount && maxDiscount > 0 ? maxDiscount : null,
        start_date: startDate,
        end_date: endDate,
        usage_limit: usageLimit,
        per_customer_limit: perCustomerLimit || 1,
        vendor_id: body.vendor_id || null,
        applicable_products: body.applicable_products || null,
        status: ['ACTIVE', 'INACTIVE', 'EXPIRED'].includes(body.status) ? body.status : 'ACTIVE',
      })
      .select()
      .single()

    if (error) return res.status(400).json({ success: false, message: error.message })
    return res.status(201).json({ success: true, data, message: 'Coupon created' })
  } catch (err) {
    console.error('[admin/coupons POST]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/coupons/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Coupon not found' })
    }

    const body = req.body || {}
    const updates = {}
    if (body.code !== undefined) updates.code = String(body.code).toUpperCase().trim()
    if (body.discount_type !== undefined) {
      const dt = String(body.discount_type).toUpperCase().trim()
      if (!['PERCENTAGE', 'FIXED'].includes(dt)) {
        return res.status(400).json({ success: false, message: 'Invalid discount_type' })
      }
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
      const val =
        body.maximum_discount === null || body.maximum_discount === ''
          ? null
          : parseFiniteNumber(body.maximum_discount)
      updates.maximum_discount = val && val > 0 ? val : null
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

    if (error || !data) return res.status(404).json({ success: false, message: error?.message || 'Coupon not found' })
    return res.json({ success: true, data, message: 'Coupon updated' })
  } catch (err) {
    console.error('[admin/coupons PUT]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.delete('/coupons/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Coupon not found' })
    }
    const { error } = await supabase.from('coupons').delete().eq('id', req.params.id)
    if (error) return res.status(400).json({ success: false, message: error.message })
    return res.json({ success: true, message: 'Coupon deleted' })
  } catch (err) {
    console.error('[admin/coupons DELETE]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Settings ─────────────────────────────────────────────────────────────────

router.get('/settings', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('settings').select('*')
    if (error) throw error
    const settings = {}
    for (const s of data || []) settings[s.key] = s.value
    return res.json({ success: true, data: settings })
  } catch (err) {
    console.error('[admin/settings]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/settings/:key', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { key } = req.params
    const { value, description } = req.body || {}

    const { data, error } = await supabase
      .from('settings')
      .upsert({ key, value, description: description || key, updated_at: new Date().toISOString() }, { onConflict: 'key' })
      .select()
      .single()

    if (error) return res.status(400).json({ success: false, message: error.message })
    return res.json({ success: true, data, message: 'Setting updated' })
  } catch (err) {
    console.error('[admin/settings PUT]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// ─── Refunds ──────────────────────────────────────────────────────────────────

router.post('/refunds', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { order_id, order_item_id, amount, reason } = req.body || {}

    if (!order_id || !order_item_id || amount === undefined || amount === null) {
      return res.status(400).json({ success: false, message: 'order_id, order_item_id, and amount are required' })
    }

    if (!isValidUuid(order_id) || !isValidUuid(order_item_id)) {
      return res.status(400).json({ success: false, message: 'Invalid order_id or order_item_id' })
    }

    const refundAmount = parseFiniteNumber(amount)
    if (refundAmount === null || Number.isNaN(refundAmount) || refundAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Refund amount must be positive' })
    }

    const { data: orderItem } = await supabase
      .from('order_items')
      .select('*, orders!inner(customer_id, total, payment_status, order_number)')
      .eq('id', order_item_id)
      .eq('order_id', order_id)
      .single()

    if (!orderItem) return res.status(404).json({ success: false, message: 'Order item not found' })

    const order = Array.isArray(orderItem.orders) ? orderItem.orders[0] : orderItem.orders
    if (!order || order.payment_status !== 'PAID') {
      return res.status(400).json({ success: false, message: 'Order must be paid to refund' })
    }

    if (orderItem.status === 'REFUNDED') {
      return res.status(422).json({ success: false, message: 'This order item is already refunded' })
    }

    if (refundAmount > parseFloat(order.total || 0)) {
      return res.status(422).json({ success: false, message: 'Refund amount cannot exceed order total' })
    }

    await supabase
      .from('order_items')
      .update({ status: 'REFUNDED' })
      .eq('id', order_item_id)

    await supabase
      .from('orders')
      .update({ status: 'REFUNDED', payment_status: 'REFUNDED', updated_at: new Date().toISOString() })
      .eq('id', order_id)

    const { data: commission } = await supabase
      .from('commissions')
      .select('vendor_id, commission_rate, commission_amount, vendor_amount')
      .eq('order_item_id', order_item_id)
      .maybeSingle()

    const vendorId = commission?.vendor_id || orderItem.vendor_id
    const ledgerEntries = [
      {
        vendor_id: vendorId,
        type: 'REFUND',
        amount: -refundAmount,
        reference_type: 'refund',
        reference_id: order_id,
        description: `Refund of ${refundAmount} for order ${order.order_number || order_id}${reason ? ` (${reason})` : ''}`,
      },
    ]

    if (commission) {
      ledgerEntries.push({
        vendor_id: vendorId,
        type: 'COMMISSION',
        amount: -parseFloat(commission.commission_amount || 0),
        reference_type: 'refund',
        reference_id: order_id,
        description: 'Commission reversal for refund',
      })
    }

    await supabase.from('vendor_ledger').insert(ledgerEntries)

    await supabase.from('payments').insert({
      order_id,
      amount: refundAmount,
      method: 'other',
      status: 'REFUNDED',
      transaction_id: `refund-${Date.now()}`,
      gateway_response: {
        provider: 'manual-ledger',
        label: 'RECORDED_REFUND',
        gateway_called: false,
        reason: reason || null,
      },
    })

    if (order.customer_id) {
      await notifyUser({
        userId: order.customer_id,
        title: 'Refund recorded',
        message: `A refund of ₹${refundAmount.toLocaleString('en-IN')} was recorded for order #${order.order_number || order_id}.`,
        type: 'payment',
        data: { order_id, order_item_id, amount: refundAmount },
      })
    }

    return res.json({
      success: true,
      message: 'Refund recorded in the ledger. No payment provider was called.',
    })
  } catch (err) {
    console.error('[admin/refunds]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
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
    return res.json({ success: true, data: data || [], unreadCount })
  } catch (err) {
    console.error('[admin/notifications]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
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
    return res.json({ success: true, data })
  } catch (err) {
    console.error('[admin/notifications/:id/read]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
