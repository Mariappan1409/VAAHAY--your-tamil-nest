/**
 * VAAHAY Product Routes
 *
 * GET /api/products - List APPROVED products (search, filter, pagination, sort)
 * GET /api/products/categories - All active categories
 * GET /api/products/:id - Single approved product detail with images/variants
 * POST /api/products - Create product (vendor only, PENDING_REVIEW)
 * PUT /api/products/:id - Update product (owner vendor only)
 * DELETE /api/products/:id - Delete product (owner vendor, draft/pending only)
 * PUT /api/products/:id/stock - Update stock (vendor only)
 *
 * Admin product create: POST /api/admin/products (vendor_id required)
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { requireSeller } from '../middleware/auth.js'
import { notifyAdmins } from '../utils/notifications.js'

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

function buildProductListQuery(baseQuery, { search, category, minPrice, maxPrice, sort, page, limit }) {
  let query = baseQuery

  if (search) {
    query = query.or(`name.ilike.%${search}%,description.ilike.%${search}%`)
  }
  if (category) {
    query = query.eq('category_id', category)
  }
  if (minPrice !== undefined && minPrice !== '') {
    query = query.gte('price', parseFloat(minPrice))
  }
  if (maxPrice !== undefined && maxPrice !== '') {
    query = query.lte('price', parseFloat(maxPrice))
  }

  switch (sort) {
    case 'price_asc':
      query = query.order('price', { ascending: true })
      break
    case 'price_desc':
      query = query.order('price', { ascending: false })
      break
    case 'name_asc':
      query = query.order('name', { ascending: true })
      break
    case 'newest':
    default:
      query = query.order('created_at', { ascending: false })
      break
  }

  const pageNum = Math.max(parseInt(page) || 1, 1)
  const perPage = Math.min(Math.max(parseInt(limit) || 20, 1), 100)
  const from = (pageNum - 1) * perPage
  const to = from + perPage - 1

  return { query, from, to, pageNum, perPage }
}

// ─── routes ─────────────────────────────────────────────────────────────────

/**
 * GET /api/products
 * Public - only APPROVED products
 * Response: { success, data: { items, total } }
 */
