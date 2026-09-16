/**
 * Extended smoke: vendor register, admin product, cart, checkout, payment
 */
import '../config/loadEnv.js'

const BASE = `http://127.0.0.1:${process.env.PORT || 5000}/api`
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
  if (status !== 200 || !json.data?.token) throw new Error(`${email} login: ${json.message}`)
  const me = await req('GET', '/auth/me', { token: json.data.token })
  if (me.status !== 200) throw new Error(`${email} /me: ${me.json.message}`)
  return { token: json.data.token, profile: me.json.data }
}

async function main() {
  const stamp = Date.now()
  const email = `v${stamp.toString(36)}@mailinator.com`

  // 1) Vendor registration
  const reg = await req('POST', '/auth/register', {
    body: { name: 'New Craft Seller', email, password: 'Vendor@123', phone: '9998887777', role: 'vendor' },
  })
  assert('vendor auth register', reg.status === 201 || reg.status === 200, reg.json.message)

  const vendorLogin = await login(email, 'Vendor@123')
  assert('vendor role after register', vendorLogin.profile.role === 'vendor', vendorLogin.profile.role)

  const vreg = await req('POST', '/vendors/register', {
    token: vendorLogin.token,
    body: {
      store_name: `Craft House ${stamp}`,
      business_type: 'Handmade',
      gst_number: 'GST' + stamp,
      address: '12 Temple Street',
      city: 'Madurai',
      state: 'TN',
      country: 'India',
    },
  })
  assert('vendor store register', vreg.status === 201, vreg.json.message)
  assert('vendor status PENDING', vreg.json.data?.status === 'PENDING', vreg.json.data?.status)

  // 2) Admin approve vendor
  const admin = await login('admin@vaahay.com', 'Admin@123')
  const approve = await req('PUT', `/admin/vendors/${vreg.json.data.id}/status`, {
    token: admin.token,
    body: { status: 'APPROVED' },
  })
  assert('admin approve vendor', approve.status === 200 && approve.json.data?.status === 'APPROVED', approve.json.message)

  // 3) Admin create product (no vendor_id)
  const cats = await req('GET', '/products/categories')
  const catId = cats.json.data?.[0]?.id
  const adminProd = await req('POST', '/admin/products', {
    token: admin.token,
    body: {
      name: `Admin Platform Product ${stamp}`,
      description: 'Created by super admin',
      category_id: catId,
      price: 499,
      stock: 20,
      images: ['https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600'],
    },
  })
  assert('admin create product', adminProd.status === 201, adminProd.json.message)
  assert('admin product APPROVED', adminProd.json.data?.status === 'APPROVED', adminProd.json.data?.status)

  const pub = await req('GET', `/products?search=Admin+Platform+Product+${stamp}`)
  assert(
    'admin product public',
    (pub.json.data?.items || []).some((p) => p.id === adminProd.json.data.id),
    pub.json.message,
  )

  // 4) Customer cart + checkout
  const customer = await login('aanya@vaahay.com', 'Customer@123')
  // clear cart first
  await req('DELETE', '/cart', { token: customer.token })

  const add1 = await req('POST', '/cart/items', {
    token: customer.token,
    body: { product_id: adminProd.json.data.id, quantity: 1 },
  })
  assert('add to cart', add1.status === 200 || add1.status === 201, add1.json.message)

  const cart1 = await req('GET', '/cart', { token: customer.token })
  const qty1 = (cart1.json.data?.items || []).reduce((s, i) => s + i.quantity, 0)
  assert('cart qty = 1', qty1 === 1, String(qty1))

  const add2 = await req('POST', '/cart/items', {
    token: customer.token,
    body: { product_id: adminProd.json.data.id, quantity: 1 },
  })
  assert('increment cart', add2.status === 200 || add2.status === 201, add2.json.message)
  const cart2 = await req('GET', '/cart', { token: customer.token })
  const qty2 = (cart2.json.data?.items || []).reduce((s, i) => s + i.quantity, 0)
  assert('cart qty = 2', qty2 === 2, String(qty2))

  const stockBefore = adminProd.json.data.stock

  const order = await req('POST', '/orders', {
    token: customer.token,
    body: {
      shipping_address: {
        full_name: 'Aanya Raman',
        phone: '5550100',
        address_line1: '12 Market Street',
        city: 'Chennai',
        state: 'TN',
        postal_code: '600001',
        country: 'India',
      },
    },
  })
  assert('create order', order.status === 201 || order.status === 200, order.json.message)
  const orderId = order.json.data?.id

  const pay = await req('POST', '/payments/initiate', {
    token: customer.token,
    body: { order_id: orderId, method: 'other' },
  })
  assert('payment initiate', pay.status === 200 && pay.json.data?.id, pay.json.message)

  const confirm = await req('POST', `/payments/${pay.json.data.id}/confirm`, { token: customer.token })
  assert('demo payment SUCCESS', confirm.status === 200, confirm.json.message)

  const paidOrder = await req('GET', `/orders/${orderId}`, { token: customer.token })
  assert(
    'order PAID',
    paidOrder.json.data?.payment_status === 'PAID' || paidOrder.json.data?.order?.payment_status === 'PAID',
    JSON.stringify(paidOrder.json.data?.payment_status),
  )

  const stockCheck = await req('GET', `/products/${adminProd.json.data.id}`)
  const stockAfter = stockCheck.json.data?.stock
  assert('stock decreased by 2', stockAfter === stockBefore - 2, `before=${stockBefore} after=${stockAfter}`)

  // address create with schema fields
  const addr = await req('POST', '/addresses', {
    token: customer.token,
    body: {
      full_name: 'Aanya Raman',
      phone: '5550100',
      line1: '99 Lake View',
      city: 'Chennai',
      state: 'TN',
      pincode: '600002',
      country: 'India',
      is_default: true,
    },
  })
  assert('address create aliases', addr.status === 201, addr.json.message)

  console.log(fails === 0 ? '\nAll extended checks passed.' : `\n${fails} check(s) failed.`)
  process.exit(fails === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error('Crash:', e.message)
  process.exit(1)
})
