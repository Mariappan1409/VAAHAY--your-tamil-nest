/**
 * Verify: seed:clean residual, cart qty/stock, multi-vendor orders, notifications
 */
import '../config/loadEnv.js'
import { SEED_PRODUCT_SKUS } from './seed-product-skus.js'
import { createClient } from '@supabase/supabase-js'

const BASE = `http://127.0.0.1:${process.env.PORT || 5000}/api`
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

let fails = 0
const assert = (label, cond, detail = '') => {
  console.log(cond ? ` PASS  ${label}` : ` FAIL  ${label}${detail ? ' — ' + detail : ''}`)
  if (!cond) fails++
}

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

async function login(email, password) {
  const { status, json } = await req('POST', '/auth/login', { body: { email, password } })
  if (status !== 200 || !json.data?.token) throw new Error(`${email}: ${json.message}`)
  return { token: json.data.token, user: json.data.user || json.data.profile }
}

async function main() {
  console.log('\n=== VAAHAY verification ===\n')

  // A) seed products gone
  const { data: seededLeft } = await supabase.from('products').select('id, sku').in('sku', SEED_PRODUCT_SKUS)
  assert('TEST A seeded products removed', (seededLeft || []).length === 0, `left=${seededLeft?.length}`)

  const { count: productTableExists } = await supabase.from('products').select('id', { count: 'exact', head: true })
  assert('TEST A products table still exists', productTableExists !== null && productTableExists !== undefined)

  // Ensure two APPROVED products from different vendors for multi-vendor test
  const admin = await login('admin@vaahay.com', 'Admin@123')
  const cats = await req('GET', '/products/categories')
  const catId = cats.json.data?.[0]?.id

  const { data: vendors } = await supabase
    .from('vendors')
    .select('id, store_name, status')
    .eq('status', 'APPROVED')
    .limit(2)

  assert('have at least 2 approved vendors', (vendors || []).length >= 2, String(vendors?.length))

  const stamp = Date.now()
  const created = []
  for (let i = 0; i < 2; i++) {
    const v = vendors[i]
    const { data: p, error } = await supabase
      .from('products')
      .insert({
        name: `Verify Product ${i + 1} ${stamp}`,
        slug: `verify-p${i + 1}-${stamp}`,
        description: 'verification product',
        price: 100 + i * 50,
        stock: 3,
        category_id: catId,
        vendor_id: v.id,
        status: 'APPROVED',
        sku: `VERIFY-${stamp}-${i + 1}`,
      })
      .select()
      .single()
    if (error) throw error
    created.push(p)
  }

  const customer = await login('aanya@vaahay.com', 'Customer@123')
  const seller = await login('seller@vaahay.com', 'Seller@123')

  // E/F cart quantity + stock
  await req('DELETE', '/cart', { token: customer.token })
  const add1 = await req('POST', '/cart/items', {
    token: customer.token,
    body: { product_id: created[0].id, quantity: 1 },
  })
  assert('TEST E add to cart', add1.status === 201 || add1.status === 200, add1.json.message)

  const up2 = await req('PUT', `/cart/items/${add1.json.data.id}`, {
    token: customer.token,
    body: { quantity: 2 },
  })
  assert('TEST E qty -> 2', up2.status === 200 && up2.json.data?.quantity === 2, JSON.stringify(up2.json))

  const up3 = await req('PUT', `/cart/items/${add1.json.data.id}`, {
    token: customer.token,
    body: { quantity: 3 },
  })
  assert('TEST E qty -> 3', up3.status === 200 && up3.json.data?.quantity === 3)

  const up4 = await req('PUT', `/cart/items/${add1.json.data.id}`, {
    token: customer.token,
    body: { quantity: 4 },
  })
  assert('TEST F stock blocks qty 4', up4.status === 422, `status=${up4.status}`)

  const down2 = await req('PUT', `/cart/items/${add1.json.data.id}`, {
    token: customer.token,
    body: { quantity: 2 },
  })
  assert('TEST E qty -> 2 again', down2.status === 200 && down2.json.data?.quantity === 2)

  const down0 = await req('PUT', `/cart/items/${add1.json.data.id}`, {
    token: customer.token,
    body: { quantity: 0 },
  })
  assert('TEST E qty 0 removes', down0.status === 200, down0.json.message)

  const cartEmpty = await req('GET', '/cart', { token: customer.token })
  assert(
    'TEST E cart empty after remove',
    (cartEmpty.json.data?.items || []).length === 0,
    String(cartEmpty.json.data?.items?.length),
  )

  // Rebuild multi-vendor cart
  await req('POST', '/cart/items', { token: customer.token, body: { product_id: created[0].id, quantity: 1 } })
  await req('POST', '/cart/items', { token: customer.token, body: { product_id: created[1].id, quantity: 1 } })

  const { data: addr } = await supabase
    .from('addresses')
    .select('id')
    .eq('user_id', (await req('GET', '/auth/me', { token: customer.token })).json.data.id)
    .limit(1)
    .maybeSingle()

  let addressId = addr?.id
  if (!addressId) {
    const a = await req('POST', '/addresses', {
      token: customer.token,
      body: {
        full_name: 'Aanya',
        phone: '9999999999',
        address_line1: '1 Test St',
        city: 'Chennai',
        state: 'TN',
        postal_code: '600001',
        country: 'India',
      },
    })
    addressId = a.json.data?.id
  }

  const order = await req('POST', '/orders', {
    token: customer.token,
    body: { address_id: addressId, payment_method: 'other' },
  })
  assert('TEST C one order created', order.status === 201, order.json.message)
  const orderId = order.json.data?.id
  const orderNumber = order.json.data?.order_number

  // Pay
  const payInit = await req('POST', '/payments/initiate', {
    token: customer.token,
    body: { order_id: orderId, method: 'other' },
  })
  const paymentId = payInit.json.data?.id
  const payConfirm = await req('POST', `/payments/${paymentId}/confirm`, { token: customer.token })
  assert('payment confirmed', payConfirm.status === 200, payConfirm.json.message)

  // Customer notifications
  const custNotif = await req('GET', '/notifications', { token: customer.token })
  const cItems = custNotif.json.data || []
  assert('TEST D customer has notifications', cItems.length > 0, `count=${cItems.length}`)
  assert(
    'TEST D customer order placed notif',
    cItems.some((n) => /placed/i.test(n.message || n.title)),
    cItems.map((n) => n.title).join('|'),
  )
  assert(
    'TEST D customer payment/confirm notif',
    cItems.some((n) => /payment|confirmed/i.test(`${n.title} ${n.message}`)),
  )

  // Admin notifications (own only)
  const adminNotif = await req('GET', '/admin/notifications', { token: admin.token })
  const aItems = adminNotif.json.data || []
  assert('TEST D admin notifications private list', adminNotif.status === 200)
  assert(
    'TEST D admin new order notif',
    aItems.some((n) => /new order/i.test(`${n.title} ${n.message}`) && (n.message || '').includes(orderNumber)),
    aItems.slice(0, 5).map((n) => n.title).join('|'),
  )

  // Vendor views — find which vendor owns which product
  const { data: sellerVendor } = await supabase
    .from('vendors')
    .select('id')
    .eq('profile_id', (await req('GET', '/auth/me', { token: seller.token })).json.data.id)
    .maybeSingle()

  // Login as owners of created[0] and created[1]
  // Use service to get profile emails is hard — instead query order items filter via API as each vendor profile.
  // Create tokens by looking up vendor profile auth — use vendor me/orders for seller if they own one product.

  // Fetch order as customer — one order two items
  const custOrder = await req('GET', `/orders/${orderId}`, { token: customer.token })
  assert('TEST C customer sees one order', custOrder.status === 200)
  assert(
    'TEST C customer sees both items',
    (custOrder.json.data?.items || []).length === 2,
    `items=${custOrder.json.data?.items?.length}`,
  )

  // Admin sees full order
  const adminOrders = await req('GET', '/admin/orders?limit=5', { token: admin.token })
  const adminHit = (adminOrders.json.data || []).find((o) => o.id === orderId)
  assert('TEST C admin sees order', Boolean(adminHit))
  assert(
    'TEST C admin sees both vendors/items',
    (adminHit?.order_items || []).length === 2,
    `items=${adminHit?.order_items?.length}`,
  )

  // Impersonate via vendor tokens: get vendor profiles for created products
  for (let i = 0; i < 2; i++) {
    const { data: vrow } = await supabase
      .from('vendors')
      .select('id, profile_id, profiles(email)')
      .eq('id', created[i].vendor_id)
      .single()

    // We may not know password — use order_items API via service role check + seller if matches
    const ownItems = await supabase
      .from('order_items')
      .select('id, product_id, vendor_id')
      .eq('order_id', orderId)
      .eq('vendor_id', created[i].vendor_id)

    assert(
      `TEST C vendor ${i + 1} owns only their item in DB`,
      (ownItems.data || []).length === 1 && ownItems.data[0].product_id === created[i].id,
      JSON.stringify(ownItems.data),
    )
  }

  // If seller owns one of the products, test vendor API filter + status update
  const ownedBySeller = created.find((p) => p.vendor_id === sellerVendor?.id)
  if (ownedBySeller) {
    const vOrders = await req('GET', '/orders', { token: seller.token })
    const vHit = (vOrders.json.data || []).find((o) => o.id === orderId)
    assert('TEST B vendor sees order', Boolean(vHit))
    assert(
      'TEST B vendor only own items',
      (vHit?.items || []).every((it) => it.vendor_id === sellerVendor.id),
      JSON.stringify(vHit?.items),
    )
    const adv = await req('PUT', `/orders/${orderId}/status`, {
      token: seller.token,
      body: { status: 'PROCESSING' },
    })
    assert('TEST B vendor can process', adv.status === 200, adv.json.message)
  } else {
    // Use admin status update then check customer notif
    const adv = await req('PUT', `/admin/orders/${orderId}/status`, {
      token: admin.token,
      body: { status: 'SHIPPED' },
    })
    assert('admin can process order', adv.status === 200, adv.json.message)
  }

  const afterStatus = await req('GET', '/notifications', { token: customer.token })
  assert(
    'TEST D status change notification',
    (afterStatus.json.data || []).some((n) => /shipped|processing|confirmed/i.test(`${n.title} ${n.message}`)),
  )

  // Mark read
  const unreadBefore = afterStatus.json.unreadCount
  const firstUnread = (afterStatus.json.data || []).find((n) => !n.read)
  if (firstUnread) {
    const mk = await req('PUT', `/notifications/${firstUnread.id}/read`, { token: customer.token })
    assert('mark notification read', mk.status === 200)
    const afterRead = await req('GET', '/notifications', { token: customer.token })
    assert(
      'TEST D unread decreases',
      afterRead.json.unreadCount === Math.max(0, (unreadBefore || 1) - 1),
      `before=${unreadBefore} after=${afterRead.json.unreadCount}`,
    )
  }

  // G persist cart again
  await req('DELETE', '/cart', { token: customer.token })
  const addG = await req('POST', '/cart/items', {
    token: customer.token,
    body: { product_id: created[0].id, quantity: 2 },
  })
  const cartG = await req('GET', '/cart', { token: customer.token })
  assert(
    'TEST G cart persists qty 2',
    cartG.json.data?.items?.[0]?.quantity === 2,
    JSON.stringify(cartG.json.data?.items),
  )

  // cleanup verification products (safe by VERIFY sku prefix)
  await supabase.from('cart_items').delete().in('product_id', created.map((p) => p.id))
  await supabase.from('order_items').delete().eq('order_id', orderId)
  await supabase.from('payments').delete().eq('order_id', orderId)
  await supabase.from('orders').delete().eq('id', orderId)
  await supabase.from('products').delete().in('id', created.map((p) => p.id))

  console.log(`\nDone. failures=${fails}\n`)
  process.exit(fails ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
