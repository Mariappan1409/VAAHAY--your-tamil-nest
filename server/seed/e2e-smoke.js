/**
 * Smoke-test critical API paths against a running local server.
 * Usage: node server/seed/e2e-smoke.js
 */
import '../config/loadEnv.js'

const BASE = `http://127.0.0.1:${process.env.PORT || 5000}/api`

async function req(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json }
}

function ok(label, cond, detail = '') {
  console.log(cond ? ` PASS  ${label}` : ` FAIL  ${label}${detail ? ' — ' + detail : ''}`)
  return cond
}

async function login(email, password) {
  const { status, json } = await req('POST', '/auth/login', { body: { email, password } })
  if (status !== 200 || !json.data?.token) {
    throw new Error(`${email} login failed: ${json.message || status}`)
  }
  const token = json.data.token
  const me = await req('GET', '/auth/me', { token })
  if (me.status !== 200) {
    throw new Error(`${email} /me failed: ${me.json.message || me.status}`)
  }
  return { token, profile: me.json.data }
}

async function main() {
  let fails = 0
  const assert = (label, cond, detail) => {
    if (!ok(label, cond, detail)) fails++
  }

  // Public products (no auth)
  {
    const { status, json } = await req('GET', '/products?limit=5')
    assert('GET /products (public)', status === 200 && json.success, json.message)
    const items = json.data?.items || []
    assert('products returned', items.length > 0, `count=${items.length}`)
    if (items[0]) {
      assert('product has image_url', Boolean(items[0].image_url), String(items[0].image_url))
    }
  }

  // Seller login
  const seller = await login('seller@vaahay.com', 'Seller@123')
  assert('seller role=vendor', seller.profile.role === 'vendor', seller.profile.role)
  assert(
    'seller vendor APPROVED',
    seller.profile.vendor_status === 'APPROVED',
    seller.profile.vendor_status,
  )

  // Products still work after seller login (server must not pollute service client)
  {
    const { status, json } = await req('GET', '/products?limit=2')
    assert('GET /products after seller login', status === 200 && (json.data?.items?.length || 0) > 0, json.message)
  }

  // Admin login
  const admin = await login('admin@vaahay.com', 'Admin@123')
  assert('admin role=super_admin', admin.profile.role === 'super_admin', admin.profile.role)

  // Customer login + cart + checkout path
  const customer = await login('aanya@vaahay.com', 'Customer@123')
  assert('customer role=customer', customer.profile.role === 'customer', customer.profile.role)

  const products = await req('GET', '/products?limit=1')
  const product = products.json.data?.items?.[0]
  assert('pick product for cart', Boolean(product?.id))

  if (product?.id) {
    const add = await req('POST', '/cart/items', {
      token: customer.token,
      body: { product_id: product.id, quantity: 1 },
    })
    assert('add to cart', add.status === 200 || add.status === 201, add.json.message)

    const cart = await req('GET', '/cart', { token: customer.token })
    const cartItems = cart.json.data?.items || []
    assert('cart has items', cartItems.length > 0, cart.json.message)

    const order = await req('POST', '/orders', {
      token: customer.token,
      body: {
        shipping_address: {
          full_name: 'Aanya Raman',
          phone: '5550100',
          address_line1: '12 Market Street',
          city: 'Chennai',
          state: 'TN',
          pincode: '600001',
          country: 'India',
        },
      },
    })
    assert('create order', order.status === 200 || order.status === 201, order.json.message)
    const orderId = order.json.data?.id || order.json.data?.order?.id

    if (orderId) {
      const payInit = await req('POST', '/payments/initiate', {
        token: customer.token,
        body: { order_id: orderId, method: 'other' },
      })
      assert('payment initiate', payInit.status === 200, payInit.json.message)
      const paymentId = payInit.json.data?.id

      if (paymentId) {
        const confirm = await req('POST', `/payments/${paymentId}/confirm`, {
          token: customer.token,
        })
        assert('demo payment SUCCESS', confirm.status === 200, confirm.json.message)
      }

      const custOrders = await req('GET', '/orders', { token: customer.token })
      assert(
        'customer sees order',
        (custOrders.json.data || []).some((o) => o.id === orderId),
        custOrders.json.message,
      )

      const vendorOrders = await req('GET', '/orders', { token: seller.token })
      assert(
        'vendor sees relevant order',
        (vendorOrders.json.data || []).some((o) => o.id === orderId),
        vendorOrders.json.message,
      )

      const adminOrders = await req('GET', '/admin/orders', { token: admin.token })
      const adminList = adminOrders.json.data?.items || adminOrders.json.data || []
      assert(
        'admin sees order',
        Array.isArray(adminList) && adminList.some((o) => o.id === orderId),
        adminOrders.json.message,
      )

      const commissions = await req('GET', '/admin/commissions', { token: admin.token })
      assert('admin commissions readable', commissions.status === 200, commissions.json.message)
    }
  }

  // Vendor can list own products
  {
    const vp = await req('GET', '/vendors/me/products', { token: seller.token })
    assert('vendor products list', vp.status === 200, vp.json.message)
  }

  // Categories public
  {
    const cats = await req('GET', '/products/categories')
    assert('categories public', cats.status === 200 && (cats.json.data || []).length > 0, cats.json.message)
  }

  console.log(fails === 0 ? '\nAll smoke checks passed.' : `\n${fails} check(s) failed.`)
  process.exit(fails === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error('Smoke test crashed:', err.message)
  process.exit(1)
})