router.get('/', async (req, res) => {
  try {
    const params = {
      search: req.query.search,
      category: req.query.category,
      minPrice: req.query.minPrice,
      maxPrice: req.query.maxPrice,
      sort: req.query.sort || 'newest',
      page: req.query.page,
      limit: req.query.limit || 20,
    }

    const { query, from, to, pageNum, perPage } = buildProductListQuery(
      supabase.from('products').select('*', { count: 'exact' }).eq('status', 'APPROVED'),
      params,
    )

    const { data, error, count } = await query.range(from, to)

    if (error) {
      console.error('[products/list] Supabase error:', error)
      return res.status(500).json({ success: false, message: 'Failed to fetch products' })
    }

    const products = await enrichPrimaryImages(data || [])

    // Batch vendor lookup — never fail the public list if vendor enrich errors (e.g. RLS)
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

    return res.status(200).json({
      success: true,
      data: {
        items: products,
        total: count || 0,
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
router.get('/categories', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('name', { ascending: true })

    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to fetch categories' })
    }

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

    const [{ data: vendor }, { data: images }, { data: variants }] = await Promise.all([
      supabase.from('vendors').select('id, store_name, store_slug, logo_url, description').eq('id', product.vendor_id).single(),
      supabase.from('product_images').select('*').eq('product_id', id).order('sort_order', { ascending: true }),
      supabase.from('product_variants').select('*').eq('product_id', id),
    ])

    product.vendor = vendor
    product.images = images || []
    product.variants = variants || []
    const primary = (images || []).find((i) => i.is_primary) || (images || [])[0]
    product.image_url = primary?.image_url || null

    const { data: reviews } = await supabase
      .from('reviews')
      .select('rating')
      .eq('product_id', id)
      .eq('status', 'APPROVED')

    if (reviews && reviews.length > 0) {
      const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      product.review_count = reviews.length
      product.average_rating = Math.round(avg * 100) / 100
    }

    return res.status(200).json({ success: true, data: product })
  } catch (err) {
    console.error('[products/:id] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * POST /api/products - Create product (vendor only, PENDING_REVIEW)
 * Admin create: use POST /api/admin/products instead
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
      is_featured,
      images,
      variants,
    } = req.body

    if (!name || price === undefined || price === null) {
      return res.status(400).json({ success: false, message: 'Name and price are required' })
    }

    if (!category_id) {
      return res.status(400).json({ success: false, message: 'category_id is required' })
    }

    const productData = {
      name: name.trim(),
      slug: slugify(name),
      description: description?.trim() || null,
      short_description: short_description?.trim() || null,
      price: parseFloat(price),
      compare_price: compare_price !== undefined && compare_price !== null ? parseFloat(compare_price) : null,
      category_id,
      stock: Math.max(parseInt(stock) || 0, 0),
      sku: sku?.trim() || null,
      weight: weight !== undefined && weight !== null ? parseFloat(weight) : null,
      is_featured: Boolean(is_featured),
      vendor_id: req.vendor.id,
      status: 'PENDING_REVIEW',
    }

    const { data: product, error } = await supabase
      .from('products')
      .insert(productData)
      .select()
      .single()

    if (error) {
      console.error('[products/create] Supabase error:', error)
      if (error.message?.includes('duplicate') || error.code === '23505') {
        return res.status(409).json({ success: false, message: 'A product with this slug/SKU already exists for your store' })
      }
      return res.status(500).json({ success: false, message: 'Failed to create product' })
    }

    if (Array.isArray(images) && images.length > 0) {
      const imageRows = images.map((url, i) => ({
        product_id: product.id,
        image_url: typeof url === 'string' ? url : url.url,
        sort_order: i,
        is_primary: i === 0,
      }))
      const { error: imgErr } = await supabase.from('product_images').insert(imageRows)
      if (imgErr) {
        console.error('[products/create] Image insert error:', imgErr)
      }
    }

    if (Array.isArray(variants) && variants.length > 0) {
      const variantRows = variants.map((v) => ({
        product_id: product.id,
        name: v.name || 'Default',
        value: v.value || 'Default',
        price_adjustment: parseFloat(v.price_adjustment || v.price || 0),
        stock: Math.max(parseInt(v.stock) || 0, 0),
        sku: v.sku || null,
      }))
      const { error: varErr } = await supabase.from('product_variants').insert(variantRows)
      if (varErr) {
        console.error('[products/create] Variant insert error:', varErr)
      }
    }

    await notifyAdmins({
      title: 'Product awaiting approval',
      message: `Vendor product awaiting approval: "${product.name}".`,
      type: 'info',
      data: { product_id: product.id, vendor_id: req.vendor.id },
    })

    return res.status(201).json({ success: true, data: product, message: 'Product submitted for review' })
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

    const { data: existing, error: checkErr } = await supabase
      .from('products')
      .select('vendor_id, status')
      .eq('id', id)
      .single()

    if (checkErr || !existing || existing.vendor_id !== req.vendor.id) {
      return res.status(403).json({ success: false, message: 'You can only update your own products' })
    }

    const allowed = ['name', 'description', 'short_description', 'price', 'compare_price', 'category_id', 'stock', 'sku', 'weight', 'is_featured']
    const updates = {}

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        if (key === 'price' || key === 'compare_price' || key === 'weight') updates[key] = parseFloat(req.body[key])
        else if (key === 'stock') updates[key] = Math.max(parseInt(req.body[key]) || 0, 0)
        else if (key === 'is_featured') updates[key] = Boolean(req.body[key])
        else updates[key] = req.body[key]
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
      return res.status(422).json({ success: false, message: 'Only draft, pending, or rejected products can be deleted' })
    }

    const { error: delErr } = await supabase.from('products').delete().eq('id', id)

    if (delErr) {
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
    const { stock, variant_id } = req.body

    const newStock = parseInt(stock)
    if (isNaN(newStock) || newStock < 0) {
      return res.status(400).json({ success: false, message: 'Stock must be a non-negative integer' })
    }

    const { data: product, error } = await supabase
      .from('products')
      .select('vendor_id')
      .eq('id', id)
      .single()

    if (error || !product || product.vendor_id !== req.vendor.id) {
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
      const { error: pErr } = await supabase
        .from('products')
        .update({ stock: newStock })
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
