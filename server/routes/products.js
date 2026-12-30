/**
 * VAAHAY Product Routes
 *
 * GET /api/products - List APPROVED products (search, filter, pagination, sort)
 * GET /api/products/categories - All active categories
 * GET /api/products/:id - Single approved product detail with images/variants
 * POST /api/products - Create product (approved vendor only, DRAFT or PENDING_REVIEW)
 * PUT /api/products/:id - Update product (owner vendor only)
 * DELETE /api/products/:id - Delete product (owner vendor, draft/pending/rejected only)
 * PUT /api/products/:id/stock - Update stock (owner vendor only)
 *
 * Admin product create: POST /api/admin/products
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth, requireSeller } from '../middleware/auth.js'
import { notifyAdmins } from '../utils/notifications.js'
import {
  isValidUuid,
  sanitizeSearch,
  parsePagination,
  parseFiniteNumber,
  parseNonNegativeInt,
} from '../utils/sanitize.js'

const router = express.Router()

// ─── helpers ────────────────────────────────────────────────────────────────

function slugify(name) {
  const base = String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${base || 'product'}-${Date.now()}`
}

async function enrichPrimaryImages(products) {
  if (!products.length) return products
  const ids = products.map((p) => p.id)
  const { data: images } = await supabase
    .from('product_images')
    .select('product_id, image_url, is_primary, sort_order')
    .in('product_id', ids)
    .order('sort_order', { ascending: true })

  const byProduct = {}
  for (const img of images || []) {
    if (!byProduct[img.product_id]) byProduct[img.product_id] = []
    byProduct[img.product_id].push(img)
  }

  for (const p of products) {
    const list = byProduct[p.id] || []
    const primary = list.find((i) => i.is_primary) || list[0]
    p.image_url = primary?.image_url || null
  }
  return products
}

const PRODUCT_CARD_COLUMNS =
  'id, name, slug, short_description, price, compare_price, stock, status, category_id, vendor_id, is_featured, created_at'

function buildProductListQuery(
  baseQuery,
  { search, category, minPrice, maxPrice, inStockOnly, sort, page, limit, featured },
) {
  let query = baseQuery

  if (featured === 'true' || featured === true) {
    query = query.eq('is_featured', true)
  }
  if (inStockOnly === 'true' || inStockOnly === true || inStockOnly === '1') {
    query = query.gt('stock', 0)
  }
  const safeSearch = sanitizeSearch(search)
  if (safeSearch) {
    query = query.or(`name.ilike.%${safeSearch}%,description.ilike.%${safeSearch}%`)
  }
  if (category && isValidUuid(category)) {
    query = query.eq('category_id', category)
  }

  const parsedMin = parseFiniteNumber(minPrice)
  if (parsedMin !== null && Number.isFinite(parsedMin) && parsedMin >= 0) {
    query = query.gte('price', parsedMin)
  }
  const parsedMax = parseFiniteNumber(maxPrice)
  if (parsedMax !== null && Number.isFinite(parsedMax) && parsedMax >= 0) {
    query = query.lte('price', parsedMax)
  }

  switch (sort) {
    case 'price_asc':
    case 'price-asc':
      query = query.order('price', { ascending: true })
      break
    case 'price_desc':
    case 'price-desc':
      query = query.order('price', { ascending: false })
      break
    case 'name_asc':
      query = query.order('name', { ascending: true })
      break
    case 'featured':
      query = query.order('is_featured', { ascending: false }).order('created_at', { ascending: false })
      break
    case 'newest':
    default:
      query = query.order('created_at', { ascending: false })
      break
  }

  const { page: pageNum, limit: perPage, from, to } = parsePagination(
    { page, limit },
    { defaultLimit: 20, maxLimit: 100 },
  )

  return { query, from, to, pageNum, perPage }
}

// ─── routes ─────────────────────────────────────────────────────────────────

/**
 * GET /api/products
 * Public - only APPROVED products
 * Response: { success, data: { items, total, page, limit } }
 */
