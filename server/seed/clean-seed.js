/**
 * VAAHAY Safe Seed Cleanup
 *
 * Removes ONLY products (and their dependent rows) that were created by the
 * seed script, identified by the canonical SEED_PRODUCT_SKUS list.
 *
 * Does NOT:
 * - DROP tables / schema
 * - DELETE FROM products (blanket)
 * - Delete vendors, profiles, categories, real products, real customers
 * - Touch Supabase Storage buckets
 *
 * Usage: npm run seed:clean
 */

import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import { createClient } from '@supabase/supabase-js'
import { SEED_PRODUCT_SKUS } from './seed-product-skus.js'
import { assertDemoScriptAllowed } from './demo-guard.js'

const DEMO_BANNER_TITLES = [
  'Tamil Heritage Sale',
  'Wellness Festival',
  'New Vendors Welcome',
]

const DEMO_STORE_SLUGS = [
  'nilgiri-botanics',
  'kaveri-looms',
  'dakshin-spices',
  'eco-chettinad',
  'tamil-heritage-crafts',
]

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error('[seed:clean] ERROR: SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

async function deleteWhereIn(table, column, ids, label) {
  if (!ids.length) return 0
  const chunkSize = 100
  let total = 0
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize)
    const { error, count } = await supabase
      .from(table)
      .delete({ count: 'exact' })
      .in(column, chunk)
    if (error) {
      if (error.message?.includes('does not exist') || error.code === '42P01') {
        console.warn(`  ⚠ Table "${table}" missing — skipped`)
        return total
      }
      throw error
    }
    total += count ?? chunk.length
  }
  console.log(`  ✓ ${label}: removed up to ${total} row(s) from ${table}`)
  return total
}

async function removeDemoBannersAndEmptyStores() {
  const { data: banners, error: bannerError } = await supabase
    .from('banners')
    .select('id, title')
    .in('title', DEMO_BANNER_TITLES)

  if (bannerError) {
    console.warn(`  ⚠ Banners: ${bannerError.message}`)
  } else if (banners?.length) {
    await deleteWhereIn('banners', 'id', banners.map((b) => b.id), 'demo banners')
  } else {
    console.log('  ✓ No seeded banners matched')
  }

  const { data: stores, error: storeError } = await supabase
    .from('vendors')
    .select('id, store_slug, store_name')
    .in('store_slug', DEMO_STORE_SLUGS)

  if (storeError) {
    console.warn(`  ⚠ Demo stores: ${storeError.message}`)
    return
  }

  for (const store of stores || []) {
    const { count } = await supabase
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('vendor_id', store.id)

    if (count > 0) {
      console.log(`  • Kept ${store.store_slug} — ${count} product(s) are not part of the seed list`)
      continue
    }

    await deleteWhereIn('vendors', 'id', [store.id], `empty demo store ${store.store_slug}`)
  }
}

async function main() {
  assertDemoScriptAllowed('seed:clean')
  console.log('\n🧹 VAAHAY seed:clean — identified demo records only')
  console.log('═'.repeat(50))
  console.log(`Matching SKUs: ${SEED_PRODUCT_SKUS.length}`)

  const { data: products, error } = await supabase
    .from('products')
    .select('id, sku, name')
    .in('sku', SEED_PRODUCT_SKUS)

  if (error) {
    console.error('[seed:clean] Failed to list seeded products:', error.message)
    process.exit(1)
  }

  const seeded = products || []
  if (seeded.length === 0) {
    console.log('\nNo seeded products found (already clean or never seeded).')
    await removeDemoBannersAndEmptyStores()
    console.log('Real products, profiles, and schema were left untouched.\n')
    return
  }

  console.log(`\nFound ${seeded.length} seeded product(s):`)
  for (const p of seeded) {
    console.log(`  • ${p.sku} — ${p.name}`)
  }

  const productIds = seeded.map((p) => p.id)

  // Dependent rows that reference products (FK-safe order)
  const { data: orderItemRows } = await supabase
    .from('order_items')
    .select('id, order_id')
    .in('product_id', productIds)

  const orderItemIds = (orderItemRows || []).map((r) => r.id)
  const affectedOrderIds = [...new Set((orderItemRows || []).map((r) => r.order_id).filter(Boolean))]

  console.log('\nDeleting dependent demo rows…')

  if (orderItemIds.length) {
    await deleteWhereIn('commissions', 'order_item_id', orderItemIds, 'commissions')
    await deleteWhereIn('vendor_ledger', 'reference_id', orderItemIds, 'vendor_ledger (order_item refs)')
  }

  await deleteWhereIn('reviews', 'product_id', productIds, 'reviews')
  await deleteWhereIn('inventory_transactions', 'product_id', productIds, 'inventory_transactions')
  await deleteWhereIn('wishlist_items', 'product_id', productIds, 'wishlist_items')
  await deleteWhereIn('cart_items', 'product_id', productIds, 'cart_items')
  await deleteWhereIn('order_items', 'product_id', productIds, 'order_items')
  await deleteWhereIn('product_variants', 'product_id', productIds, 'product_variants')
  await deleteWhereIn('product_images', 'product_id', productIds, 'product_images')
  await deleteWhereIn('products', 'id', productIds, 'products')

  // Remove orphaned orders that no longer have any items (seed-only carts of orders)
  if (affectedOrderIds.length) {
    const emptyOrderIds = []
    for (const orderId of affectedOrderIds) {
      const { data: remaining } = await supabase
        .from('order_items')
        .select('id')
        .eq('order_id', orderId)
        .limit(1)
      if (!remaining?.length) emptyOrderIds.push(orderId)
    }

    if (emptyOrderIds.length) {
      await deleteWhereIn('payments', 'order_id', emptyOrderIds, 'payments (orphaned seed orders)')
      for (const orderId of emptyOrderIds) {
        await supabase.from('notifications').delete().contains('data', { order_id: orderId })
      }
      console.log(`  ✓ notifications: cleared refs for ${emptyOrderIds.length} orphaned order(s)`)
      await deleteWhereIn('orders', 'id', emptyOrderIds, 'orders (orphaned after item removal)')
    }
  }

  await removeDemoBannersAndEmptyStores()

  console.log('\n─'.repeat(25))
  console.log('✅ Identified demo products, banners, and empty demo stores were removed.')
  console.log('   Profiles, categories, schema, and any product outside the seed SKU list were preserved.')
  console.log('   Demo login accounts are not deleted here. Remove them in Supabase Auth if you no longer need them.\n')
}

main().catch((err) => {
  console.error('[seed:clean] Fatal:', err)
  process.exit(1)
})
