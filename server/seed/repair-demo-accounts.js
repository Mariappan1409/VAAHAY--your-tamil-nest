/**
 * Repair demo auth ↔ profile ↔ vendor links without wiping marketplace data.
 *
 * Run: node server/seed/repair-demo-accounts.js
 */

import '../config/loadEnv.js'
import { createClient } from '@supabase/supabase-js'
import { assertDemoScriptAllowed } from './demo-guard.js'

assertDemoScriptAllowed('seed:repair-demo')

const url = process.env.SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY

if (!url || !secret) {
  console.error('[repair] SUPABASE_URL and SUPABASE_SECRET_KEY required')
  process.exit(1)
}

const supabase = createClient(url, secret, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const DEMOS = [
  {
    email: 'admin@vaahay.com',
    password: 'Admin@123',
    full_name: 'Super Admin',
    role: 'super_admin',
  },
  {
    email: 'aanya@vaahay.com',
    password: 'Customer@123',
    full_name: 'Aanya Raman',
    role: 'customer',
    phone: '+1 555 0100',
  },
  {
    email: 'seller@vaahay.com',
    password: 'Seller@123',
    full_name: 'Nilgiri Botanics',
    role: 'vendor',
  },
]

async function findAuthUser(email) {
  const { data, error } = await supabase.auth.admin.listUsers({ perPage: 200 })
  if (error) throw error
  return (data?.users || []).find((u) => u.email?.toLowerCase() === email.toLowerCase()) || null
}

async function ensureAuthUser(demo) {
  let user = await findAuthUser(demo.email)
  if (user) {
    // Keep password in sync for demo
    await supabase.auth.admin.updateUserById(user.id, {
      password: demo.password,
      email_confirm: true,
      user_metadata: { full_name: demo.full_name, role: demo.role },
    })
    console.log(` ✓ Auth exists: ${demo.email}`)
    return user
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email: demo.email,
    password: demo.password,
    email_confirm: true,
    user_metadata: { full_name: demo.full_name, role: demo.role },
  })
  if (error) throw error
  console.log(` ✓ Auth created: ${demo.email}`)
  return data.user
}

async function ensureProfile(authUser, demo) {
  const { data: existing } = await supabase
    .from('profiles')
    .select('*')
    .eq('auth_user_id', authUser.id)
    .maybeSingle()

  if (existing) {
    const { data, error } = await supabase
      .from('profiles')
      .update({
        full_name: demo.full_name,
        role: demo.role,
        phone: demo.phone || existing.phone || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single()
    if (error) throw error
    console.log(` ✓ Profile updated: ${demo.email} → ${data.role}`)
    return data
  }

  const { data, error } = await supabase
    .from('profiles')
    .insert({
      auth_user_id: authUser.id,
      full_name: demo.full_name,
      phone: demo.phone || null,
      role: demo.role,
    })
    .select()
    .single()

  if (error) throw error
  console.log(` ✓ Profile created: ${demo.email} → ${data.role}`)
  return data
}

async function ensureSellerVendor(sellerProfile) {
  // Prefer re-linking existing Nilgiri Botanics store (products already point here)
  const { data: nilgiri } = await supabase
    .from('vendors')
    .select('*')
    .eq('store_slug', 'nilgiri-botanics')
    .maybeSingle()

  if (nilgiri) {
    const { data, error } = await supabase
      .from('vendors')
      .update({
        profile_id: sellerProfile.id,
        status: 'APPROVED',
        store_name: 'Nilgiri Botanics',
        commission_rate: 10,
        updated_at: new Date().toISOString(),
      })
      .eq('id', nilgiri.id)
      .select()
      .single()
    if (error) throw error
    console.log(` ✓ Vendor linked to seller@vaahay.com: ${data.id}`)
    return data
  }

  const { data: byProfile } = await supabase
    .from('vendors')
    .select('*')
    .eq('profile_id', sellerProfile.id)
    .maybeSingle()

  if (byProfile) {
    const { data, error } = await supabase
      .from('vendors')
      .update({ status: 'APPROVED', commission_rate: 10 })
      .eq('id', byProfile.id)
      .select()
      .single()
    if (error) throw error
    console.log(` ✓ Vendor already on seller profile: ${data.id}`)
    return data
  }

  const { data, error } = await supabase
    .from('vendors')
    .insert({
      profile_id: sellerProfile.id,
      store_name: 'Nilgiri Botanics',
      store_slug: 'nilgiri-botanics',
      description: 'Premium herbal wellness products from the Nilgiri hills.',
      country: 'India',
      state: 'Tamil Nadu',
      city: 'Coonoor',
      status: 'APPROVED',
      commission_rate: 10,
    })
    .select()
    .single()

  if (error) throw error
  console.log(` ✓ Vendor created for seller: ${data.id}`)
  return data
}

async function main() {
  console.log('\n[repair] Fixing demo account links…\n')
  let sellerProfile = null

  for (const demo of DEMOS) {
    const authUser = await ensureAuthUser(demo)
    const profile = await ensureProfile(authUser, demo)
    if (demo.email === 'seller@vaahay.com') sellerProfile = profile
  }

  if (sellerProfile) {
    await ensureSellerVendor(sellerProfile)
  }

  console.log('\n[repair] Done. Demo logins:')
  console.log('  admin@vaahay.com / Admin@123')
  console.log('  seller@vaahay.com / Seller@123')
  console.log('  aanya@vaahay.com / Customer@123\n')
}

main().catch((err) => {
  console.error('[repair] Failed:', err.message || err)
  process.exit(1)
})
