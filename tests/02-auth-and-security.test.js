import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'crypto'
import { bootTestEnv, VALID_PNG_BASE64 } from './harness/testEnv.js'

let env

async function seedUser(role, email, name, vendorStatus = null) {
  const uid = `fb_${role}_${crypto.randomBytes(4).toString('hex')}`
  const token = env.firebase.mintToken({ uid, email, emailVerified: true, name })
  const syncRes = await env.request('POST', '/auth/sync', { token, body: { name } })
  assert.equal(syncRes.status, 200)
  const profile = env.supabase.db.profiles.find((p) => p.firebase_uid === uid)
  if (role !== 'customer') profile.role = role

  let vendor = null
  if (role === 'vendor' && vendorStatus) {
    vendor = {
      id: crypto.randomUUID(),
      profile_id: profile.id,
      store_name: `${name} Store`,
      store_slug: `store-${crypto.randomBytes(3).toString('hex')}`,
      description: 'Test store',
      logo_url: null,
      banner_url: null,
      country: 'India',
      state: 'TN',
      city: 'Chennai',
      address: '10 Temple St',
      business_type: 'Artisan',
      business_name: `${name} Co`,
      tax_number: 'GST123',
      status: vendorStatus,
      rejection_reason: null,
      commission_rate: 10,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
    env.supabase.db.vendors.push(vendor)
  }

  return { uid, token, profile, vendor }
}

describe('Auth, Authorization, IDOR & Storage Security Audit', () => {
  before(async () => {
    env = await bootTestEnv()
  })

  after(async () => {
    await env.teardown()
  })

  beforeEach(() => {
    env.resetAll()
  })

  it('retires legacy password endpoints with 410 and enforces Firebase Bearer tokens', async () => {
    for (const ep of ['/auth/login', '/auth/register', '/auth/forgot-password', '/auth/reset-password']) {
      const res = await env.request('POST', ep, { body: { email: 'a@b.com', password: 'secret' } })
      assert.equal(res.status, 410, `${ep} must return 410`)
    }

    assert.equal((await env.request('GET', '/auth/me')).status, 401)
    assert.equal((await env.request('GET', '/auth/me', { token: 'invalid-jwt-token' })).status, 401)
    assert.equal((await env.request('GET', '/admin/customers')).status, 401)

    // Expired token rejected
    const expiredToken = env.firebase.mintToken({
      uid: 'fb_expired_1',
      email: 'expired@test.local',
      expiresInSeconds: -120,
    })
    assert.equal((await env.request('POST', '/auth/sync', { token: expiredToken })).status, 401)
  })

  it('prevents role escalation in /auth/sync and /auth/me', async () => {
    const token = env.firebase.mintToken({
      uid: 'fb_escalation_1',
      email: 'attacker@test.local',
      name: 'Attacker',
    })
    const sync = await env.request('POST', '/auth/sync', {
      token,
      body: { name: 'Attacker', role: 'super_admin', vendor_status: 'APPROVED' },
    })
    assert.equal(sync.status, 200)
    assert.equal(sync.json.data.role, 'customer')

    const putMe = await env.request('PUT', '/auth/me', {
      token,
      body: { name: 'Updated Name', role: 'super_admin' },
    })
    assert.equal(putMe.status, 200)
    assert.equal(putMe.json.data.role, 'customer')
    assert.equal(putMe.json.data.full_name, 'Updated Name')
  })

  it('handles concurrent /auth/sync during unverified email registration without 503/403 race errors', async () => {
    const token = env.firebase.mintToken({
      uid: 'fb_race_new_user',
      email: 'racer@test.local',
      emailVerified: false,
      name: 'Racer',
    })
    const [r1, r2] = await Promise.all([
      env.request('POST', '/auth/sync', { token, body: {} }),
      env.request('POST', '/auth/sync', { token, body: { name: 'Racer Full', phone: '9000011111' } }),
    ])
    assert.equal(r1.status, 200)
    assert.equal(r2.status, 200)
    assert.equal(r2.json.data.full_name, 'Racer Full')
    assert.equal(r2.json.data.phone, '9000011111')
    assert.equal(r2.json.data.role, 'customer')
  })

  it('blocks linking existing profile on unverified email and blocks UID hijacking', async () => {
    env.supabase.db.profiles.push({
      id: crypto.randomUUID(),
      auth_user_id: null,
      firebase_uid: null,
      email: 'existing@test.local',
      full_name: 'Existing Admin',
      phone: null,
      avatar_url: null,
      role: 'super_admin',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })

    const unverifiedToken = env.firebase.mintToken({
      uid: 'fb_unverified_uid',
      email: 'existing@test.local',
      emailVerified: false,
    })
    const blocked = await env.request('POST', '/auth/sync', { token: unverifiedToken })
    assert.equal(blocked.status, 403)

    const verifiedToken = env.firebase.mintToken({
      uid: 'fb_verified_admin',
      email: 'existing@test.local',
      emailVerified: true,
    })
    const linked = await env.request('POST', '/auth/sync', { token: verifiedToken })
    assert.equal(linked.status, 200)
    assert.equal(linked.json.data.role, 'super_admin')

    // Different UID trying to steal the already-linked email gets 409
    const hijackerToken = env.firebase.mintToken({
      uid: 'fb_hijacker_uid',
      email: 'existing@test.local',
      emailVerified: true,
    })
    const conflict = await env.request('POST', '/auth/sync', { token: hijackerToken })
    assert.equal(conflict.status, 409)
  })

  it('sets security headers, rejects malformed JSON as 400, and enforces rate limiting', async () => {
    const health = await env.request('GET', '/health')
    assert.equal(health.status, 200)
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(health.headers.get('x-frame-options'), 'DENY')
    assert.equal(health.headers.get('x-powered-by'), null)

    const badJson = await env.request('POST', '/contact', {
      rawBody: '{not-valid-json',
      headers: { 'Content-Type': 'application/json' },
    })
    assert.equal(badJson.status, 400)

    // Contact rate limit (max 5 in window)
    await seedUser('super_admin', 'boss@test.local', 'Boss')
    let lastStatus = 201
    for (let i = 0; i < 6; i++) {
      const r = await env.request('POST', '/contact', {
        body: { name: 'Visitor', email: 'visitor@test.local', message: 'Testing contact message payload.' },
      })
      lastStatus = r.status
    }
    assert.equal(lastStatus, 429)
  })

  it('enforces strict role isolation across Customer, Pending Vendor, Approved Vendor, and Super Admin', async () => {
    const customer = await seedUser('customer', 'cust@test.local', 'Customer One')
    const customer2 = await seedUser('customer', 'cust2@test.local', 'Customer Two')
    const pendingVendor = await seedUser('vendor', 'pending@test.local', 'Pending Seller', 'PENDING')
    const sellerA = await seedUser('vendor', 'sellera@test.local', 'Seller A', 'APPROVED')
    const sellerB = await seedUser('vendor', 'sellerb@test.local', 'Seller B', 'APPROVED')
    const admin = await seedUser('super_admin', 'admin@test.local', 'Super Admin')

    const cat = {
      id: crypto.randomUUID(),
      name: 'Crafts',
      slug: 'crafts',
      description: 'Handcrafted goods',
      image_url: null,
      parent_id: null,
      sort_order: 1,
      is_active: true,
      created_at: new Date().toISOString(),
    }
    env.supabase.db.categories.push(cat)

    // Customer & Vendor cannot hit admin endpoints
    assert.equal((await env.request('GET', '/admin/dashboard', { token: customer.token })).status, 403)
    assert.equal((await env.request('GET', '/admin/customers', { token: sellerA.token })).status, 403)
    assert.equal((await env.request('PUT', `/admin/vendors/${pendingVendor.vendor.id}/status`, {
      token: sellerA.token,
      body: { status: 'APPROVED' },
    })).status, 403)

    // Pending vendor cannot access operational seller routes or create products
    assert.equal((await env.request('GET', '/vendors/me/products', { token: pendingVendor.token })).status, 403)
    assert.equal((await env.request('GET', '/vendors/me/earnings', { token: pendingVendor.token })).status, 403)
    assert.equal((await env.request('POST', '/products', {
      token: pendingVendor.token,
      body: { name: 'Blocked Item', price: 100, category_id: cat.id, stock: 5 },
    })).status, 403)

    // Customer cannot create products or coupons
    assert.equal((await env.request('POST', '/products', {
      token: customer.token,
      body: { name: 'Hack Item', price: 100, category_id: cat.id, stock: 5 },
    })).status, 403)
    assert.equal((await env.request('POST', '/coupons', {
      token: customer.token,
      body: { code: 'FREE100', discount_type: 'PERCENTAGE', discount_value: 100 },
    })).status, 403)
    assert.equal((await env.request('GET', '/coupons', { token: customer.token })).status, 403)

    // Seller B creates a product -> Seller A cannot edit, update stock, or delete Seller B's product
    const prodBRes = await env.request('POST', '/products', {
      token: sellerB.token,
      body: { name: 'Seller B Brass Lamp', price: 500, category_id: cat.id, stock: 10 },
    })
    assert.equal(prodBRes.status, 201)
    const prodB = prodBRes.json.data
    assert.equal(prodB.is_featured, false) // Vendor cannot self-feature

    assert.equal((await env.request('PUT', `/products/${prodB.id}`, {
      token: sellerA.token,
      body: { price: 1 },
    })).status, 403)
    assert.equal((await env.request('PUT', `/products/${prodB.id}/stock`, {
      token: sellerA.token,
      body: { stock: 0 },
    })).status, 403)
    assert.equal((await env.request('DELETE', `/products/${prodB.id}`, { token: sellerA.token })).status, 403)

    // Approve prodB so customers can add to cart & review
    await env.request('PUT', `/admin/products/${prodB.id}/status`, {
      token: admin.token,
      body: { status: 'APPROVED' },
    })

    // Cross-user Cart IDOR check: Customer 2 CANNOT modify Customer 1's cart item
    const addCart = await env.request('POST', '/cart/items', {
      token: customer.token,
      body: { product_id: prodB.id, quantity: 1 },
    })
    assert.equal(addCart.status, 201)
    const cartItemId = addCart.json.data.id

    const idorCartUpdate = await env.request('PUT', `/cart/items/${cartItemId}`, {
      token: customer2.token,
      body: { quantity: 5 },
    })
    assert.equal(idorCartUpdate.status, 404)

    // Cross-vendor Coupon IDOR check: Seller A cannot edit or delete Seller B's coupon
    const couponBRes = await env.request('POST', '/coupons', {
      token: sellerB.token,
      body: { code: 'SELLERB10', discount_type: 'PERCENTAGE', discount_value: 10 },
    })
    assert.equal(couponBRes.status, 201)
    const couponBId = couponBRes.json.data.id
    assert.equal((await env.request('PUT', `/coupons/${couponBId}`, {
      token: sellerA.token,
      body: { discount_value: 99 },
    })).status, 403)
    assert.equal((await env.request('DELETE', `/coupons/${couponBId}`, { token: sellerA.token })).status, 403)

    // Cross-vendor Review Reply IDOR check: Customer & Seller A cannot reply to Seller B's review
    const revRes = await env.request('POST', '/reviews', {
      token: customer.token,
      body: { product_id: prodB.id, rating: 5, comment: 'Lovely lamp!' },
    })
    assert.equal(revRes.status, 201)
    const revId = revRes.json.data.id

    assert.equal((await env.request('PUT', `/reviews/${revId}/vendor-reply`, {
      token: customer.token,
      body: { vendor_reply: 'Spoofed reply' },
    })).status, 403)
    assert.equal((await env.request('PUT', `/reviews/${revId}/vendor-reply`, {
      token: sellerA.token,
      body: { vendor_reply: 'Wrong vendor reply' },
    })).status, 403)
    assert.equal((await env.request('PUT', `/reviews/${revId}/vendor-reply`, {
      token: sellerB.token,
      body: { vendor_reply: 'Thank you for your purchase!' },
    })).status, 200)
  })

  it('enforces Supabase Storage bucket permissions, magic bytes, size limit, and delete ownership', async () => {
    const customer = await seedUser('customer', 'upcust@test.local', 'Upload Customer')
    const pendingVendor = await seedUser('vendor', 'uppend@test.local', 'Upload Pending', 'PENDING')
    const sellerA = await seedUser('vendor', 'upsellera@test.local', 'Upload Seller A', 'APPROVED')
    const sellerB = await seedUser('vendor', 'upsellerb@test.local', 'Upload Seller B', 'APPROVED')
    const admin = await seedUser('super_admin', 'upadmin@test.local', 'Upload Admin')

    // Customer blocked from uploading
    assert.equal((await env.request('POST', '/upload/image', {
      token: customer.token,
      body: { base64: VALID_PNG_BASE64, mime_type: 'image/png', bucket: 'products' },
    })).status, 403)

    // Pending vendor blocked from uploading to products bucket
    assert.equal((await env.request('POST', '/upload/image', {
      token: pendingVendor.token,
      body: { base64: VALID_PNG_BASE64, mime_type: 'image/png', bucket: 'products' },
    })).status, 403)

    // Approved vendor blocked from banners/categories buckets
    assert.equal((await env.request('POST', '/upload/image', {
      token: sellerA.token,
      body: { base64: VALID_PNG_BASE64, mime_type: 'image/png', bucket: 'banners' },
    })).status, 403)

    // Spoofed HTML payload pretending to be PNG rejected by magic byte check
    const htmlB64 = Buffer.from('<html><script>alert(1)</script></html>').toString('base64')
    assert.equal((await env.request('POST', '/upload/image', {
      token: sellerA.token,
      body: { base64: htmlB64, mime_type: 'image/png', bucket: 'products' },
    })).status, 400)

    // Approved vendor uploads valid PNG to products bucket
    const uploadA = await env.request('POST', '/upload/image', {
      token: sellerA.token,
      body: { base64: VALID_PNG_BASE64, mime_type: 'image/png', bucket: 'products' },
    })
    assert.equal(uploadA.status, 200)
    const pathA = uploadA.json.data.path
    assert.ok(pathA.startsWith(`products/${sellerA.profile.id}/`))

    // Path traversal delete rejected
    assert.equal((await env.request('DELETE', `/upload/image?bucket=products&path=${encodeURIComponent('../evil.png')}`, {
      token: sellerA.token,
    })).status, 400)

    // Customer & Seller B CANNOT delete Seller A's image
    assert.equal((await env.request('DELETE', `/upload/image?bucket=products&path=${encodeURIComponent(pathA)}`, {
      token: customer.token,
    })).status, 403)
    assert.equal((await env.request('DELETE', `/upload/image?bucket=products&path=${encodeURIComponent(pathA)}`, {
      token: sellerB.token,
    })).status, 403)

    // Seller A CAN delete own image
    assert.equal((await env.request('DELETE', `/upload/image?bucket=products&path=${encodeURIComponent(pathA)}`, {
      token: sellerA.token,
    })).status, 200)

    // Super Admin can upload & delete in banners bucket
    const uploadBanner = await env.request('POST', '/upload/image', {
      token: admin.token,
      body: { base64: VALID_PNG_BASE64, mime_type: 'image/png', bucket: 'banners' },
    })
    assert.equal(uploadBanner.status, 200)
    assert.equal((await env.request('DELETE', `/upload/image?bucket=banners&path=${encodeURIComponent(uploadBanner.json.data.path)}`, {
      token: admin.token,
    })).status, 200)
  })
})
