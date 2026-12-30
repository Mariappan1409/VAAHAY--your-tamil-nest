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

describe('Multi-Vendor Marketplace, Vendor Lifecycle, Super Admin & SEO E2E', () => {
  before(async () => {
    env = await bootTestEnv()
  })

  after(async () => {
    await env.teardown()
  })

  beforeEach(() => {
    env.resetAll()
  })

  it('executes complete 3-party multi-vendor order (Seller A + Seller B + VAAHAY Official) with strict ownership rules', async () => {
    const admin = await createActor('super_admin', 'super@vaahay.local', 'Super Admin')
    const userA = await createActor('customer', 'sellera@vaahay.local', 'Seller Alpha')
    const userB = await createActor('customer', 'sellerb@vaahay.local', 'Seller Beta')
    const customer = await createActor('customer', 'cust@vaahay.local', 'Meera')

    // 1. Admin creates a category and a banner
    const catRes = await env.request('POST', '/admin/categories', {
      token: admin.token,
      body: { name: 'Heritage Goods', description: 'Tamil crafts', sort_order: 1 },
    })
    assert.equal(catRes.status, 201)
    const categoryId = catRes.json.data.id

    const bannerRes = await env.request('POST', '/admin/banners', {
      token: admin.token,
      body: { title: 'Pongal Special', image_url: 'https://cdn.example/pongal.jpg', cta_text: 'Shop', cta_link: '/shop' },
    })
    assert.equal(bannerRes.status, 201)

    // 2. Seller A & Seller B register -> PENDING -> blocked from adding products -> Admin approves both
    const regA = await env.request('POST', '/vendors/register', {
      token: userA.token,
      body: { store_name: 'Alpha Looms', business_type: 'Textiles', city: 'Kanchipuram', state: 'TN' },
    })
    assert.equal(regA.status, 201)
    assert.equal(regA.json.data.status, 'PENDING')

    // Duplicate registration blocked (409)
    assert.equal((await env.request('POST', '/vendors/register', {
      token: userA.token,
      body: { store_name: 'Alpha Duplicate' },
    })).status, 409)

    const regB = await env.request('POST', '/vendors/register', {
      token: userB.token,
      body: { store_name: 'Beta Spices', business_type: 'Pantry', city: 'Madurai', state: 'TN' },
    })
    assert.equal(regB.status, 201)

    // Pending vendor blocked from creating product
    assert.equal((await env.request('POST', '/products', {
      token: userA.token,
      body: { name: 'Early Saree', price: 1000, category_id: categoryId, stock: 5 },
    })).status, 403)

    // Super Admin approves both vendors
    assert.equal((await env.request('PUT', `/admin/vendors/${regA.json.data.id}/status`, {
      token: admin.token,
      body: { status: 'APPROVED' },
    })).status, 200)
    assert.equal((await env.request('PUT', `/admin/vendors/${regB.json.data.id}/status`, {
      token: admin.token,
      body: { status: 'APPROVED' },
    })).status, 200)

    // 3. Seller A adds Product A, Seller B adds Product B, Super Admin adds VAAHAY platform Product C
    const prodARes = await env.request('POST', '/products', {
      token: userA.token,
      body: {
        name: 'Product A Silk',
        price: 1000,
        category_id: categoryId,
        stock: 5,
        images: ['https://cdn.example/a.jpg'],
      },
    })
    assert.equal(prodARes.status, 201)
    assert.equal(prodARes.json.data.status, 'PENDING_REVIEW')

    const prodBRes = await env.request('POST', '/products', {
      token: userB.token,
      body: {
        name: 'Product B Cardamom',
        price: 500,
        category_id: categoryId,
        stock: 10,
        images: ['https://cdn.example/b.jpg'],
      },
    })
    assert.equal(prodBRes.status, 201)

    const prodCRes = await env.request('POST', '/admin/products', {
      token: admin.token,
      body: {
        name: 'Product C VAAHAY Box',
        price: 300,
        category_id: categoryId,
        stock: 8,
        is_featured: true,
        images: ['https://cdn.example/c.jpg'],
      },
    })
    assert.equal(prodCRes.status, 201)
    assert.equal(prodCRes.json.data.status, 'APPROVED')

    // Super Admin approves Product A and Product B
    await env.request('PUT', `/admin/products/${prodARes.json.data.id}/status`, {
      token: admin.token,
      body: { status: 'APPROVED' },
    })
    await env.request('PUT', `/admin/products/${prodBRes.json.data.id}/status`, {
      token: admin.token,
      body: { status: 'APPROVED' },
    })

    // Super Admin CAN toggle is_featured on vendor product, CANNOT edit vendor product details/inventory
    const featRes = await env.request('PUT', `/admin/products/${prodARes.json.data.id}`, {
      token: admin.token,
      body: { is_featured: true },
    })
    assert.equal(featRes.status, 200)
    assert.equal(featRes.json.data.is_featured, true)

    assert.equal((await env.request('PUT', `/admin/products/${prodARes.json.data.id}`, {
      token: admin.token,
      body: { price: 1 },
    })).status, 403)
    assert.equal((await env.request('PUT', `/admin/inventory/${prodARes.json.data.id}`, {
      token: admin.token,
      body: { stock: 99 },
    })).status, 403)

    // Super Admin CAN edit VAAHAY platform product details & inventory
    const editC = await env.request('PUT', `/admin/inventory/${prodCRes.json.data.id}`, {
      token: admin.token,
      body: { stock: 12 },
    })
    assert.equal(editC.status, 200)
    assert.equal(editC.json.data.stock, 12)

    // 4. Customer buys Product A + Product B + Product C in ONE order
    await env.request('POST', '/cart/items', { token: customer.token, body: { product_id: prodARes.json.data.id, quantity: 1 } })
    await env.request('POST', '/cart/items', { token: customer.token, body: { product_id: prodBRes.json.data.id, quantity: 2 } })
    await env.request('POST', '/cart/items', { token: customer.token, body: { product_id: prodCRes.json.data.id, quantity: 1 } })

    const orderRes = await env.request('POST', '/orders', {
      token: customer.token,
      body: {
        shipping_address: {
          full_name: 'Meera',
          phone: '9999911111',
          address_line1: '1 Beach Rd',
          city: 'Chennai',
          state: 'TN',
          postal_code: '600001',
          country: 'India',
        },
      },
    })
    assert.equal(orderRes.status, 201)
    const orderId = orderRes.json.data.id
    // subtotal = 1000 + 1000 + 300 = 2300, shipping = 0, tax = 115 -> total = 2415
    assert.equal(orderRes.json.data.subtotal, 2300)
    assert.equal(orderRes.json.data.total, 2415)

    // Confirm simulated payment
    const payInit = await env.request('POST', '/payments/initiate', {
      token: customer.token,
      body: { order_id: orderId, method: 'other' },
    })
    const payConf = await env.request('POST', `/payments/${payInit.json.data.id}/confirm`, { token: customer.token })
    assert.equal(payConf.status, 200)

    // 5. Verify strict multi-vendor visibility & ownership enforcement
    const custOrder = await env.request('GET', `/orders/${orderId}`, { token: customer.token })
    assert.equal(custOrder.json.data.items.length, 3)

    const sellerAOrder = await env.request('GET', `/orders/${orderId}`, { token: userA.token })
    assert.equal(sellerAOrder.status, 200)
    assert.equal(sellerAOrder.json.data.items.length, 1)
    assert.equal(sellerAOrder.json.data.items[0].product_id, prodARes.json.data.id)
    assert.equal(sellerAOrder.json.data.commissions.length, 1)
    assert.equal(sellerAOrder.json.data.commissions[0].vendor_id, regA.json.data.id)
    assert.equal(sellerAOrder.json.data.payments.length, 0) // Vendor does not see full order payments

    const sellerBOrder = await env.request('GET', `/orders/${orderId}`, { token: userB.token })
    assert.equal(sellerBOrder.status, 200)
    assert.equal(sellerBOrder.json.data.items.length, 1)
    assert.equal(sellerBOrder.json.data.items[0].product_id, prodBRes.json.data.id)
    assert.equal(sellerBOrder.json.data.commissions.length, 1)
    assert.equal(sellerBOrder.json.data.commissions[0].vendor_id, regB.json.data.id)

    const adminOrder = await env.request('GET', `/admin/orders/${orderId}`, { token: admin.token })
    assert.equal(adminOrder.status, 200)
    assert.equal(adminOrder.json.data.order_items.length, 3)
    assert.equal(adminOrder.json.data.customer.full_name, 'Meera')

    const itemA = adminOrder.json.data.order_items.find((i) => i.product_id === prodARes.json.data.id)
    const itemB = adminOrder.json.data.order_items.find((i) => i.product_id === prodBRes.json.data.id)
    const itemC = adminOrder.json.data.order_items.find((i) => i.product_id === prodCRes.json.data.id)

    assert.equal(itemA.can_process, false)
    assert.equal(itemB.can_process, false)
    assert.equal(itemC.can_process, true)

    // Seller A CANNOT update Seller B's item or VAAHAY's item
    assert.equal((await env.request('PUT', `/orders/${orderId}/items/${itemB.id}/status`, {
      token: userA.token,
      body: { status: 'PROCESSING' },
    })).status, 403)
    assert.equal((await env.request('PUT', `/orders/${orderId}/items/${itemC.id}/status`, {
      token: userA.token,
      body: { status: 'PROCESSING' },
    })).status, 403)

    // Super Admin CANNOT update Seller A's or Seller B's items (monitor-only rule!)
    assert.equal((await env.request('PUT', `/admin/orders/${orderId}/items/${itemA.id}/status`, {
      token: admin.token,
      body: { status: 'PROCESSING' },
    })).status, 403)
    assert.equal((await env.request('PUT', `/admin/orders/${orderId}/items/${itemB.id}/status`, {
      token: admin.token,
      body: { status: 'PROCESSING' },
    })).status, 403)

    // Invalid status skip rejected (CONFIRMED -> DELIVERED -> 422)
    assert.equal((await env.request('PUT', `/orders/${orderId}/items/${itemA.id}/status`, {
      token: userA.token,
      body: { status: 'DELIVERED' },
    })).status, 422)

    // Each owner progresses ONLY their own item to DELIVERED
    for (const step of ['PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED']) {
      assert.equal((await env.request('PUT', `/orders/${orderId}/items/${itemA.id}/status`, {
        token: userA.token,
        body: { status: step },
      })).status, 200)
      assert.equal((await env.request('PUT', `/orders/${orderId}/items/${itemB.id}/status`, {
        token: userB.token,
        body: { status: step },
      })).status, 200)
      assert.equal((await env.request('PUT', `/admin/orders/${orderId}/items/${itemC.id}/status`, {
        token: admin.token,
        body: { status: step },
      })).status, 200)
    }

    const finalOrder = await env.request('GET', `/orders/${orderId}`, { token: customer.token })
    assert.equal(finalOrder.json.data.status, 'DELIVERED')

    // 6. Vendor earnings, orders, ledger, payouts & Admin payout processing
    const vOrders = await env.request('GET', '/vendors/me/orders', { token: userA.token })
    assert.equal(vOrders.status, 200)
    assert.equal(vOrders.json.data.length, 1)

    const vEarnings = await env.request('GET', '/vendors/me/earnings', { token: userA.token })
    assert.equal(vEarnings.status, 200)
    assert.equal(vEarnings.json.data.gross_sales, 1000)
    assert.equal(vEarnings.json.data.commission, 100)
    assert.equal(vEarnings.json.data.available_balance, 900)

    // Payout > available rejected (422)
    assert.equal((await env.request('POST', '/vendors/me/payouts', {
      token: userA.token,
      body: { amount: 950 },
    })).status, 422)

    // Valid payout created with REQUESTED status
    const payoutRes = await env.request('POST', '/vendors/me/payouts', {
      token: userA.token,
      body: { amount: 500 },
    })
    assert.equal(payoutRes.status, 201)
    assert.equal(payoutRes.json.data.status, 'REQUESTED')
    const payoutId = payoutRes.json.data.id

    // Admin lists payouts (ordered by requested_at) and marks PAID
    const adminPayouts = await env.request('GET', '/admin/payouts', { token: admin.token })
    assert.equal(adminPayouts.status, 200)
    assert.equal(adminPayouts.json.data.length, 1)

    const markPaid = await env.request('PUT', `/admin/payouts/${payoutId}/status`, {
      token: admin.token,
      body: { status: 'PAID' },
    })
    assert.equal(markPaid.status, 200)

    // Re-marking PAID is idempotent (no duplicate PAYOUT ledger entries)
    await env.request('PUT', `/admin/payouts/${payoutId}/status`, {
      token: admin.token,
      body: { status: 'PAID' },
    })
    const payoutLedger = env.supabase.db.vendor_ledger.filter(
      (l) => l.vendor_id === regA.json.data.id && l.type === 'PAYOUT',
    )
    assert.equal(payoutLedger.length, 1)

    // Vendor balance decreased by 500 -> 400 remaining
    const vEarningsAfter = await env.request('GET', '/vendors/me/earnings', { token: userA.token })
    assert.equal(vEarningsAfter.json.data.available_balance, 400)
    assert.equal(vEarningsAfter.json.data.paid_amount, 500)

    // 7. Super Admin dashboard, customers, analytics, reports, and refunds
    const dash = await env.request('GET', '/admin/dashboard?range=30d', { token: admin.token })
    assert.equal(dash.status, 200)
    assert.equal(dash.json.data.totalOrders, 1)
    assert.equal(dash.json.data.totalSales, 2415)
    assert.equal(dash.json.data.recentOrders.length, 1)
    assert.ok(dash.json.data.salesSeries.length >= 1)

    const custList = await env.request('GET', '/admin/customers?search=meera', { token: admin.token })
    assert.equal(custList.status, 200)
    assert.equal(custList.json.data.length, 1)
    assert.equal(custList.json.data[0].firebase_uid, undefined) // Never expose UID/secrets

    const salesReport = await env.request('GET', '/admin/reports/sales', { token: admin.token })
    assert.equal(salesReport.status, 200)
    assert.equal(salesReport.json.data.metrics[0].value, 2415)

    const refundRes = await env.request('POST', '/admin/refunds', {
      token: admin.token,
      body: { order_id: orderId, order_item_id: itemC.id, amount: 300, reason: 'Damaged box' },
    })
    assert.equal(refundRes.status, 200)
    assert.match(refundRes.json.message, /No payment provider was called/i)

    // 8. Sitemap XML verification
    assert.equal((await env.request('GET', '/sitemap.xml')).status, 503)
    process.env.SITE_URL = 'https://vaahay.example'
    const sitemap = await env.request('GET', '/sitemap.xml')
    assert.equal(sitemap.status, 200)
    assert.match(sitemap.text, /https:\/\/vaahay\.example\/shop\//)
    assert.doesNotMatch(sitemap.text, /\/admin|\/vendor|\/checkout/)
  })

  it('prevents resurrecting a CANCELLED order item via status update', async () => {
    const admin = await createActor('super_admin', 'admin@vaahay.local', 'Admin')
    const seller = await createActor('customer', 'seller@vaahay.local', 'Seller')
    const customer = await createActor('customer', 'buyer@vaahay.local', 'Buyer')

    const cat = await env.request('POST', '/admin/categories', { token: admin.token, body: { name: 'Pantry' } })
    const vreg = await env.request('POST', '/vendors/register', { token: seller.token, body: { store_name: 'Pantry Co' } })
    await env.request('PUT', `/admin/vendors/${vreg.json.data.id}/status`, { token: admin.token, body: { status: 'APPROVED' } })

    const prod = await env.request('POST', '/products', {
      token: seller.token,
      body: { name: 'Millet Mix', price: 250, category_id: cat.json.data.id, stock: 5 },
    })
    await env.request('PUT', `/admin/products/${prod.json.data.id}/status`, { token: admin.token, body: { status: 'APPROVED' } })

    await env.request('POST', '/cart/items', { token: customer.token, body: { product_id: prod.json.data.id, quantity: 1 } })
    const ord = await env.request('POST', '/orders', {
      token: customer.token,
      body: {
        shipping_address: {
          full_name: 'Buyer',
          phone: '9999900000',
          address_line1: '1 Main',
          city: 'Trichy',
          state: 'TN',
          postal_code: '620001',
        },
      },
    })
    const orderId = ord.json.data.id
    const detail = await env.request('GET', `/orders/${orderId}`, { token: seller.token })
    const itemId = detail.json.data.items[0].id

    // Cancel item
    const cancel = await env.request('PUT', `/orders/${orderId}/items/${itemId}/status`, {
      token: seller.token,
      body: { status: 'CANCELLED' },
    })
    assert.equal(cancel.status, 200)

    // Attempting to move CANCELLED -> DELIVERED MUST be rejected with 422
    const resurrect = await env.request('PUT', `/orders/${orderId}/items/${itemId}/status`, {
      token: seller.token,
      body: { status: 'DELIVERED' },
    })
    assert.equal(resurrect.status, 422)
  })
})
