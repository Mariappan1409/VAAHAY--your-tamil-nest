/**
 * Schema-enforcing local PostgREST + Supabase Storage test server.
 *
 * Enforces real PostgreSQL schema contracts from migrations 001..007:
 * - Unknown column on SELECT / INSERT / UPDATE -> 400 (code 42703)
 * - Enum / CHECK constraint violations -> 400 (code 23514)
 * - UNIQUE constraint violations -> 409 (code 23505)
 * - Foreign-key checks -> 400 (code 23503)
 * - Atomic stock RPCs (decrement_product_stock / increment_product_stock)
 * - Supabase Storage upload / delete / public fetch
 */

import http from 'http'
import crypto from 'crypto'

const SCHEMA = {
  profiles: {
    columns: [
      'id', 'auth_user_id', 'firebase_uid', 'email', 'full_name',
      'phone', 'avatar_url', 'role', 'created_at', 'updated_at',
    ],
    defaults: () => ({
      id: crypto.randomUUID(),
      auth_user_id: null,
      firebase_uid: null,
      email: null,
      full_name: null,
      phone: null,
      avatar_url: null,
      role: 'customer',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
    unique: [['firebase_uid'], ['email']],
    checks: [
      (r) => ['customer', 'vendor', 'super_admin'].includes(r.role) || 'Invalid profiles.role',
    ],
  },
  vendors: {
    columns: [
      'id', 'profile_id', 'store_name', 'store_slug', 'description',
      'logo_url', 'banner_url', 'country', 'state', 'city', 'address',
      'business_type', 'business_name', 'tax_number', 'status',
      'rejection_reason', 'commission_rate', 'created_at', 'updated_at',
    ],
    defaults: () => ({
      id: crypto.randomUUID(),
      description: null,
      logo_url: null,
      banner_url: null,
      country: 'India',
      state: null,
      city: null,
      address: null,
      business_type: null,
      business_name: null,
      tax_number: null,
      status: 'PENDING',
      rejection_reason: null,
      commission_rate: 10.0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
    notNull: ['profile_id', 'store_name', 'store_slug'],
    unique: [['profile_id'], ['store_slug']],
    fks: { profile_id: 'profiles' },
    checks: [
      (r) =>
        ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'BLOCKED'].includes(r.status) ||
        'Invalid vendors.status',
    ],
  },
  categories: {
    columns: [
      'id', 'name', 'slug', 'description', 'image_url',
      'parent_id', 'sort_order', 'is_active', 'created_at',
    ],
    defaults: () => ({
      id: crypto.randomUUID(),
      description: null,
      image_url: null,
      parent_id: null,
      sort_order: 0,
      is_active: true,
      created_at: new Date().toISOString(),
    }),
    notNull: ['name', 'slug'],
    unique: [['slug']],
  },
  products: {
    columns: [
      'id', 'vendor_id', 'category_id', 'name', 'slug', 'short_description',
      'description', 'sku', 'price', 'compare_price', 'stock',
      'low_stock_threshold', 'weight', 'status', 'rejection_reason',
      'country_of_origin', 'is_featured', 'created_at', 'updated_at',
    ],
    defaults: () => ({
      id: crypto.randomUUID(),
      short_description: null,
      description: null,
      sku: null,
      compare_price: null,
      stock: 0,
      low_stock_threshold: 10,
      weight: null,
      status: 'DRAFT',
      rejection_reason: null,
      country_of_origin: null,
      is_featured: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
    notNull: ['vendor_id', 'category_id', 'name', 'slug', 'price'],
    unique: [['vendor_id', 'slug']],
    fks: { vendor_id: 'vendors', category_id: 'categories' },
    checks: [
      (r) => Number(r.price) >= 0 || 'products.price must be >= 0',
      (r) => r.compare_price === null || r.compare_price === undefined || Number(r.compare_price) >= 0 || 'products.compare_price must be >= 0',
      (r) => Number.isInteger(Number(r.stock)) && Number(r.stock) >= 0 || 'products.stock must be >= 0',
      (r) =>
        ['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'DISABLED', 'OUT_OF_STOCK'].includes(r.status) ||
        'Invalid products.status',
    ],
  },
  product_images: {
    columns: ['id', 'product_id', 'image_url', 'alt_text', 'sort_order', 'is_primary'],
    defaults: () => ({
      id: crypto.randomUUID(),
      alt_text: null,
      sort_order: 0,
      is_primary: false,
    }),
    notNull: ['product_id', 'image_url'],
    fks: { product_id: 'products' },
  },
  product_variants: {
    columns: ['id', 'product_id', 'name', 'value', 'price_adjustment', 'stock', 'sku'],
    defaults: () => ({
      id: crypto.randomUUID(),
      price_adjustment: 0,
      stock: 0,
      sku: null,
    }),
    notNull: ['product_id', 'name', 'value'],
    fks: { product_id: 'products' },
  },
  inventory_transactions: {
    columns: ['id', 'product_id', 'vendor_id', 'type', 'quantity', 'reference_id', 'notes', 'created_at'],
    defaults: () => ({
      id: crypto.randomUUID(),
      reference_id: null,
      notes: null,
      created_at: new Date().toISOString(),
    }),
    notNull: ['product_id', 'vendor_id', 'type', 'quantity'],
    fks: { product_id: 'products', vendor_id: 'vendors' },
    checks: [
      (r) => ['SALE', 'RESTOCK', 'ADJUSTMENT', 'RETURN'].includes(r.type) || 'Invalid inventory_transactions.type',
    ],
  },
  addresses: {
    columns: [
      'id', 'user_id', 'full_name', 'phone', 'address_line1', 'address_line2',
      'city', 'state', 'country', 'postal_code', 'is_default', 'created_at', 'updated_at',
    ],
    defaults: () => ({
      id: crypto.randomUUID(),
      address_line2: null,
      country: 'India',
      is_default: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
    notNull: ['user_id', 'full_name', 'phone', 'address_line1', 'city', 'state', 'postal_code'],
    fks: { user_id: 'profiles' },
  },
  cart: {
    columns: ['id', 'user_id', 'created_at', 'updated_at'],
    defaults: () => ({
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
    notNull: ['user_id'],
    unique: [['user_id']],
    fks: { user_id: 'profiles' },
  },
  cart_items: {
    columns: ['id', 'cart_id', 'product_id', 'vendor_id', 'quantity', 'unit_price', 'subtotal'],
    defaults: () => ({ id: crypto.randomUUID() }),
    notNull: ['cart_id', 'product_id', 'vendor_id', 'quantity', 'unit_price', 'subtotal'],
    unique: [['cart_id', 'product_id']],
    fks: { cart_id: 'cart', product_id: 'products', vendor_id: 'vendors' },
    checks: [
      (r) => Number(r.quantity) > 0 || 'cart_items.quantity must be > 0',
      (r) => Number(r.unit_price) >= 0 || 'cart_items.unit_price must be >= 0',
    ],
  },
  wishlist: {
    columns: ['id', 'user_id', 'created_at'],
    defaults: () => ({ id: crypto.randomUUID(), created_at: new Date().toISOString() }),
    notNull: ['user_id'],
    unique: [['user_id']],
    fks: { user_id: 'profiles' },
  },
  wishlist_items: {
    columns: ['id', 'wishlist_id', 'product_id', 'created_at'],
    defaults: () => ({ id: crypto.randomUUID(), created_at: new Date().toISOString() }),
    notNull: ['wishlist_id', 'product_id'],
    unique: [['wishlist_id', 'product_id']],
    fks: { wishlist_id: 'wishlist', product_id: 'products' },
  },
  orders: {
    columns: [
      'id', 'order_number', 'customer_id', 'status', 'subtotal', 'discount',
      'shipping', 'tax', 'total', 'shipping_address', 'billing_address',
      'payment_status', 'payment_method', 'notes', 'created_at', 'updated_at',
    ],
    defaults: () => ({
      id: crypto.randomUUID(),
      status: 'PLACED',
      subtotal: 0,
      discount: 0,
      shipping: 0,
      tax: 0,
      total: 0,
      payment_status: 'PENDING',
      payment_method: null,
      notes: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
    notNull: ['order_number', 'customer_id', 'shipping_address', 'billing_address'],
    unique: [['order_number']],
    fks: { customer_id: 'profiles' },
    checks: [
      (r) =>
        [
          'PLACED', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED',
          'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED', 'REFUNDED',
        ].includes(r.status) || 'Invalid orders.status',
      (r) => ['PENDING', 'PAID', 'FAILED', 'REFUNDED'].includes(r.payment_status) || 'Invalid orders.payment_status',
    ],
  },
  order_items: {
    columns: [
      'id', 'order_id', 'vendor_id', 'product_id', 'product_name', 'product_image',
      'quantity', 'unit_price', 'subtotal', 'commission_rate',
      'commission_amount', 'vendor_earning', 'status', 'created_at',
    ],
    defaults: () => ({
      id: crypto.randomUUID(),
      product_image: null,
      status: 'PLACED',
      created_at: new Date().toISOString(),
    }),
    notNull: ['order_id', 'vendor_id', 'product_id', 'product_name', 'quantity', 'unit_price', 'subtotal'],
    fks: { order_id: 'orders', vendor_id: 'vendors', product_id: 'products' },
    checks: [
      (r) => Number(r.quantity) > 0 || 'order_items.quantity must be > 0',
      (r) =>
        [
          'PLACED', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED',
          'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED', 'REFUNDED',
        ].includes(r.status) || 'Invalid order_items.status',
    ],
  },
  payments: {
    columns: ['id', 'order_id', 'amount', 'method', 'status', 'transaction_id', 'gateway_response', 'created_at'],
    defaults: () => ({
      id: crypto.randomUUID(),
      status: 'PENDING',
      transaction_id: null,
      gateway_response: null,
      created_at: new Date().toISOString(),
    }),
    notNull: ['order_id', 'amount', 'method'],
    fks: { order_id: 'orders' },
    checks: [
      (r) => Number(r.amount) > 0 || 'payments.amount must be > 0',
      (r) =>
        ['credit_card', 'debit_card', 'upi', 'net_banking', 'wallet', 'cod', 'other'].includes(r.method) ||
        'Invalid payments.method',
      (r) => ['PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'REFUNDED'].includes(r.status) || 'Invalid payments.status',
    ],
  },
  commissions: {
    columns: [
      'id', 'order_item_id', 'vendor_id', 'order_id', 'gross_amount',
      'commission_rate', 'commission_amount', 'vendor_amount', 'created_at',
    ],
    defaults: () => ({ id: crypto.randomUUID(), created_at: new Date().toISOString() }),
    notNull: ['order_item_id', 'vendor_id', 'order_id', 'gross_amount', 'commission_rate', 'commission_amount', 'vendor_amount'],
    fks: { order_item_id: 'order_items', vendor_id: 'vendors', order_id: 'orders' },
  },
  vendor_ledger: {
    columns: ['id', 'vendor_id', 'type', 'amount', 'reference_type', 'reference_id', 'description', 'created_at'],
    defaults: () => ({
      id: crypto.randomUUID(),
      reference_type: null,
      reference_id: null,
      created_at: new Date().toISOString(),
    }),
    notNull: ['vendor_id', 'type', 'amount', 'description'],
    fks: { vendor_id: 'vendors' },
    checks: [
      (r) => ['SALE', 'COMMISSION', 'REFUND', 'PAYOUT', 'ADJUSTMENT'].includes(r.type) || 'Invalid vendor_ledger.type',
    ],
  },
  payouts: {
    columns: ['id', 'vendor_id', 'amount', 'status', 'requested_at', 'approved_at', 'paid_at', 'rejection_reason', 'notes'],
    defaults: () => ({
      id: crypto.randomUUID(),
      status: 'REQUESTED',
      requested_at: new Date().toISOString(),
      approved_at: null,
      paid_at: null,
      rejection_reason: null,
      notes: null,
    }),
    notNull: ['vendor_id', 'amount'],
    fks: { vendor_id: 'vendors' },
    checks: [
      (r) => Number(r.amount) > 0 || 'payouts.amount must be > 0',
      (r) =>
        ['REQUESTED', 'APPROVED', 'PROCESSING', 'PAID', 'REJECTED'].includes(r.status) ||
        'Invalid payouts.status',
    ],
  },
  reviews: {
    columns: [
      'id', 'product_id', 'customer_id', 'vendor_id', 'order_item_id',
      'rating', 'title', 'comment', 'is_verified_purchase', 'vendor_reply',
      'vendor_replied_at', 'status', 'created_at', 'updated_at',
    ],
    defaults: () => ({
      id: crypto.randomUUID(),
      order_item_id: null,
      title: null,
      comment: null,
      is_verified_purchase: false,
      vendor_reply: null,
      vendor_replied_at: null,
      status: 'PENDING',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
    notNull: ['product_id', 'customer_id', 'vendor_id', 'rating'],
    fks: { product_id: 'products', customer_id: 'profiles', vendor_id: 'vendors' },
    checks: [
      (r) => Number(r.rating) >= 1 && Number(r.rating) <= 5 || 'reviews.rating must be 1..5',
      (r) => ['PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'].includes(r.status) || 'Invalid reviews.status',
    ],
  },
  coupons: {
    columns: [
      'id', 'code', 'discount_type', 'discount_value', 'minimum_order', 'maximum_discount',
      'start_date', 'end_date', 'usage_limit', 'per_customer_limit', 'used_count',
      'vendor_id', 'applicable_products', 'status', 'created_at',
    ],
    defaults: () => ({
      id: crypto.randomUUID(),
      minimum_order: 0,
      maximum_discount: null,
      start_date: new Date().toISOString(),
      usage_limit: null,
      per_customer_limit: 1,
      used_count: 0,
      vendor_id: null,
      applicable_products: null,
      status: 'ACTIVE',
      created_at: new Date().toISOString(),
    }),
    notNull: ['code', 'discount_type', 'discount_value', 'end_date'],
    unique: [['code']],
    checks: [
      (r) => ['PERCENTAGE', 'FIXED'].includes(r.discount_type) || 'Invalid coupons.discount_type',
      (r) => Number(r.discount_value) > 0 || 'coupons.discount_value must be > 0',
      (r) => r.usage_limit === null || r.usage_limit === undefined || Number(r.usage_limit) > 0 || 'coupons.usage_limit must be > 0',
      (r) => ['ACTIVE', 'INACTIVE', 'EXPIRED'].includes(r.status) || 'Invalid coupons.status',
      (r) => new Date(r.end_date) > new Date(r.start_date) || 'coupons.end_date must be after start_date',
    ],
  },
  coupon_usage: {
    columns: ['id', 'coupon_id', 'user_id', 'order_id', 'discount_amount', 'used_at'],
    defaults: () => ({ id: crypto.randomUUID(), used_at: new Date().toISOString() }),
    notNull: ['coupon_id', 'user_id', 'order_id', 'discount_amount'],
    fks: { coupon_id: 'coupons', user_id: 'profiles', order_id: 'orders' },
  },
  notifications: {
    columns: ['id', 'user_id', 'title', 'message', 'type', 'read', 'data', 'created_at'],
    defaults: () => ({
      id: crypto.randomUUID(),
      type: 'info',
      read: false,
      data: null,
      created_at: new Date().toISOString(),
    }),
    notNull: ['user_id', 'title', 'message'],
    fks: { user_id: 'profiles' },
    checks: [
      (r) =>
        ['info', 'success', 'warning', 'error', 'order', 'payment', 'review'].includes(r.type) ||
        'Invalid notifications.type',
    ],
  },
  banners: {
    columns: [
      'id', 'title', 'description', 'image_url', 'cta_text', 'cta_link',
      'sort_order', 'is_active', 'start_date', 'end_date', 'created_at', 'updated_at',
    ],
    defaults: () => ({
      id: crypto.randomUUID(),
      description: null,
      cta_text: null,
      cta_link: null,
      sort_order: 0,
      is_active: true,
      start_date: null,
      end_date: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
    notNull: ['title', 'image_url'],
  },
  settings: {
    columns: ['id', 'key', 'value', 'description', 'updated_at'],
    defaults: () => ({
      id: crypto.randomUUID(),
      value: {},
      description: null,
      updated_at: new Date().toISOString(),
    }),
    notNull: ['key'],
    unique: [['key']],
  },
}

// Relationship resolver for PostgREST embedded resources
const RELATIONS = {
  products: {
    vendors: { type: 'many-to-one', target: 'vendors', fk: 'vendor_id', pk: 'id' },
    categories: { type: 'many-to-one', target: 'categories', fk: 'category_id', pk: 'id' },
    product_images: { type: 'one-to-many', target: 'product_images', fk: 'product_id', pk: 'id' },
  },
  vendors: {
    profiles: { type: 'many-to-one', target: 'profiles', fk: 'profile_id', pk: 'id' },
  },
  cart_items: {
    products: { type: 'many-to-one', target: 'products', fk: 'product_id', pk: 'id' },
    vendors: { type: 'many-to-one', target: 'vendors', fk: 'vendor_id', pk: 'id' },
  },
  wishlist_items: {
    products: { type: 'many-to-one', target: 'products', fk: 'product_id', pk: 'id' },
  },
  orders: {
    order_items: { type: 'one-to-many', target: 'order_items', fk: 'order_id', pk: 'id' },
    payments: { type: 'one-to-many', target: 'payments', fk: 'order_id', pk: 'id' },
    profiles: { type: 'many-to-one', target: 'profiles', fk: 'customer_id', pk: 'id' },
  },
  order_items: {
    orders: { type: 'many-to-one', target: 'orders', fk: 'order_id', pk: 'id' },
    vendors: { type: 'many-to-one', target: 'vendors', fk: 'vendor_id', pk: 'id' },
    products: { type: 'many-to-one', target: 'products', fk: 'product_id', pk: 'id' },
  },
  payments: {
    orders: { type: 'many-to-one', target: 'orders', fk: 'order_id', pk: 'id' },
  },
  commissions: {
    vendors: { type: 'many-to-one', target: 'vendors', fk: 'vendor_id', pk: 'id' },
    orders: { type: 'many-to-one', target: 'orders', fk: 'order_id', pk: 'id' },
  },
  payouts: {
    vendors: { type: 'many-to-one', target: 'vendors', fk: 'vendor_id', pk: 'id' },
  },
  reviews: {
    products: { type: 'many-to-one', target: 'products', fk: 'product_id', pk: 'id' },
    profiles: { type: 'many-to-one', target: 'profiles', fk: 'customer_id', pk: 'id' },
    vendors: { type: 'many-to-one', target: 'vendors', fk: 'vendor_id', pk: 'id' },
  },
}

function splitTopLevel(str, sep = ',') {
  const parts = []
  let depth = 0
  let cur = ''
  for (const ch of str) {
    if (ch === '(') depth++
    else if (ch === ')') depth--
    if (ch === sep && depth === 0) {
      if (cur.trim()) parts.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  if (cur.trim()) parts.push(cur.trim())
  return parts
}

function parseSelect(selectStr) {
  if (!selectStr || selectStr.trim() === '*') {
    return { all: true, columns: [], embeds: [] }
  }
  const tokens = splitTopLevel(selectStr)
  let all = false
  const columns = []
  const embeds = []

  for (const tok of tokens) {
    if (tok === '*') {
      all = true
      continue
    }
    const openIdx = tok.indexOf('(')
    if (openIdx !== -1 && tok.endsWith(')')) {
      const head = tok.slice(0, openIdx).trim()
      const inner = tok.slice(openIdx + 1, -1)
      const isInner = head.includes('!inner')
      const relName = head.replace('!inner', '').split(':')[0].trim()
      embeds.push({ name: relName, inner: isInner, select: parseSelect(inner) })
    } else {
      columns.push(tok.trim())
    }
  }
  return { all, columns, embeds }
}

function pgError(res, status, code, message) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ code, message, details: null, hint: null }))
}

function matchCondition(val, expr) {
  const dot = expr.indexOf('.')
  if (dot === -1) return true
  const op = expr.slice(0, dot)
  const raw = expr.slice(dot + 1)

  if (op === 'eq') return String(val ?? '') === raw || (val === true && raw === 'true') || (val === false && raw === 'false')
  if (op === 'neq') return String(val ?? '') !== raw
  if (op === 'gt') return Number(val) > Number(raw) || String(val ?? '') > raw
  if (op === 'gte') {
    if (!Number.isNaN(Number(raw)) && !Number.isNaN(Number(val))) return Number(val) >= Number(raw)
    return String(val ?? '') >= raw
  }
  if (op === 'lt') return Number(val) < Number(raw) || String(val ?? '') < raw
  if (op === 'lte') {
    if (!Number.isNaN(Number(raw)) && !Number.isNaN(Number(val))) return Number(val) <= Number(raw)
    return String(val ?? '') <= raw
  }
  if (op === 'is') {
    if (raw === 'null') return val === null || val === undefined
    if (raw === 'true') return val === true
    if (raw === 'false') return val === false
  }
  if (op === 'in') {
    const inner = raw.replace(/^\(/, '').replace(/\)$/, '')
    const list = inner ? inner.split(',').map((s) => s.replace(/^"|"$/g, '')) : []
    return list.includes(String(val ?? ''))
  }
  if (op === 'ilike') {
    const pattern = raw.replace(/\*/g, '%').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*')
    return new RegExp(`^${pattern}$`, 'i').test(String(val ?? ''))
  }
  return true
}

export async function startMockSupabaseServer() {
  const db = {}
  for (const table of Object.keys(SCHEMA)) db[table] = []
  const storage = new Map() // `${bucket}/${path}` -> { buffer, contentType }

  function validateRow(table, row, ignoreId = null) {
    const spec = SCHEMA[table]
    for (const col of Object.keys(row)) {
      if (!spec.columns.includes(col)) {
        return { code: '42703', status: 400, message: `column ${table}.${col} does not exist` }
      }
    }
    for (const reqCol of spec.notNull || []) {
      if (row[reqCol] === undefined || row[reqCol] === null) {
        return { code: '23502', status: 400, message: `null value in column "${reqCol}" of relation "${table}" violates not-null constraint` }
      }
    }
    for (const [fkCol, targetTable] of Object.entries(spec.fks || {})) {
      const val = row[fkCol]
      if (val !== null && val !== undefined) {
        if (!db[targetTable].some((r) => r.id === val)) {
          return { code: '23503', status: 400, message: `insert or update on table "${table}" violates foreign key constraint "${fkCol}"` }
        }
      }
    }
    for (const uniqCols of spec.unique || []) {
      const allPresent = uniqCols.every((c) => row[c] !== null && row[c] !== undefined)
      if (!allPresent) continue
      const conflict = db[table].find(
        (existing) =>
          existing.id !== ignoreId &&
          uniqCols.every((c) => String(existing[c]).toLowerCase() === String(row[c]).toLowerCase()),
      )
      if (conflict) {
        return { code: '23505', status: 409, message: `duplicate key value violates unique constraint on ${table}(${uniqCols.join(',')})` }
      }
    }
    for (const check of spec.checks || []) {
      const res = check(row)
      if (res !== true) {
        return { code: '23514', status: 400, message: `check constraint violation: ${res}` }
      }
    }
    return null
  }

  function validateSelectCols(table, parsed) {
    const spec = SCHEMA[table]
    for (const col of parsed.columns) {
      if (!spec.columns.includes(col)) {
        return `column ${table}.${col} does not exist`
      }
    }
    for (const emb of parsed.embeds) {
      const rel = RELATIONS[table]?.[emb.name]
      if (!rel) return `Could not find a relationship between '${table}' and '${emb.name}'`
      const err = validateSelectCols(rel.target, emb.select)
      if (err) return err
    }
    return null
  }

  function projectRow(table, row, parsed, nestedFilters = {}) {
    const out = parsed.all ? { ...row } : {}
    if (!parsed.all) {
      for (const col of parsed.columns) out[col] = row[col]
    }
    for (const emb of parsed.embeds) {
      const rel = RELATIONS[table][emb.name]
      const targetRows = db[rel.target] || []
      const subFilters = nestedFilters[emb.name] || []
      if (rel.type === 'many-to-one') {
        const found = targetRows.find((tr) => tr[rel.pk] === row[rel.fk])
        const matchesSub =
          found && subFilters.every(([col, expr]) => matchCondition(found[col], expr))
        if (!matchesSub) {
          if (emb.inner || subFilters.length > 0) return null
          out[emb.name] = null
        } else {
          out[emb.name] = projectRow(rel.target, found, emb.select)
        }
      } else {
        const matched = targetRows
          .filter((tr) => tr[rel.fk] === row[rel.pk])
          .filter((tr) => subFilters.every(([col, expr]) => matchCondition(tr[col], expr)))
          .map((tr) => projectRow(rel.target, tr, emb.select))
          .filter(Boolean)
        if (emb.inner && matched.length === 0) return null
        out[emb.name] = matched
      }
    }
    return out
  }

  function filterRows(table, rows, params) {
    const spec = SCHEMA[table]
    const nestedFilters = {}
    let list = [...rows]

    for (const [key, value] of params.entries()) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(key)) continue
      if (key === 'or') {
        const inner = value.replace(/^\(/, '').replace(/\)$/, '')
        const clauses = splitTopLevel(inner, ',')
        for (const clause of clauses) {
          const col = clause.split('.')[0]
          if (!spec.columns.includes(col)) {
            return { error: `column ${table}.${col} does not exist` }
          }
        }
        list = list.filter((row) =>
          clauses.some((clause) => {
            const firstDot = clause.indexOf('.')
            const col = clause.slice(0, firstDot)
            const rest = clause.slice(firstDot + 1)
            return matchCondition(row[col], rest)
          }),
        )
        continue
      }
      if (key.includes('.')) {
        const [relName, col] = key.split('.')
        if (!nestedFilters[relName]) nestedFilters[relName] = []
        nestedFilters[relName].push([col, value])
        continue
      }
      if (!spec.columns.includes(key)) {
        return { error: `column ${table}.${key} does not exist` }
      }
      list = list.filter((row) => matchCondition(row[key], value))
    }

    return { rows: list, nestedFilters }
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    const pathname = url.pathname

    // ─── Storage API ───────────────────────────────────────────────
    if (pathname.startsWith('/storage/v1/object/')) {
      const rest = pathname.slice('/storage/v1/object/'.length)

      if (req.method === 'GET' && rest.startsWith('public/')) {
        const key = decodeURIComponent(rest.slice('public/'.length))
        const stored = storage.get(key)
        if (!stored) {
          res.writeHead(404, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify({ message: 'Object not found' }))
        }
        res.writeHead(200, { 'Content-Type': stored.contentType })
        return res.end(stored.buffer)
      }

      if (req.method === 'POST' || req.method === 'PUT') {
        const chunks = []
        for await (const c of req) chunks.push(c)
        const buf = Buffer.concat(chunks)
        const key = decodeURIComponent(rest)
        const slash = key.indexOf('/')
        const objectPath = slash >= 0 ? key.slice(slash + 1) : key
        const contentType = req.headers['content-type'] || 'application/octet-stream'
        storage.set(key, { buffer: buf, contentType })
        res.writeHead(200, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ Key: key, Id: crypto.randomUUID(), path: objectPath }))
      }

      if (req.method === 'DELETE') {
        let raw = ''
        for await (const c of req) raw += c
        let payload
        try {
          payload = raw ? JSON.parse(raw) : {}
        } catch {
          payload = {}
        }
        const bucket = decodeURIComponent(rest).replace(/\/$/, '')
        const prefixes = payload.prefixes || []
        const removed = []
        for (const p of prefixes) {
          const fullKey = `${bucket}/${p}`
          if (storage.has(fullKey)) {
            storage.delete(fullKey)
            removed.push({ name: p })
          }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify(removed))
      }
    }

    // ─── RPC API ───────────────────────────────────────────────────
    if (pathname.startsWith('/rest/v1/rpc/')) {
      const fnName = pathname.slice('/rest/v1/rpc/'.length)
      let raw = ''
      for await (const c of req) raw += c
      const args = raw ? JSON.parse(raw) : {}

      if (fnName === 'decrement_product_stock') {
        const qty = Number(args.p_qty)
        if (!Number.isInteger(qty) || qty <= 0) {
          return pgError(res, 400, 'P0001', 'Quantity must be positive')
        }
        const product = db.products.find((p) => p.id === args.p_product_id)
        if (!product || Number(product.stock) < qty) {
          return pgError(res, 400, 'P0001', `Insufficient stock for product ${args.p_product_id}`)
        }
        product.stock = Number(product.stock) - qty
        product.updated_at = new Date().toISOString()
        res.writeHead(200, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify(null))
      }

      if (fnName === 'increment_product_stock') {
        const qty = Number(args.p_qty)
        if (!Number.isInteger(qty) || qty <= 0) {
          return pgError(res, 400, 'P0001', 'Quantity must be positive')
        }
        const product = db.products.find((p) => p.id === args.p_product_id)
        if (product) {
          product.stock = Number(product.stock) + qty
          product.updated_at = new Date().toISOString()
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify(null))
      }

      return pgError(res, 404, '42883', `function public.${fnName} does not exist`)
    }

    // ─── PostgREST Table API ───────────────────────────────────────
    if (!pathname.startsWith('/rest/v1/')) {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ message: 'Not found' }))
    }

    const table = pathname.slice('/rest/v1/'.length).replace(/\/$/, '')
    const spec = SCHEMA[table]
    if (!spec) {
      return pgError(res, 404, '42P01', `relation "public.${table}" does not exist`)
    }

    const accept = String(req.headers.accept || '')
    const prefer = String(req.headers.prefer || '')
    const wantSingle = accept.includes('application/vnd.pgrst.object+json')
    const wantCount = prefer.includes('count=exact')
    const isUpsert = prefer.includes('resolution=merge-duplicates')
    const selectStr = url.searchParams.get('select') || '*'
    const parsedSelect = parseSelect(selectStr)

    if (req.method === 'GET' || req.method === 'HEAD') {
      const colErr = validateSelectCols(table, parsedSelect)
      if (colErr) return pgError(res, 400, '42703', colErr)

      const filtered = filterRows(table, db[table], url.searchParams)
      if (filtered.error) return pgError(res, 400, '42703', filtered.error)

      let projected = filtered.rows
        .map((r) => projectRow(table, r, parsedSelect, filtered.nestedFilters))
        .filter(Boolean)

      // Order
      const orderParam = url.searchParams.get('order')
      if (orderParam) {
        const specs = orderParam.split(',').map((part) => {
          const [col, dir] = part.trim().split('.')
          return { col, desc: dir === 'desc' }
        })
        for (const s of specs) {
          if (!spec.columns.includes(s.col)) {
            return pgError(res, 400, '42703', `column ${table}.${s.col} does not exist`)
          }
        }
        projected.sort((a, b) => {
          for (const s of specs) {
            const av = a[s.col]
            const bv = b[s.col]
            if (av === bv) continue
            if (av === null || av === undefined) return 1
            if (bv === null || bv === undefined) return -1
            const cmp =
              typeof av === 'number' && typeof bv === 'number'
                ? av - bv
                : String(av).localeCompare(String(bv))
            if (cmp !== 0) return s.desc ? -cmp : cmp
          }
          return 0
        })
      }

      const totalCount = projected.length

      // Range / offset + limit
      const rangeHeader = req.headers.range
      const offsetParam = url.searchParams.get('offset')
      const limitParam = url.searchParams.get('limit')
      let start = 0
      let end = projected.length - 1
      if (rangeHeader) {
        const [s, e] = rangeHeader.replace(/^items=/, '').split('-').map((n) => parseInt(n, 10))
        if (!Number.isNaN(s)) start = s
        if (!Number.isNaN(e)) end = e
        projected = projected.slice(start, end + 1)
      } else if (offsetParam || limitParam) {
        const off = offsetParam ? parseInt(offsetParam, 10) : 0
        const lim = limitParam ? parseInt(limitParam, 10) : projected.length
        start = Number.isNaN(off) ? 0 : off
        projected = projected.slice(start, Number.isNaN(lim) ? undefined : start + lim)
      }

      const headers = { 'Content-Type': 'application/json' }
      if (wantCount) {
        headers['Content-Range'] =
          projected.length > 0
            ? `${start}-${start + projected.length - 1}/${totalCount}`
            : `*/${totalCount}`
      }

      if (req.method === 'HEAD') {
        res.writeHead(200, headers)
        return res.end()
      }

      if (wantSingle) {
        if (projected.length === 0) {
          return pgError(res, 406, 'PGRST116', 'JSON object requested, multiple (or no) rows returned')
        }
        res.writeHead(200, headers)
        return res.end(JSON.stringify(projected[0]))
      }

      res.writeHead(200, headers)
      return res.end(JSON.stringify(projected))
    }

    let raw = ''
    for await (const c of req) raw += c
    let body = raw ? JSON.parse(raw) : null

    if (req.method === 'POST') {
      const colErr = validateSelectCols(table, parsedSelect)
      if (colErr) return pgError(res, 400, '42703', colErr)

      const records = Array.isArray(body) ? body : [body]
      const inserted = []
      const onConflictCol = url.searchParams.get('on_conflict')

      for (const rec of records) {
        if (isUpsert && onConflictCol && rec[onConflictCol] !== undefined) {
          const existing = db[table].find((r) => r[onConflictCol] === rec[onConflictCol])
          if (existing) {
            const candidate = { ...existing, ...rec }
            const err = validateRow(table, candidate, existing.id)
            if (err) return pgError(res, err.status, err.code, err.message)
            Object.assign(existing, candidate)
            inserted.push(projectRow(table, existing, parsedSelect))
            continue
          }
        }

        const row = { ...spec.defaults(), ...rec }
        // Clean out explicit undefined keys
        for (const k of Object.keys(row)) {
          if (row[k] === undefined) delete row[k]
        }
        const err = validateRow(table, row)
        if (err) return pgError(res, err.status, err.code, err.message)
        db[table].push(row)
        inserted.push(projectRow(table, row, parsedSelect))
      }

      if (wantSingle) {
        res.writeHead(201, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify(inserted[0]))
      }
      res.writeHead(201, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify(inserted))
    }

    if (req.method === 'PATCH') {
      const colErr = validateSelectCols(table, parsedSelect)
      if (colErr) return pgError(res, 400, '42703', colErr)

      const filtered = filterRows(table, db[table], url.searchParams)
      if (filtered.error) return pgError(res, 400, '42703', filtered.error)

      const patch = {}
      for (const [k, v] of Object.entries(body || {})) {
        if (v !== undefined) patch[k] = v
      }

      const updated = []
      for (const row of filtered.rows) {
        const candidate = { ...row, ...patch }
        const err = validateRow(table, candidate, row.id)
        if (err) return pgError(res, err.status, err.code, err.message)
        Object.assign(row, candidate)
        updated.push(projectRow(table, row, parsedSelect))
      }

      if (wantSingle) {
        if (updated.length === 0) {
          return pgError(res, 406, 'PGRST116', 'JSON object requested, multiple (or no) rows returned')
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify(updated[0]))
      }

      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify(updated))
    }

    if (req.method === 'DELETE') {
      const filtered = filterRows(table, db[table], url.searchParams)
      if (filtered.error) return pgError(res, 400, '42703', filtered.error)

      const toDelete = new Set(filtered.rows.map((r) => r.id))
      // Basic FK ON DELETE RESTRICT check for products referenced by order_items
      if (table === 'products') {
        for (const pid of toDelete) {
          if (db.order_items.some((oi) => oi.product_id === pid)) {
            return pgError(res, 409, '23503', 'update or delete on table "products" violates foreign key constraint on order_items')
          }
        }
      }
      // Basic cascade for orders -> order_items, products -> product_images
      if (table === 'orders') {
        db.order_items = db.order_items.filter((oi) => !toDelete.has(oi.order_id))
      }
      if (table === 'products') {
        db.product_images = db.product_images.filter((pi) => !toDelete.has(pi.product_id))
      }

      db[table] = db[table].filter((r) => !toDelete.has(r.id))
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify([]))
    }

    res.writeHead(405, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({ message: 'Method not allowed' }))
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  const url = `http://127.0.0.1:${port}`

  return {
    url,
    db,
    storage,
    reset() {
      for (const table of Object.keys(SCHEMA)) db[table] = []
      storage.clear()
    },
    async close() {
      await new Promise((resolve) => server.close(resolve))
    },
  }
}