router.get('/', async (req, res) => {
  try {
    const cardView = req.query.fields === 'card'
    const withCount = req.query.count !== '0'
    const columns = cardView
      ? `${PRODUCT_CARD_COLUMNS}, vendors(id, store_name, store_slug, logo_url)`
      : '*'

    if (req.query.category && !isValidUuid(req.query.category)) {
      return res.status(200).json({
        success: true,
        data: { items: [], total: 0, page: 1, limit: 20 },
      })
    }

    const params = {
      search: req.query.search,
      category: req.query.category,
      minPrice: req.query.minPrice,
      maxPrice: req.query.maxPrice,
      inStockOnly: req.query.inStockOnly,
      sort: req.query.sort || 'newest',
      page: req.query.page,
      limit: req.query.limit || 20,
      featured: req.query.featured,
    }

    const { query, from, to, pageNum, perPage } = buildProductListQuery(
      supabase
        .from('products')
        .select(columns, withCount ? { count: 'exact' } : undefined)
        .eq('status', 'APPROVED'),
      params,
    )

    let embeddedVendors = cardView
    let { data, error, count } = await query.range(from, to)

    if (error && cardView) {
      console.error('[products/list] Card query failed, retrying without embed:', error.message)
      embeddedVendors = false
      const fallback = buildProductListQuery(
        supabase
          .from('products')
          .select(PRODUCT_CARD_COLUMNS, withCount ? { count: 'exact' } : undefined)
          .eq('status', 'APPROVED'),
        params,
      )
      const retry = await fallback.query.range(fallback.from, fallback.to)
      data = retry.data
      error = retry.error
      count = retry.count
    }

    if (error) {
      console.error('[products/list] Supabase error:', error)
      return res.status(500).json({ success: false, message: 'Failed to fetch products' })
    }

    const products = await enrichPrimaryImages(data || [])

    if (embeddedVendors) {
      for (const p of products) {
        p.vendor = p.vendors || null
        delete p.vendors
      }
    } else {
      const vendorIds = [...new Set(products.map((p) => p.vendor_id).filter(Boolean))]
      let vendorMap = {}
      if (vendorIds.length) {
        const { data: vendors, error: vendorErr } = await supabase
          .from('vendors')
          .select('id, store_name, store_slug, logo_url')
          .in('id', vendorIds)

        if (vendorErr) {
          console.error('[products/list] Vendor enrich error:', vendorErr.message)
        } else {
          vendorMap = Object.fromEntries((vendors || []).map((v) => [v.id, v]))
        }
      }

      for (const p of products) {
        p.vendor = p.vendor_id ? vendorMap[p.vendor_id] || null : null
      }
    }

    // Batch review averages for rating display & rating sort
    if (products.length) {
      const ids = products.map((p) => p.id)
      const { data: reviews } = await supabase
        .from('reviews')
        .select('product_id, rating')
        .in('product_id', ids)
        .eq('status', 'APPROVED')

      const stats = {}
      for (const r of reviews || []) {
        if (!stats[r.product_id]) stats[r.product_id] = { sum: 0, count: 0 }
        stats[r.product_id].sum += Number(r.rating) || 0
        stats[r.product_id].count += 1
      }
      for (const p of products) {
        const s = stats[p.id]
        p.review_count = s ? s.count : 0
        p.average_rating = s ? Math.round((s.sum / s.count) * 100) / 100 : 0
      }

      if (req.query.sort === 'rating') {
        products.sort(
          (a, b) =>
            (b.average_rating || 0) - (a.average_rating || 0) ||
            (b.review_count || 0) - (a.review_count || 0),
        )
      }
    }

    res.set('Cache-Control', 'public, max-age=30')
    return res.status(200).json({
      success: true,
      data: {
        items: products,
        total: withCount ? count || 0 : products.length,
        page: pageNum,
        limit: perPage,
      },
    })
  } catch (err) {
    console.error('[products/list] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * GET /api/products/categories
 */
router.get('/categories', async (_req, res) => {
  try {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, slug, description, image_url, parent_id, sort_order, is_active')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })

    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to fetch categories' })
    }

    res.set('Cache-Control', 'public, max-age=60')
    return res.status(200).json({ success: true, data: data || [] })
  } catch (err) {
    console.error('[products/categories] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * GET /api/products/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    const { data: product, error } = await supabase
      .from('products')
      .select('*')
      .eq('id', id)
      .single()

    if (error || !product) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    if (product.status !== 'APPROVED') {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    const [{ data: vendor }, { data: category }, { data: images }, { data: variants }, { data: reviews }] =
      await Promise.all([
        supabase
          .from('vendors')
          .select('id, store_name, store_slug, logo_url, description')
          .eq('id', product.vendor_id)
          .single(),
        supabase.from('categories').select('id, name, slug').eq('id', product.category_id).maybeSingle(),
        supabase.from('product_images').select('*').eq('product_id', id).order('sort_order', { ascending: true }),
        supabase.from('product_variants').select('*').eq('product_id', id),
        supabase.from('reviews').select('rating').eq('product_id', id).eq('status', 'APPROVED'),
      ])

    product.vendor = vendor || null
    product.category = category || null
    product.categoryName = category?.name || null
    product.images = images || []
    product.variants = variants || []
    const primary = (images || []).find((i) => i.is_primary) || (images || [])[0]
    product.image_url = primary?.image_url || null

    if (reviews && reviews.length > 0) {
      const avg = reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length
      product.review_count = reviews.length
      product.average_rating = Math.round(avg * 100) / 100
    } else {
      product.review_count = 0
      product.average_rating = 0
    }

    return res.status(200).json({ success: true, data: product })
  } catch (err) {
    console.error('[products/:id] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * POST /api/products - Create product (approved vendor only)
 * Vendors may choose DRAFT or PENDING_REVIEW; they can never self-approve or self-feature.
 */
router.post('/', requireAuth, requireSeller, async (req, res) => {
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
      status: requestedStatus,
      images,
      variants,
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

    const initialStatus = requestedStatus === 'DRAFT' ? 'DRAFT' : 'PENDING_REVIEW'

    const productData = {
      name: String(name).trim(),
      slug: slugify(name),
      description: description?.trim() || null,
      short_description: short_description?.trim() || null,
      price: parsedPrice,
      compare_price: parsedCompare,
      category_id,
      stock: parsedStock,
      sku: sku?.trim() || null,
      weight: parsedWeight,
      is_featured: false,
      vendor_id: req.vendor.id,
      status: initialStatus,
    }

    const { data: product, error } = await supabase
      .from('products')
      .insert(productData)
      .select()
      .single()

    if (error) {
      console.error('[products/create] Supabase error:', error)
      if (error.message?.includes('duplicate') || error.code === '23505') {
        return res.status(409).json({
          success: false,
          message: 'A product with this slug/SKU already exists for your store',
        })
      }
      if (error.code === '23503') {
        return res.status(400).json({ success: false, message: 'Invalid category reference' })
      }
      return res.status(500).json({ success: false, message: 'Failed to create product' })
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
        const { error: imgErr } = await supabase.from('product_images').insert(imageRows)
        if (imgErr) {
          console.error('[products/create] Image insert error:', imgErr)
        }
      }
    }

    if (Array.isArray(variants) && variants.length > 0) {
      const variantRows = variants.map((v) => ({
        product_id: product.id,
        name: v.name || 'Default',
        value: v.value || 'Default',
        price_adjustment: parseFloat(v.price_adjustment || v.price || 0) || 0,
        stock: Math.max(parseInt(v.stock, 10) || 0, 0),
        sku: v.sku || null,
      }))
      const { error: varErr } = await supabase.from('product_variants').insert(variantRows)
      if (varErr) {
        console.error('[products/create] Variant insert error:', varErr)
      }
    }

    if (initialStatus === 'PENDING_REVIEW') {
      await notifyAdmins({
        title: 'Product awaiting approval',
        message: `Vendor product awaiting approval: "${product.name}".`,
        type: 'info',
        data: { product_id: product.id, vendor_id: req.vendor.id },
      })
    }

    return res.status(201).json({
      success: true,
      data: product,
      message: initialStatus === 'DRAFT' ? 'Product saved as draft' : 'Product submitted for review',
    })
  } catch (err) {
    console.error('[products/create] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * PUT /api/products/:id - Update product (owner vendor only)
 */
router.put('/:id', requireAuth, requireSeller, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    const { data: existing, error: checkErr } = await supabase
      .from('products')
      .select('vendor_id, status')
      .eq('id', id)
      .single()

    if (checkErr || !existing) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    if (existing.vendor_id !== req.vendor.id) {
      return res.status(403).json({ success: false, message: 'You can only update your own products' })
    }

    const body = req.body || {}
    const updates = {}

    if (body.name !== undefined) {
      const cleaned = String(body.name).trim()
      if (!cleaned) {
        return res.status(400).json({ success: false, message: 'Product name cannot be empty' })
      }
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
        return res.status(400).json({ success: false, message: 'Compare price must be a non-negative number' })
      }
      updates.compare_price = parsed
    }
    if (body.weight !== undefined) {
      const parsed = parseFiniteNumber(body.weight)
      if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
        return res.status(400).json({ success: false, message: 'Weight must be a non-negative number' })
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

    // Vendors may transition drafts/rejected items to PENDING_REVIEW or DRAFT, never APPROVED
    if (body.status !== undefined && ['DRAFT', 'PENDING_REVIEW'].includes(body.status)) {
      if (['DRAFT', 'PENDING_REVIEW', 'REJECTED'].includes(existing.status)) {
        updates.status = body.status
        if (body.status === 'PENDING_REVIEW') updates.rejection_reason = null
      }
    }

    if (existing.status === 'APPROVED' && (updates.price !== undefined || updates.stock !== undefined)) {
      updates.status = 'PENDING_REVIEW'
    }

    updates.updated_at = new Date().toISOString()

    const { data, error } = await supabase
      .from('products')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) {
      console.error('[products/update] Supabase error:', error)
      return res.status(500).json({ success: false, message: 'Failed to update product' })
    }

    if (Array.isArray(body.images)) {
      await supabase.from('product_images').delete().eq('product_id', id)
      const imageRows = body.images
        .map((url, i) => ({
          product_id: id,
          image_url: typeof url === 'string' ? url : url?.url || url?.image_url,
          sort_order: i,
          is_primary: i === 0,
        }))
        .filter((r) => Boolean(r.image_url))

      if (imageRows.length) {
        const { error: imgErr } = await supabase.from('product_images').insert(imageRows)
        if (imgErr) {
          console.error('[products/update] Image update error:', imgErr)
        }
      }
    }

    return res.status(200).json({ success: true, data })
  } catch (err) {
    console.error('[products/update] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * DELETE /api/products/:id - Delete product (draft/pending/rejected only, owner vendor)
 */
router.delete('/:id', requireAuth, requireSeller, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    const { data: product, error } = await supabase
      .from('products')
      .select('vendor_id, status')
      .eq('id', id)
      .single()

    if (error || !product) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    if (product.vendor_id !== req.vendor.id) {
      return res.status(403).json({ success: false, message: 'You can only delete your own products' })
    }

    if (!['DRAFT', 'PENDING_REVIEW', 'REJECTED'].includes(product.status)) {
      return res.status(422).json({
        success: false,
        message: 'Only draft, pending, or rejected products can be deleted',
      })
    }

    const { error: delErr } = await supabase.from('products').delete().eq('id', id)

    if (delErr) {
      if (delErr.code === '23503') {
        return res.status(409).json({
          success: false,
          message: 'Product cannot be deleted because it is referenced by existing orders',
        })
      }
      return res.status(500).json({ success: false, message: 'Failed to delete product' })
    }

    return res.status(200).json({ success: true, message: 'Product deleted' })
  } catch (err) {
    console.error('[products/delete] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * PUT /api/products/:id/stock - Update stock (vendor only)
 */
router.put('/:id/stock', requireAuth, requireSeller, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    const { stock, variant_id } = req.body || {}
    const newStock = parseNonNegativeInt(stock)
    if (newStock === null || Number.isNaN(newStock)) {
      return res.status(400).json({ success: false, message: 'Stock must be a non-negative integer' })
    }

    const { data: product, error } = await supabase
      .from('products')
      .select('vendor_id, status')
      .eq('id', id)
      .single()

    if (error || !product) {
      return res.status(404).json({ success: false, message: 'Product not found' })
    }

    if (product.vendor_id !== req.vendor.id) {
      return res.status(403).json({ success: false, message: 'You can only update stock for your own products' })
    }

    if (variant_id) {
      const { error: vErr } = await supabase
        .from('product_variants')
        .update({ stock: newStock })
        .eq('id', variant_id)
        .eq('product_id', id)

      if (vErr) {
        return res.status(500).json({ success: false, message: 'Failed to update variant stock' })
      }
    } else {
      const updates = { stock: newStock, updated_at: new Date().toISOString() }
      if (newStock === 0 && product.status === 'APPROVED') {
        updates.status = 'OUT_OF_STOCK'
      } else if (newStock > 0 && product.status === 'OUT_OF_STOCK') {
        updates.status = 'APPROVED'
      }

      const { error: pErr } = await supabase
        .from('products')
        .update(updates)
        .eq('id', id)

      if (pErr) {
        return res.status(500).json({ success: false, message: 'Failed to update stock' })
      }
    }

    return res.status(200).json({ success: true, message: 'Stock updated' })
  } catch (err) {
    console.error('[products/stock] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
