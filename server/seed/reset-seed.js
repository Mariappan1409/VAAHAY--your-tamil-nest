/**
 * VAAHAY Reset Seed
 *
 * Deletes all seed-created data in reverse foreign-key dependency order,
 * then re-seeds the database with fresh demo data.
 *
 * Handles errors gracefully — if a table doesn't exist, warns and continues.
 *
 * Usage: node seed/reset-seed.js
 */

import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

import { createClient } from '@supabase/supabase-js'
import { seed } from './seed.js'

// ──────────────────────────────────────────────────────────────
// Supabase Admin Client Setup
// ──────────────────────────────────────────────────────────────

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
 console.error('[RESET] ERROR: SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env')
 process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
 auth: {
 autoRefreshToken: false,
 persistSession: false,
 },
})

// ──────────────────────────────────────────────────────────────
// Delete helper — tries DELETE via Supabase client
// ──────────────────────────────────────────────────────────────

async function safeDelete(table) {
 try {
 const { error } = await supabase.from(table).delete().neq('id', '00000000-0000-0000-0000-000000000000')
 if (error) {
 // If table doesn't exist, warn but continue
 if (error.message?.includes('does not exist') || error.code === '42P01') {
 console.warn(` ⚠ Table "${table}" does not exist, skipping`)
 return false
 }
 throw error
 }
 console.log(` ✓ Cleared table: ${table}`)
 return true
 } catch (err) {
 console.error(` ✗ Error clearing ${table}:`, err.message)
 return false
 }
}

async function deleteAllTables() {
 console.log('\n🗑️ Deleting all seed data (reverse FK order)...')
 console.log('─'.repeat(50))

 // Delete in reverse FK dependency order:
 // Leaf tables (no dependents) first, then parent tables.
 const tables = [
 // Leaf tables — depend on orders, products, vendors, profiles
 'notifications',
 'vendor_ledger',
 'inventory_transactions',
 'reviews',
 'commissions',
 'payments',
 'order_items',
 'coupon_usages',
 'payouts',
 // Mid-level tables
 'orders',
 'banners',
 'coupons',
 'addresses',
 'cart_items',
 'wishlist_items',
 // Product-related
 'product_variants',
 'product_images',
 'products',
 // Vendor-related
 'vendor_documents',
 'vendors',
 // Reference tables
 'categories',
 // Auth-linked
 'profiles',
 // Settings (singleton, delete last before auth)
 'settings',
 ]

 for (const table of tables) {
 await safeDelete(table)
 }
}

async function deleteAuthUsers() {
 console.log('\n🔑 Deleting Supabase Auth users...')
 console.log('─'.repeat(50))

 try {
 const resp = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?per_page=1000`, {
 headers: {
 apikey: SUPABASE_SECRET_KEY,
 Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
 },
 })

 if (!resp.ok) {
 console.warn(` ⚠ Could not list auth users (HTTP ${resp.status}), skipping`)
 return
 }

 const data = await resp.json()
 const users = data.users || []
 console.log(` → Found ${users.length} auth users`)

 for (const user of users) {
 try {
 const delResp = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${user.id}`, {
 method: 'DELETE',
 headers: {
 apikey: SUPABASE_SECRET_KEY,
 Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
 },
 })
 if (delResp.ok || delResp.status === 404) {
 console.log(` ~ Deleted auth user: ${user.email}`)
 } else {
 console.warn(` ⚠ Could not delete ${user.email}: HTTP ${delResp.status}`)
 }
 } catch (err) {
 console.warn(` ⚠ Error deleting ${user.email}:`, err.message)
 }
 }
 } catch (err) {
 console.warn(' ⚠ Error listing auth users:', err.message)
 }
}

// ──────────────────────────────────────────────────────────────
// Main
// ──────────────────────────────────────────────────────────────

async function main() {
 if (process.env.VAAHAY_RESET_ALL_DATA !== 'I_UNDERSTAND_THIS_DELETES_EVERY_ROW') {
 console.error('[seed:reset] Refused. This command deletes every business row, not only demo records.')
 console.error('Use npm run seed:clean to remove identified demo records.')
 process.exit(1)
 }
 if (process.env.NODE_ENV === 'production' || process.env.VAAHAY_ALLOW_DEMO !== '1') {
 console.error('[seed:reset] Refused in production or without VAAHAY_ALLOW_DEMO=1.')
 process.exit(1)
 }

 const startTime = Date.now()
 console.log('\n🔄 VAAHAY Database Reset & Seed')
 console.log('═'.repeat(50))

 // Step 1: Delete all table data
 await deleteAllTables()

 // Step 2: Delete auth users (after profile FK constraints are cleared)
 await deleteAuthUsers()

 console.log('─'.repeat(50))

 // Step 3: Re-seed everything fresh
 await seed()

 const elapsed = ((Date.now() - startTime) / 1000).toFixed(1)
 console.log(`\n⏱️ Reset + seed completed in ${elapsed}s\n`)
}

main().catch((err) => {
 console.error('[RESET] Fatal error:', err)
 process.exit(1)
})
