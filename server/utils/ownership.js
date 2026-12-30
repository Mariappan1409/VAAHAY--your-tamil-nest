/**
 * Product / order-item ownership helpers.
 *
 * Schema: products.vendor_id is NOT NULL. Platform (VAAHAY) products are owned by
 * the "vaahay-official" store and/or any vendor whose profile role is super_admin.
 */

import { supabase } from '../config/supabase.js'

const PLATFORM_SLUG = 'vaahay-official'

let cachedPlatformIds = null
let cacheAt = 0
const CACHE_MS = 60_000

export function clearPlatformVendorCache() {
  cachedPlatformIds = null
  cacheAt = 0
}

export async function getPlatformVendorIds() {
  const now = Date.now()
  if (cachedPlatformIds && now - cacheAt < CACHE_MS) return cachedPlatformIds

  const ids = new Set()

  const { data: bySlug } = await supabase
    .from('vendors')
    .select('id')
    .eq('store_slug', PLATFORM_SLUG)

  for (const row of bySlug || []) ids.add(row.id)

  const { data: adminProfiles } = await supabase
    .from('profiles')
    .select('id')
    .eq('role', 'super_admin')

  const adminIds = (adminProfiles || []).map((p) => p.id)
  if (adminIds.length) {
    const { data: adminVendors } = await supabase
      .from('vendors')
      .select('id')
      .in('profile_id', adminIds)
    for (const row of adminVendors || []) ids.add(row.id)
  }

  cachedPlatformIds = ids
  cacheAt = now
  return ids
}

export async function isPlatformVendorId(vendorId) {
  if (!vendorId) return false
  const ids = await getPlatformVendorIds()
  return ids.has(vendorId)
}

export async function ensurePlatformVendorId() {
  const { data: platform } = await supabase
    .from('vendors')
    .select('id')
    .eq('store_slug', PLATFORM_SLUG)
    .maybeSingle()

  if (platform?.id) {
    cachedPlatformIds = null
    return platform.id
  }

  const { data: adminProfile } = await supabase
    .from('profiles')
    .select('id')
    .eq('role', 'super_admin')
    .limit(1)
    .maybeSingle()

  if (!adminProfile) return null

  const { data: existing } = await supabase
    .from('vendors')
    .select('id')
    .eq('profile_id', adminProfile.id)
    .maybeSingle()

  if (existing?.id) {
    // Prefer renaming/slugging if missing official slug — leave as-is, treat as platform via admin profile
    cachedPlatformIds = null
    return existing.id
  }

  const { data: created, error } = await supabase
    .from('vendors')
    .insert({
      profile_id: adminProfile.id,
      store_name: 'VAAHAY Official',
      store_slug: PLATFORM_SLUG,
      description: 'Platform-owned products managed by Super Admin',
      country: 'India',
      status: 'APPROVED',
      commission_rate: 0,
    })
    .select('id')
    .single()

  cachedPlatformIds = null
  if (error || !created) {
    console.error('[ownership] ensurePlatformVendorId', error?.message)
    return null
  }
  return created.id
}

const STATUS_RANK = {
  CANCELLED: 0,
  PLACED: 1,
  CONFIRMED: 2,
  PROCESSING: 3,
  PACKED: 4,
  SHIPPED: 5,
  DELIVERED: 6,
  RETURN_REQUESTED: 5,
  RETURNED: 6,
  REFUNDED: 6,
}

export const ITEM_STATUSES = [
  'PLACED',
  'CONFIRMED',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'RETURN_REQUESTED',
  'RETURNED',
  'REFUNDED',
]

export const ITEM_TRANSITIONS = {
  PLACED: ['CONFIRMED', 'CANCELLED', 'PROCESSING'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['PACKED', 'CANCELLED'],
  PACKED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'RETURN_REQUESTED'],
  DELIVERED: ['RETURN_REQUESTED', 'RETURNED', 'REFUNDED'],
  RETURN_REQUESTED: ['RETURNED', 'PROCESSING'],
}

export function rollupOrderStatus(itemStatuses) {
  const list = (itemStatuses || []).filter(Boolean)
  if (!list.length) return 'PLACED'
  const active = list.filter((s) => s !== 'CANCELLED')
  if (!active.length) return 'CANCELLED'
  if (active.every((s) => s === 'DELIVERED')) return 'DELIVERED'
  return active.reduce((min, s) =>
    (STATUS_RANK[s] ?? 99) < (STATUS_RANK[min] ?? 99) ? s : min,
  )
}

/**
 * Can the authenticated user process (update status of) this order item?
 */
export async function canProcessOrderItem(user, itemVendorId) {
  if (!user || !itemVendorId) return false
  if (user.role === 'vendor') {
    const { data: vendor } = await supabase
      .from('vendors')
      .select('id, status')
      .eq('profile_id', user.profileId)
      .maybeSingle()
    return Boolean(vendor && vendor.status === 'APPROVED' && vendor.id === itemVendorId)
  }
  if (user.role === 'super_admin') {
    return isPlatformVendorId(itemVendorId)
  }
  return false
}

export async function enrichOrderItemsForUser(user, items) {
  const platformIds = await getPlatformVendorIds()
  let vendorId = null
  if (user?.role === 'vendor') {
    const { data: vendor } = await supabase
      .from('vendors')
      .select('id, status')
      .eq('profile_id', user.profileId)
      .maybeSingle()
    vendorId = vendor?.status === 'APPROVED' ? vendor.id : null
  }

  return (items || []).map((item) => {
    const isPlatform = platformIds.has(item.vendor_id)
    let canProcess = false
    if (user?.role === 'super_admin') canProcess = isPlatform
    else if (user?.role === 'vendor') canProcess = vendorId === item.vendor_id

    return {
      ...item,
      is_platform_owned: isPlatform,
      owner_type: isPlatform ? 'vaahay' : 'vendor',
      can_process: canProcess,
      status: item.status || 'PLACED',
    }
  })
}

export async function fetchOrderItems(orderIds, { vendorId = null, withStatus = true } = {}) {
  if (!orderIds?.length) return []
  const colsWithStatus = `
    id, order_id, product_id, vendor_id, product_name, product_image,
    quantity, unit_price, subtotal, status,
    vendors ( id, store_name )
  `
  const colsWithout = `
    id, order_id, product_id, vendor_id, product_name, product_image,
    quantity, unit_price, subtotal,
    vendors ( id, store_name )
  `
  let query = supabase
    .from('order_items')
    .select(withStatus ? colsWithStatus : colsWithout)
    .in('order_id', orderIds)
  if (vendorId) query = query.eq('vendor_id', vendorId)

  const { data, error } = await query
  if (error?.message?.includes('status') && withStatus) {
    return fetchOrderItems(orderIds, { vendorId, withStatus: false })
  }
  if (error) throw error
  return (data || []).map((row) => ({ ...row, status: row.status || 'PLACED' }))
}
