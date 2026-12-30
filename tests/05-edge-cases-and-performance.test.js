import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'crypto'
import { bootTestEnv } from './harness/testEnv.js'

let env

async function createActor(role, email, name) {
  const uid = `fb_${role}_${crypto.randomBytes(4).toString('hex')}`
  const token = env.firebase.mintToken({ uid, email, emailVerified: true, name })
  await env.request('POST', '/auth/sync', { token, body: { name } })
  const profile = env.supabase.db.profiles.find((p) => p.firebase_uid === uid)
  if (role !== 'customer') profile.role = role
  return { uid, token, profile }
}

describe('Edge Cases, Complete CRUD, Isolation & Scalability/Pagination', () => {
  before(async () => {
    env = await bootTestEnv()
  })

  after(async () => {
    await env.teardown()
  })

  beforeEach(() => {
    env.resetAll()
  })

  it('handles full vendor product lifecycle, stock OUT_OF_STOCK transitions, input validation, and store profile updates', async () => {
    const admin = await createActor('super_admin', 'adm@test.local', 'Admin')
    const seller = await createActor('customer', 'sel@test.local', 'Craft Maker')

    const cat = await env.request('POST', '/admin/categories', {
      token: admin.token,
      body: { name: 'Pottery', description: 'Clay ware' },
    })
    const catId = cat.json.data.id

    const vreg = await env.request('POST', '/vendors/register', {
      token: seller.token,
      body: { store_name: 'Clay Studio', city: 'Salem', state: 'TN' },
    })
    const vendorId = vreg.json.data.id

    // Unapproved vendor hidden publicly
    assert.equal((await env.request('GET', `/vendors/${vendorId}`)).status, 404)
    assert.equal((await env.request('GET', `/vendors/${vendorId}/products`)).status, 404)

    // Approve vendor
    await env.request('PUT', `/admin/vendors/${vendorId}/status`, {
      token: admin.token,
      body: { status: 'APPROVED' },
    })
    assert.equal((await env.request('GET', `/vendors/${vendorId}`)).status, 200)

    // Update vendor profile including phone (must not crash on vendors table)
    const updProfile = await env.request('PUT', '/vendors/me', {
      token: seller.token,
      body: { description: 'Updated bio', phone: '9876500000' },
    })
    assert.equal(updProfile.status, 200)
    assert.equal(updProfile.json.data.description, 'Updated bio')

    // Invalid product values rejected with 400
    assert.equal((await env.request('POST', '/products', {
      token: seller.token,
      body: { name: 'Bad Price', price: -50, category_id: catId, stock: 5 },
    })).status, 400)
    assert.equal((await env.request('POST', '/products', {
      token: seller.token,
      body: { name: 'Bad Stock', price: 100, category_id: catId, stock: -3 },
    })).status, 400)
    assert.equal((await env.request('POST', '/products', {
      token: seller.token,
      body: { name: 'Bad Weight', price: 100, category_id: catId, weight: 'heavy' },
    })).status, 400)

    // Create DRAFT product with image
    const draftRes = await env.request('POST', '/products', {
      token: seller.token,
      body: {
        name: 'Terracotta Pot',
        price: 350,
        category_id: catId,
        stock: 4,
        status: 'DRAFT',
        images: ['https://cdn.example/pot1.jpg'],
      },
    })
    assert.equal(draftRes.status, 201)
    assert.equal(draftRes.json.data.status, 'DRAFT')
    const prodId = draftRes.json.data.id

    // Edit draft: add second image & submit for PENDING_REVIEW
    const editRes = await env.request('PUT', `/products/${prodId}`, {
      token: seller.token,
      body: {
        name: 'Terracotta Water Pot',
        status: 'PENDING_REVIEW',
        images: ['https://cdn.example/pot1.jpg', 'https://cdn.example/pot2.jpg'],
      },
    })
    assert.equal(editRes.status, 200)
    assert.equal(editRes.json.data.status, 'PENDING_REVIEW')

    // Vendor products list returns enriched images & category name
    const vProds = await env.request('GET', '/vendors/me/products', { token: seller.token })
    assert.equal(vProds.status, 200)
    assert.equal(vProds.json.data[0].images.length, 2)
    assert.equal(vProds.json.data[0].categories.name, 'Pottery')

    // Admin approves -> vendor CANNOT delete APPROVED product (422)
    await env.request('PUT', `/admin/products/${prodId}/status`, {
      token: admin.token,
      body: { status: 'APPROVED' },
    })
    assert.equal((await env.request('DELETE', `/products/${prodId}`, { token: seller.token })).status, 422)

    // Stock -> 0 sets OUT_OF_STOCK, restock -> 6 restores APPROVED
    assert.equal((await env.request('PUT', `/products/${prodId}/stock`, {
      token: seller.token,
      body: { stock: 0 },
    })).status, 200)
    assert.equal(env.supabase.db.products.find((p) => p.id === prodId).status, 'OUT_OF_STOCK')

    assert.equal((await env.request('PUT', `/products/${prodId}/stock`, {
      token: seller.token,
      body: { stock: 6 },
    })).status, 200)
    assert.equal(env.supabase.db.products.find((p) => p.id === prodId).status, 'APPROVED')

    // Editing price of APPROVED product reverts it to PENDING_REVIEW
    const priceEdit = await env.request('PUT', `/products/${prodId}`, {
      token: seller.token,
      body: { price: 399 },
    })
    assert.equal(priceEdit.status, 200)
    assert.equal(priceEdit.json.data.status, 'PENDING_REVIEW')

    // Now that it's PENDING_REVIEW, vendor CAN delete it
    assert.equal((await env.request('DELETE', `/products/${prodId}`, { token: seller.token })).status, 200)

    // Suspending vendor immediately blocks operational routes
    await env.request('PUT', `/admin/vendors/${vendorId}/status`, {
      token: admin.token,
      body: { status: 'SUSPENDED' },
    })
    assert.equal((await env.request('GET', '/vendors/me/products', { token: seller.token })).status, 403)
    assert.equal((await env.request('GET', `/vendors/${vendorId}/products`)).status, 404)
  })

  it('enforces cross-customer isolation on addresses, orders, and payments', async () => {
    const admin = await createActor('super_admin', 'adm2@test.local', 'Admin')
    const custA = await createActor('customer', 'custa@test.local', 'Cust A')
    const custB = await createActor('customer', 'custb@test.local', 'Cust B')

    const cat = await env.request('POST', '/admin/categories', { token: admin.token, body: { name: 'Decor' } })
    const prod = await env.request('POST', '/admin/products', {
      token: admin.token,
      body: { name: 'Kolam Mat', price: 200, category_id: cat.json.data.id, stock: 10 },
    })

    // Cust A creates address & order
    const addrA = await env.request('POST', '/addresses', {
      token: custA.token,
      body: {
        full_name: 'Cust A',
        phone: '9000000001',
        address_line1: '10 A St',
        city: 'Chennai',
        state: 'TN',
        postal_code: '600001',
      },
    })
    assert.equal(addrA.status, 201)

    // Cust B CANNOT update or delete Cust A's address
    assert.equal((await env.request('PUT', `/addresses/${addrA.json.data.id}`, {
      token: custB.token,
      body: { city: 'Hacked' },
    })).status, 404)
    assert.equal((await env.request('DELETE', `/addresses/${addrA.json.data.id}`, {
      token: custB.token,
    })).status, 404)

    await env.request('POST', '/cart/items', { token: custA.token, body: { product_id: prod.json.data.id, quantity: 1 } })
    const ordA = await env.request('POST', '/orders', {
      token: custA.token,
      body: { address_id: addrA.json.data.id },
    })
    assert.equal(ordA.status, 201)
    const orderId = ordA.json.data.id

    // Cust B CANNOT view, cancel, pay for, or read payments of Cust A's order
    assert.equal((await env.request('GET', `/orders/${orderId}`, { token: custB.token })).status, 404)
    assert.equal((await env.request('POST', `/orders/${orderId}/cancel`, { token: custB.token })).status, 404)
    assert.equal((await env.request('POST', '/payments/initiate', {
      token: custB.token,
      body: { order_id: orderId, method: 'cod' },
    })).status, 404)
    assert.equal((await env.request('GET', `/payments/order/${orderId}`, { token: custB.token })).status, 403)
  })

  it('verifies banner date windows, categories/coupons/settings CRUD, analytics, and all 7 real reports', async () => {
    const admin = await createActor('super_admin', 'adm3@test.local', 'Admin')

    // Categories CRUD
    const cat = await env.request('POST', '/admin/categories', {
      token: admin.token,
      body: { name: 'Spices & Oils', description: 'Aromatic' },
    })
    assert.equal(cat.status, 201)
    assert.equal(cat.json.data.slug, 'spices-oils')
    const catUpdate = await env.request('PUT', `/admin/categories/${cat.json.data.id}`, {
      token: admin.token,
      body: { name: 'Spices & Cold Oils', sort_order: 2 },
    })
    assert.equal(catUpdate.status, 200)

    // Banners: active, future, expired, inactive
    const now = Date.now()
    const day = 86_400_000
    await env.request('POST', '/admin/banners', {
      token: admin.token,
      body: { title: 'Active Now', image_url: 'https://cdn.example/1.jpg', sort_order: 2, is_active: true },
    })
    await env.request('POST', '/admin/banners', {
      token: admin.token,
      body: { title: 'First Active', image_url: 'https://cdn.example/0.jpg', sort_order: 1, is_active: true },
    })
    await env.request('POST', '/admin/banners', {
      token: admin.token,
      body: {
        title: 'Future Sale',
        image_url: 'https://cdn.example/2.jpg',
        start_date: new Date(now + 2 * day).toISOString(),
        end_date: new Date(now + 5 * day).toISOString(),
        is_active: true,
      },
    })
    await env.request('POST', '/admin/banners', {
      token: admin.token,
      body: {
        title: 'Expired Sale',
        image_url: 'https://cdn.example/3.jpg',
        start_date: new Date(now - 5 * day).toISOString(),
        end_date: new Date(now - 2 * day).toISOString(),
        is_active: true,
      },
    })
    await env.request('POST', '/admin/banners', {
      token: admin.token,
      body: { title: 'Disabled Banner', image_url: 'https://cdn.example/4.jpg', is_active: false },
    })

    const pubBanners = await env.request('GET', '/banners')
    assert.equal(pubBanners.status, 200)
    assert.equal(pubBanners.json.data.length, 2)
    assert.equal(pubBanners.json.data[0].title, 'First Active')
    assert.equal(pubBanners.json.data[1].title, 'Active Now')

    // Coupons validation + CRUD
    assert.equal((await env.request('POST', '/admin/coupons', {
      token: admin.token,
      body: { code: 'BADPCT', discount_type: 'PERCENTAGE', discount_value: 150 },
    })).status, 400)

    const coup = await env.request('POST', '/admin/coupons', {
      token: admin.token,
      body: { code: 'FLAT50', discount_type: 'FIXED', discount_value: 50, usage_limit: 0 },
    })
    assert.equal(coup.status, 201)
    assert.equal(coup.json.data.usage_limit, null) // 0 normalized to null (unlimited)
    assert.equal((await env.request('PUT', `/admin/coupons/${coup.json.data.id}`, {
      token: admin.token,
      body: { status: 'INACTIVE' },
    })).status, 200)
    assert.equal((await env.request('DELETE', `/admin/coupons/${coup.json.data.id}`, { token: admin.token })).status, 200)

    // Settings upsert
    assert.equal((await env.request('PUT', '/admin/settings/shipping_threshold', {
      token: admin.token,
      body: { value: { inr: 500 } },
    })).status, 200)
    const settings = await env.request('GET', '/admin/settings', { token: admin.token })
    assert.deepEqual(settings.json.data.shipping_threshold, { inr: 500 })

    // Analytics & all 7 Reports endpoints
    assert.equal((await env.request('GET', '/admin/analytics/sales?range=90d', { token: admin.token })).status, 200)
    assert.equal((await env.request('GET', '/admin/analytics/categories', { token: admin.token })).status, 200)
    assert.equal((await env.request('GET', '/admin/analytics/vendors', { token: admin.token })).status, 200)

    for (const reportType of ['sales', 'orders', 'vendor', 'customer', 'commission', 'payout', 'product']) {
      const rep = await env.request('GET', `/admin/reports/${reportType}`, { token: admin.token })
      assert.equal(rep.status, 200, `Report ${reportType} failed`)
      assert.ok(Array.isArray(rep.json.data.metrics) && rep.json.data.metrics.length > 0)
    }

    // Delete empty category
    assert.equal((await env.request('DELETE', `/admin/categories/${cat.json.data.id}`, { token: admin.token })).status, 200)
  })

  it('paginates and sorts 60 products accurately without duplicates and within fast response time', async () => {
    const admin = await createActor('super_admin', 'perf@test.local', 'Perf Admin')
    const cat = await env.request('POST', '/admin/categories', { token: admin.token, body: { name: 'Bulk' } })
    const catId = cat.json.data.id

    // Resolve platform vendor
    await env.request('POST', '/admin/products', {
      token: admin.token,
      body: { name: 'Seed 0', price: 100, category_id: catId, stock: 5 },
    })
    const vendorId = env.supabase.db.vendors[0].id

    for (let i = 1; i < 60; i++) {
      env.supabase.db.products.push({
        id: crypto.randomUUID(),
        vendor_id: vendorId,
        category_id: catId,
        name: `Catalog Item ${String(i).padStart(2, '0')}`,
        slug: `catalog-item-${i}`,
        short_description: 'Test',
        description: 'Desc',
        sku: `BULK-${i}`,
        price: 100 + i * 10,
        compare_price: null,
        stock: i % 5 === 0 ? 0 : 10,
        low_stock_threshold: 5,
        weight: 0.5,
        status: 'APPROVED',
        rejection_reason: null,
        country_of_origin: 'India',
        is_featured: i % 10 === 0,
        created_at: new Date(Date.now() - i * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      })
    }

    const t0 = performance.now()
    const [p1, p2, p3] = await Promise.all([
      env.request('GET', '/products?fields=card&sort=price-desc&page=1&limit=20'),
      env.request('GET', '/products?fields=card&sort=price-desc&page=2&limit=20'),
      env.request('GET', '/products?fields=card&sort=price-desc&page=3&limit=20'),
    ])
    const elapsedMs = performance.now() - t0

    assert.equal(p1.status, 200)
    assert.equal(p1.json.data.total, 60)
    assert.equal(p1.json.data.items.length, 20)
    assert.equal(p2.json.data.items.length, 20)
    assert.equal(p3.json.data.items.length, 20)

    const allIds = new Set([
      ...p1.json.data.items.map((x) => x.id),
      ...p2.json.data.items.map((x) => x.id),
      ...p3.json.data.items.map((x) => x.id),
    ])
    assert.equal(allIds.size, 60, 'Pagination pages must have zero overlap and zero missing rows')
    assert.ok(p1.json.data.items[0].price >= p1.json.data.items[19].price)
    assert.ok(p1.json.data.items[19].price >= p2.json.data.items[0].price)
    assert.ok(elapsedMs < 1500, `Expected fast pagination response, took ${elapsedMs}ms`)
  })
})
