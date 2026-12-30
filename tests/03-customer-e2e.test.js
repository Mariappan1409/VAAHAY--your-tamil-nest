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

function seedCatalog() {
  const catHeritage = {
    id: crypto.randomUUID(),
    name: 'Tamil Heritage',
    slug: 'tamil-heritage',
    description: 'Traditional crafts',
    image_url: 'https://cdn.example/cat.png',
    parent_id: null,
    sort_order: 1,
    is_active: true,
    created_at: new Date().toISOString(),
  }
  const catWellness = {
    id: crypto.randomUUID(),
    name: 'Wellness',
    slug: 'wellness',
    description: 'Natural wellness',
    image_url: null,
    parent_id: null,
    sort_order: 2,
    is_active: true,
    created_at: new Date().toISOString(),
  }
  env.supabase.db.categories.push(catHeritage, catWellness)

  const vendorProfile = {
    id: crypto.randomUUID(),
    auth_user_id: null,
    firebase_uid: 'fb_seed_vendor',
    email: 'artisan@test.local',
    full_name: 'Artisan Owner',
    phone: '9876543210',
    avatar_url: null,
    role: 'vendor',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  env.supabase.db.profiles.push(vendorProfile)

  const vendor = {
    id: crypto.randomUUID(),
    profile_id: vendorProfile.id,
    store_name: 'Kumbakonam Metals',
    store_slug: 'kumbakonam-metals',
    description: 'Authentic brass',
    logo_url: null,
    banner_url: null,
    country: 'India',
    state: 'TN',
    city: 'Kumbakonam',
    address: '5 Craft St',
    business_type: 'Artisan',
    business_name: 'Kumbakonam Metals',
    tax_number: 'GST999',
    status: 'APPROVED',
    rejection_reason: null,
    commission_rate: 10,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  env.supabase.db.vendors.push(vendor)

  const p1 = {
    id: crypto.randomUUID(),
    vendor_id: vendor.id,
    category_id: catHeritage.id,
    name: 'Brass Deepam Lamp',
    slug: 'brass-deepam-lamp',
    short_description: 'Hand-cast brass lamp',
    description: 'Traditional Tamil brass oil lamp.',
    sku: 'BRASS-01',
    price: 400,
    compare_price: 500,
    stock: 3,
    low_stock_threshold: 5,
    weight: 0.8,
    status: 'APPROVED',
    rejection_reason: null,
    country_of_origin: 'India',
    is_featured: true,
    created_at: '2026-10-01T10:00:00.000Z',
    updated_at: '2026-10-01T10:00:00.000Z',
  }
  const p2 = {
    id: crypto.randomUUID(),
    vendor_id: vendor.id,
    category_id: catWellness.id,
    name: 'Herbal Hair Oil',
    slug: 'herbal-hair-oil',
    short_description: 'Cold pressed oil',
    description: 'Wellness herbal oil.',
    sku: 'WELL-01',
    price: 200,
    compare_price: null,
    stock: 0,
    low_stock_threshold: 5,
    weight: 0.3,
    status: 'APPROVED',
    rejection_reason: null,
    country_of_origin: 'India',
    is_featured: false,
    created_at: '2026-10-02T10:00:00.000Z',
    updated_at: '2026-10-02T10:00:00.000Z',
  }
  const pDraft = {
    id: crypto.randomUUID(),
    vendor_id: vendor.id,
    category_id: catHeritage.id,
    name: 'Secret Pending Item',
    slug: 'secret-pending-item',
    short_description: 'Not approved yet',
    description: 'Should never appear publicly.',
    sku: 'PEND-01',
    price: 999,
    compare_price: null,
    stock: 10,
    low_stock_threshold: 5,
    weight: 1,
    status: 'PENDING_REVIEW',
    rejection_reason: null,
    country_of_origin: 'India',
    is_featured: false,
    created_at: '2026-10-03T10:00:00.000Z',
    updated_at: '2026-10-03T10:00:00.000Z',
  }
  env.supabase.db.products.push(p1, p2, pDraft)
  env.supabase.db.product_images.push({
    id: crypto.randomUUID(),
    product_id: p1.id,
    image_url: 'https://cdn.example/lamp.jpg',
    alt_text: 'Brass lamp',
    sort_order: 0,
    is_primary: true,
  })
  env.supabase.db.banners.push({
    id: crypto.randomUUID(),
    title: 'Festival Collection',
    description: 'Handpicked Tamil crafts',
    image_url: 'https://cdn.example/banner.jpg',
    cta_text: 'Explore',
    cta_link: '/shop',
    sort_order: 0,
    is_active: true,
    start_date: null,
    end_date: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })

  return { catHeritage, catWellness, vendor, p1, p2, pDraft }
}

describe('Customer Module End-to-End Workflows', () => {
  before(async () => {
    env = await bootTestEnv()
  })

  after(async () => {
    await env.teardown()
  })

  beforeEach(() => {
    env.resetAll()
  })

  it('loads public banners, categories, filtered/sorted catalog, and blocks unapproved products', async () => {
    const { catHeritage, p1, p2, pDraft } = seedCatalog()

    const banners = await env.request('GET', '/banners')
    assert.equal(banners.status, 200)
    assert.equal(banners.json.data.length, 1)

    const cats = await env.request('GET', '/products/categories')
    assert.equal(cats.status, 200)
    assert.equal(cats.json.data.length, 2)

    // Public list excludes PENDING_REVIEW
    const list = await env.request('GET', '/products?fields=card&sort=price-asc')
    assert.equal(list.status, 200)
    assert.equal(list.json.data.total, 2)
    assert.equal(list.json.data.items[0].id, p2.id)
    assert.equal(list.json.data.items[1].id, p1.id)
    assert.equal(list.json.data.items[1].image_url, 'https://cdn.example/lamp.jpg')

    // inStockOnly filter works on backend
    const inStock = await env.request('GET', '/products?inStockOnly=true')
    assert.equal(inStock.status, 200)
    assert.equal(inStock.json.data.items.length, 1)
    assert.equal(inStock.json.data.items[0].id, p1.id)

    // Category filter & safe search (filter injection attempt neutralized)
    const byCat = await env.request('GET', `/products?category=${catHeritage.id}`)
    assert.equal(byCat.json.data.items.length, 1)

    const inj = await env.request('GET', '/products?search=Brass,status.eq.PENDING_REVIEW')
    assert.equal(inj.status, 200)
    assert.equal(inj.json.data.items.some((p) => p.id === pDraft.id), false)

    // Product detail returns categoryName, images, vendor; unapproved product returns 404
    const detail = await env.request('GET', `/products/${p1.id}`)
    assert.equal(detail.status, 200)
    assert.equal(detail.json.data.categoryName, 'Tamil Heritage')
    assert.equal(detail.json.data.images.length, 1)

    assert.equal((await env.request('GET', `/products/${pDraft.id}`)).status, 404)
    assert.equal((await env.request('GET', '/products/not-a-uuid')).status, 404)
  })

  it('manages wishlist, addresses, cart live prices, and stock limits', async () => {
    const { p1, p2 } = seedCatalog()
    const cust = await createActor('customer', 'shopper@test.local', 'Shopper')

    // Wishlist CRUD
    const wAdd = await env.request('POST', '/wishlist/items', {
      token: cust.token,
      body: { product_id: p1.id },
    })
    assert.equal(wAdd.status, 201)
    const wDup = await env.request('POST', '/wishlist/items', {
      token: cust.token,
      body: { product_id: p1.id },
    })
    assert.equal(wDup.status, 409)
    const wGet = await env.request('GET', '/wishlist', { token: cust.token })
    assert.equal(wGet.status, 200)
    assert.equal(wGet.json.data.length, 1)
    assert.equal(wGet.json.data[0].products.image_url, 'https://cdn.example/lamp.jpg')
    assert.equal((await env.request('DELETE', `/wishlist/items/${p1.id}`, { token: cust.token })).status, 200)

    // Address CRUD + validation
    assert.equal((await env.request('POST', '/addresses', { token: cust.token, body: { city: 'Chennai' } })).status, 400)
    const addrCreate = await env.request('POST', '/addresses', {
      token: cust.token,
      body: {
        full_name: 'Shopper',
        phone: '9999988888',
        line1: '14 Marina Road',
        city: 'Chennai',
        state: 'TN',
        postalCode: '600001',
        is_default: true,
      },
    })
    assert.equal(addrCreate.status, 201)
    const addrId = addrCreate.json.data.id
    const addrEdit = await env.request('PUT', `/addresses/${addrId}`, {
      token: cust.token,
      body: { city: 'Madurai' },
    })
    assert.equal(addrEdit.status, 200)
    assert.equal(addrEdit.json.data.city, 'Madurai')

    // Cart: reject out-of-stock product, invalid quantity, and over-stock quantity
    assert.equal((await env.request('POST', '/cart/items', {
      token: cust.token,
      body: { product_id: p2.id, quantity: 1 },
    })).status, 422)
    assert.equal((await env.request('POST', '/cart/items', {
      token: cust.token,
      body: { product_id: p1.id, quantity: -2 },
    })).status, 400)

    const add1 = await env.request('POST', '/cart/items', {
      token: cust.token,
      body: { product_id: p1.id, quantity: 2 },
    })
    assert.equal(add1.status, 201)
    const itemId = add1.json.data.id

    // Exceed stock (3 available) -> 422
    assert.equal((await env.request('PUT', `/cart/items/${itemId}`, {
      token: cust.token,
      body: { quantity: 4 },
    })).status, 422)

    // Live server price update reflects immediately in GET /api/cart
    p1.price = 450
    const cartLive = await env.request('GET', '/cart', { token: cust.token })
    assert.equal(cartLive.status, 200)
    assert.equal(cartLive.json.data.items[0].unit_price, 450)
    assert.equal(cartLive.json.data.subtotal, 900)
  })

  it('validates coupons, executes full checkout/payment, prevents concurrent overselling, and handles safe cancellation', async () => {
    const { p1 } = seedCatalog()
    const cust1 = await createActor('customer', 'buyer1@test.local', 'Buyer One')
    const cust2 = await createActor('customer', 'buyer2@test.local', 'Buyer Two')
    const admin = await createActor('super_admin', 'admin@test.local', 'Admin')

    // Admin creates valid 10% coupon
    const cRes = await env.request('POST', '/admin/coupons', {
      token: admin.token,
      body: { code: 'SAVE10', discount_type: 'PERCENTAGE', discount_value: 10, minimum_order: 200 },
    })
    assert.equal(cRes.status, 201)

    // Customer 1 adds 2 units (stock = 3)
    await env.request('POST', '/cart/items', { token: cust1.token, body: { product_id: p1.id, quantity: 2 } })
    const couponCheck = await env.request('POST', '/coupons/validate', {
      token: cust1.token,
      body: { code: 'SAVE10', subtotal: 800 },
    })
    assert.equal(couponCheck.status, 200)
    assert.equal(couponCheck.json.data.discountAmount, 80)

    // Checkout without shipping address rejected (400)
    assert.equal((await env.request('POST', '/orders', { token: cust1.token, body: {} })).status, 400)

    const shipping = {
      full_name: 'Buyer One',
      phone: '9999900001',
      address_line1: '10 Anna Salai',
      city: 'Chennai',
      state: 'TN',
      postal_code: '600002',
      country: 'India',
    }

    // Invalid coupon code rejected (422)
    assert.equal((await env.request('POST', '/orders', {
      token: cust1.token,
      body: { shipping_address: shipping, coupon_code: 'BOGUS' },
    })).status, 422)

    // Create unpaid order -> cancel it -> verify stock did NOT inflate (still 3!)
    const unpaidOrderRes = await env.request('POST', '/orders', {
      token: cust1.token,
      body: { shipping_address: shipping },
    })
    assert.equal(unpaidOrderRes.status, 201)
    const cancelUnpaid = await env.request('POST', `/orders/${unpaidOrderRes.json.data.id}/cancel`, {
      token: cust1.token,
    })
    assert.equal(cancelUnpaid.status, 200)
    assert.equal(p1.stock, 3, 'Cancelling an unpaid order must NOT inflate product stock')

    // Now create order with SAVE10 coupon -> subtotal 800, shipping 0 (>500), tax 40 (5%), discount 80 -> total 760
    const order1Res = await env.request('POST', '/orders', {
      token: cust1.token,
      body: { shipping_address: shipping, coupon_code: 'SAVE10' },
    })
    assert.equal(order1Res.status, 201)
    assert.equal(order1Res.json.data.discount, 80)
    assert.equal(order1Res.json.data.total, 760)
    const order1Id = order1Res.json.data.id

    // Customer 2 ALSO adds 2 units to cart and creates an order BEFORE cust1 pays (total demand 4 > stock 3)
    await env.request('POST', '/cart/items', { token: cust2.token, body: { product_id: p1.id, quantity: 2 } })
    const order2Res = await env.request('POST', '/orders', {
      token: cust2.token,
      body: { shipping_address: { ...shipping, full_name: 'Buyer Two' } },
    })
    assert.equal(order2Res.status, 201)
    const order2Id = order2Res.json.data.id

    // Both initiate simulated payments
    const pay1 = await env.request('POST', '/payments/initiate', {
      token: cust1.token,
      body: { order_id: order1Id, method: 'other' },
    })
    const pay2 = await env.request('POST', '/payments/initiate', {
      token: cust2.token,
      body: { order_id: order2Id, method: 'other' },
    })
    assert.equal(pay1.status, 200)
    assert.equal(pay2.status, 200)

    // Confirm both concurrently: exactly ONE succeeds, ONE is rejected with 409 Conflict (no overselling!)
    const [conf1, conf2] = await Promise.all([
      env.request('POST', `/payments/${pay1.json.data.id}/confirm`, { token: cust1.token }),
      env.request('POST', `/payments/${pay2.json.data.id}/confirm`, { token: cust2.token }),
    ])
    const statuses = [conf1.status, conf2.status].sort()
    assert.deepEqual(statuses, [200, 409])
    assert.equal(p1.stock, 1, 'Stock must be 3 - 2 = 1, never negative')

    // Cannot fail an already-paid payment
    const winningPayId = conf1.status === 200 ? pay1.json.data.id : pay2.json.data.id
    const winningToken = conf1.status === 200 ? cust1.token : cust2.token
    const winningOrderId = conf1.status === 200 ? order1Id : order2Id
    assert.equal((await env.request('POST', `/payments/${winningPayId}/fail`, { token: winningToken })).status, 422)

    // Cancelling the CONFIRMED/PAID order restores stock back to 3 and marks order_items CANCELLED
    const cancelPaid = await env.request('POST', `/orders/${winningOrderId}/cancel`, { token: winningToken })
    assert.equal(cancelPaid.status, 200)
    assert.equal(p1.stock, 3)
    const cancelledItems = env.supabase.db.order_items.filter((i) => i.order_id === winningOrderId)
    assert.ok(cancelledItems.every((i) => i.status === 'CANCELLED'))

    // Production payment rules: COD leaves payment_status PENDING, card returns 503, repeat COD does not double-decrement
    process.env.NODE_ENV = 'production'
    try {
      const cfg = await env.request('GET', '/payments/config')
      assert.equal(cfg.json.data.demo, false)

      await env.request('POST', '/cart/items', { token: cust1.token, body: { product_id: p1.id, quantity: 1 } })
      const prodOrder = await env.request('POST', '/orders', {
        token: cust1.token,
        body: { shipping_address: shipping },
      })
      assert.equal(prodOrder.status, 201)
      const prodOrderId = prodOrder.json.data.id

      assert.equal((await env.request('POST', '/payments/initiate', {
        token: cust1.token,
        body: { order_id: prodOrderId, method: 'credit_card' },
      })).status, 503)

      const cod1 = await env.request('POST', '/payments/initiate', {
        token: cust1.token,
        body: { order_id: prodOrderId, method: 'cod' },
      })
      assert.equal(cod1.status, 200)
      assert.equal(p1.stock, 2)

      const fetchedOrder = await env.request('GET', `/orders/${prodOrderId}`, { token: cust1.token })
      assert.equal(fetchedOrder.json.data.payment_status, 'PENDING')
      assert.equal(fetchedOrder.json.data.status, 'CONFIRMED')
      assert.equal(fetchedOrder.json.data.items[0].status, 'CONFIRMED')

      // Repeat COD initiate MUST NOT double-decrement stock
      const codRepeat = await env.request('POST', '/payments/initiate', {
        token: cust1.token,
        body: { order_id: prodOrderId, method: 'cod' },
      })
      assert.equal(codRepeat.status, 200)
      assert.equal(p1.stock, 2)
    } finally {
      process.env.NODE_ENV = 'test'
    }
  })

  it('handles customer reviews, moderation, and notifications read state', async () => {
    const { p1 } = seedCatalog()
    const cust = await createActor('customer', 'rev@test.local', 'Reviewer')
    const admin = await createActor('super_admin', 'admin@test.local', 'Admin')

    const postRev = await env.request('POST', '/reviews', {
      token: cust.token,
      body: { product_id: p1.id, rating: 5, comment: 'Excellent authentic quality!' },
    })
    assert.equal(postRev.status, 201)
    const revId = postRev.json.data.id

    // Duplicate review rejected
    assert.equal((await env.request('POST', '/reviews', {
      token: cust.token,
      body: { product_id: p1.id, rating: 4, comment: 'Second review' },
    })).status, 409)

    // Pending review not public yet
    const pubBefore = await env.request('GET', `/reviews/product/${p1.id}`)
    assert.equal(pubBefore.json.data.length, 0)

    // Admin approves -> now public
    const approve = await env.request('PUT', `/admin/reviews/${revId}/status`, {
      token: admin.token,
      body: { status: 'APPROVED' },
    })
    assert.equal(approve.status, 200)

    const pubAfter = await env.request('GET', `/reviews/product/${p1.id}`)
    assert.equal(pubAfter.json.data.length, 1)
    assert.equal(pubAfter.json.averageRating, 5)

    // Notifications read flow
    env.supabase.db.notifications.push({
      id: crypto.randomUUID(),
      user_id: cust.profile.id,
      title: 'Welcome',
      message: 'Welcome to VAAHAY',
      type: 'info',
      read: false,
      data: null,
      created_at: new Date().toISOString(),
    })
    const n1 = await env.request('GET', '/notifications', { token: cust.token })
    assert.equal(n1.json.unreadCount, 1)
    await env.request('PUT', `/notifications/${n1.json.data[0].id}/read`, { token: cust.token })
    const n2 = await env.request('GET', '/notifications', { token: cust.token })
    assert.equal(n2.json.unreadCount, 0)
  })
})
