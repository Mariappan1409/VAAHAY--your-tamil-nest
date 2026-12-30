/**
 * Launches a complete isolated local VAAHAY test environment for live browser E2E testing:
 * - Schema-enforcing Supabase PostgREST + Storage server
 * - Local Firebase Auth emulator + browser test sign-in bridge (port 5056)
 * - Real Express API server (port 5055)
 * - Real Vite dev server (port 5175) running unmodified React app
 *
 * Pre-seeds isolated test accounts for Customer, Pending Vendor, Approved Vendors A & B, and Super Admin.
 */

import http from 'http'
import crypto from 'crypto'
import { spawn } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'
import { startMockSupabaseServer } from './mockSupabaseServer.js'
import { startMockFirebaseAuth } from './mockFirebaseAuth.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '../..')

const API_PORT = 5055
const AUTH_BRIDGE_PORT = 5056
const FRONTEND_PORT = 5175

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

async function main() {
  const mockSupabase = await startMockSupabaseServer()
  const mockFirebase = await startMockFirebaseAuth('vaahay-test-project')

  process.env.SUPABASE_URL = mockSupabase.url
  process.env.SUPABASE_SECRET_KEY = 'test-service-role-secret-key'
  process.env.CLIENT_URL = `http://127.0.0.1:${FRONTEND_PORT},http://localhost:${FRONTEND_PORT}`
  process.env.SITE_URL = `http://127.0.0.1:${FRONTEND_PORT}`
  process.env.FIREBASE_AUTH_EMULATOR_HOST = mockFirebase.host
  process.env.FIREBASE_PROJECT_ID = mockFirebase.projectId
  process.env.FIREBASE_CLIENT_EMAIL = mockFirebase.clientEmail
  process.env.FIREBASE_PRIVATE_KEY = mockFirebase.privateKey
  process.env.NODE_ENV = 'development'

  // Seed sample images into mock Supabase storage so images load with real HTTP 200
  mockSupabase.storage.set('banners/hero-1.png', { buffer: PNG_1X1, contentType: 'image/png' })
  mockSupabase.storage.set('products/lamp.png', { buffer: PNG_1X1, contentType: 'image/png' })
  mockSupabase.storage.set('products/oil.png', { buffer: PNG_1X1, contentType: 'image/png' })
  mockSupabase.storage.set('products/vaahay-box.png', { buffer: PNG_1X1, contentType: 'image/png' })

  const accounts = new Map() // email -> { uid, email, password, displayName, emailVerified, providerData }

  function registerTestAccount({ uid, email, password, displayName, role, vendorData = null }) {
    const lower = email.toLowerCase()
    accounts.set(lower, {
      uid,
      email: lower,
      password,
      displayName,
      emailVerified: true,
      providerData: [{ providerId: 'password' }],
    })
    mockFirebase.registerUser({ uid, email: lower, emailVerified: true, name: displayName })

    const profileId = crypto.randomUUID()
    mockSupabase.db.profiles.push({
      id: profileId,
      auth_user_id: null,
      firebase_uid: uid,
      email: lower,
      full_name: displayName,
      phone: '9876543210',
      avatar_url: null,
      role,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })

    let vendor = null
    if (vendorData) {
      vendor = {
        id: crypto.randomUUID(),
        profile_id: profileId,
        store_name: vendorData.store_name,
        store_slug: vendorData.store_slug,
        description: vendorData.description || 'Authentic Tamil Nadu store',
        logo_url: null,
        banner_url: null,
        country: 'India',
        state: 'Tamil Nadu',
        city: vendorData.city || 'Chennai',
        address: '12 Heritage Road',
        business_type: vendorData.business_type || 'Artisan',
        business_name: vendorData.store_name,
        tax_number: '33AAAAA0000A1Z5',
        status: vendorData.status || 'APPROVED',
        rejection_reason: null,
        commission_rate: vendorData.commission_rate ?? 10,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
      mockSupabase.db.vendors.push(vendor)
    }

    return { profileId, vendor }
  }

  // Seed test accounts
  const admin = registerTestAccount({
    uid: 'fb_test_admin',
    email: 'superadmin@vaahay.test',
    password: 'Password@123',
    displayName: 'Kavya SuperAdmin',
    role: 'super_admin',
    vendorData: {
      store_name: 'VAAHAY Official',
      store_slug: 'vaahay-official',
      description: 'Platform-owned VAAHAY goods',
      status: 'APPROVED',
      commission_rate: 0,
    },
  })

  const sellerA = registerTestAccount({
    uid: 'fb_test_sellera',
    email: 'sellera@vaahay.test',
    password: 'Password@123',
    displayName: 'Senthil Looms',
    role: 'vendor',
    vendorData: {
      store_name: 'Kanchipuram Craft House',
      store_slug: 'kanchipuram-craft-house',
      city: 'Kanchipuram',
      business_type: 'Handloom',
      status: 'APPROVED',
    },
  })

  const sellerB = registerTestAccount({
    uid: 'fb_test_sellerb',
    email: 'sellerb@vaahay.test',
    password: 'Password@123',
    displayName: 'Lakshmi Botanicals',
    role: 'vendor',
    vendorData: {
      store_name: 'Nilgiri Natural Oils',
      store_slug: 'nilgiri-natural-oils',
      city: 'Ooty',
      business_type: 'Wellness',
      status: 'APPROVED',
    },
  })

  registerTestAccount({
    uid: 'fb_test_pending',
    email: 'pending@vaahay.test',
    password: 'Password@123',
    displayName: 'Arjun Pending',
    role: 'vendor',
    vendorData: {
      store_name: 'Madurai Brass Works',
      store_slug: 'madurai-brass-works',
      city: 'Madurai',
      business_type: 'Metalcraft',
      status: 'PENDING',
    },
  })

  const customer = registerTestAccount({
    uid: 'fb_test_customer',
    email: 'customer@vaahay.test',
    password: 'Password@123',
    displayName: 'Ananya Customer',
    role: 'customer',
  })

  // Seed categories
  const catHeritageId = crypto.randomUUID()
  const catWellnessId = crypto.randomUUID()
  mockSupabase.db.categories.push(
    {
      id: catHeritageId,
      name: 'Tamil Heritage',
      slug: 'tamil-heritage',
      description: 'Handcrafted bronze, brass, and handloom crafts.',
      image_url: `${mockSupabase.url}/storage/v1/object/public/products/lamp.png`,
      parent_id: null,
      sort_order: 1,
      is_active: true,
      created_at: new Date().toISOString(),
    },
    {
      id: catWellnessId,
      name: 'Wellness',
      slug: 'wellness',
      description: 'Traditional cold-pressed oils and Siddha wellness.',
      image_url: `${mockSupabase.url}/storage/v1/object/public/products/oil.png`,
      parent_id: null,
      sort_order: 2,
      is_active: true,
      created_at: new Date().toISOString(),
    },
  )

  // Seed banner
  mockSupabase.db.banners.push({
    id: crypto.randomUUID(),
    title: 'Tamil Heritage Crafts',
    description: 'Discover handcrafted brass lamps, textiles, and pure wellness oils.',
    image_url: `${mockSupabase.url}/storage/v1/object/public/banners/hero-1.png`,
    cta_text: 'Shop Collection',
    cta_link: '/shop',
    sort_order: 0,
    is_active: true,
    start_date: null,
    end_date: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })

  // Seed 3 approved products (Seller A, Seller B, VAAHAY Official) + 1 pending product
  const prodAId = crypto.randomUUID()
  const prodBId = crypto.randomUUID()
  const prodCId = crypto.randomUUID()
  const prodPendingId = crypto.randomUUID()

  mockSupabase.db.products.push(
    {
      id: prodAId,
      vendor_id: sellerA.vendor.id,
      category_id: catHeritageId,
      name: 'Kumbakonam Brass Vilakku',
      slug: 'kumbakonam-brass-vilakku',
      short_description: 'Hand-cast traditional Tamil oil lamp.',
      description: 'Authentic solid brass vilakku made by master artisans in Kanchipuram.',
      sku: 'KCH-001',
      price: 1200,
      compare_price: 1500,
      stock: 5,
      low_stock_threshold: 5,
      weight: 1.2,
      status: 'APPROVED',
      rejection_reason: null,
      country_of_origin: 'India',
      is_featured: true,
      created_at: '2026-10-01T10:00:00.000Z',
      updated_at: '2026-10-01T10:00:00.000Z',
    },
    {
      id: prodBId,
      vendor_id: sellerB.vendor.id,
      category_id: catWellnessId,
      name: 'Nilgiri Eucalyptus Oil',
      slug: 'nilgiri-eucalyptus-oil',
      short_description: 'Steam-distilled pure mountain eucalyptus oil.',
      description: '100% pure essential oil harvested sustainably from the Nilgiri hills.',
      sku: 'NNO-001',
      price: 450,
      compare_price: 550,
      stock: 8,
      low_stock_threshold: 5,
      weight: 0.25,
      status: 'APPROVED',
      rejection_reason: null,
      country_of_origin: 'India',
      is_featured: true,
      created_at: '2026-10-02T10:00:00.000Z',
      updated_at: '2026-10-02T10:00:00.000Z',
    },
    {
      id: prodCId,
      vendor_id: admin.vendor.id,
      category_id: catHeritageId,
      name: 'VAAHAY Heritage Gift Box',
      slug: 'vaahay-heritage-gift-box',
      short_description: 'Curated platform-owned Tamil festive gift box.',
      description: 'Official VAAHAY curated gift box fulfilled directly by the platform.',
      sku: 'VAAH-001',
      price: 850,
      compare_price: 1000,
      stock: 10,
      low_stock_threshold: 5,
      weight: 1.5,
      status: 'APPROVED',
      rejection_reason: null,
      country_of_origin: 'India',
      is_featured: true,
      created_at: '2026-10-03T10:00:00.000Z',
      updated_at: '2026-10-03T10:00:00.000Z',
    },
    {
      id: prodPendingId,
      vendor_id: sellerA.vendor.id,
      category_id: catHeritageId,
      name: 'Handwoven Silk Angavastram',
      slug: 'handwoven-silk-angavastram',
      short_description: 'Awaiting Super Admin approval.',
      description: 'Pure mulberry silk angavastram with zari border.',
      sku: 'KCH-002',
      price: 2200,
      compare_price: null,
      stock: 4,
      low_stock_threshold: 5,
      weight: 0.4,
      status: 'PENDING_REVIEW',
      rejection_reason: null,
      country_of_origin: 'India',
      is_featured: false,
      created_at: '2026-10-04T10:00:00.000Z',
      updated_at: '2026-10-04T10:00:00.000Z',
    },
  )

  mockSupabase.db.product_images.push(
    { id: crypto.randomUUID(), product_id: prodAId, image_url: `${mockSupabase.url}/storage/v1/object/public/products/lamp.png`, alt_text: 'Brass Vilakku', sort_order: 0, is_primary: true },
    { id: crypto.randomUUID(), product_id: prodBId, image_url: `${mockSupabase.url}/storage/v1/object/public/products/oil.png`, alt_text: 'Eucalyptus Oil', sort_order: 0, is_primary: true },
    { id: crypto.randomUUID(), product_id: prodCId, image_url: `${mockSupabase.url}/storage/v1/object/public/products/vaahay-box.png`, alt_text: 'VAAHAY Gift Box', sort_order: 0, is_primary: true },
  )

  // Seed one default address for test customer
  mockSupabase.db.addresses.push({
    id: crypto.randomUUID(),
    user_id: customer.profileId,
    full_name: 'Ananya Customer',
    phone: '9876543210',
    address_line1: '42 Mylapore Tank Road',
    address_line2: null,
    city: 'Chennai',
    state: 'Tamil Nadu',
    country: 'India',
    postal_code: '600004',
    is_default: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })

  // Start browser auth bridge on port 5056
  const authBridge = http.createServer(async (req, res) => {
    let raw = ''
    for await (const c of req) raw += c
    const body = raw ? JSON.parse(raw) : {}
    const ep = (req.url || '').replace(/^\/__test_auth/, '')

    const sendJson = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(data))
    }

    if (ep === '/signin') {
      const email = String(body.email || '').toLowerCase().trim()
      const acc = accounts.get(email)
      if (!acc || acc.password !== body.password) {
        return sendJson(401, { code: 'auth/invalid-credential', message: 'Invalid email or password.' })
      }
      const token = mockFirebase.mintToken({
        uid: acc.uid,
        email: acc.email,
        emailVerified: acc.emailVerified,
        name: acc.displayName,
      })
      return sendJson(200, { ...acc, token })
    }

    if (ep === '/signup') {
      const email = String(body.email || '').toLowerCase().trim()
      if (!email || !body.password || body.password.length < 6) {
        return sendJson(400, { code: 'auth/weak-password', message: 'Password must be at least 6 characters.' })
      }
      if (accounts.has(email)) {
        return sendJson(409, { code: 'auth/email-already-in-use', message: 'An account with this email already exists.' })
      }
      const uid = `fb_new_${crypto.randomBytes(4).toString('hex')}`
      const acc = {
        uid,
        email,
        password: body.password,
        displayName: email.split('@')[0],
        emailVerified: false,
        providerData: [{ providerId: 'password' }],
      }
      accounts.set(email, acc)
      mockFirebase.registerUser({ uid, email, emailVerified: false, name: acc.displayName })
      const token = mockFirebase.mintToken({
        uid,
        email,
        emailVerified: false,
        name: acc.displayName,
      })
      return sendJson(200, { ...acc, token })
    }

    if (ep === '/google') {
      const email = 'google.customer@vaahay.test'
      let acc = accounts.get(email)
      if (!acc) {
        const uid = 'fb_google_cust'
        acc = {
          uid,
          email,
          password: null,
          displayName: 'Google Shopper',
          emailVerified: true,
          providerData: [{ providerId: 'google.com' }],
        }
        accounts.set(email, acc)
        mockFirebase.registerUser({ uid, email, emailVerified: true, name: acc.displayName })
      }
      const token = mockFirebase.mintToken({
        uid: acc.uid,
        email: acc.email,
        emailVerified: true,
        name: acc.displayName,
      })
      return sendJson(200, { ...acc, token })
    }

    if (ep === '/reset-request') {
      return sendJson(200, { ok: true })
    }

    if (ep === '/reset-confirm') {
      if (!body.oobCode || body.oobCode === 'invalid') {
        return sendJson(400, { code: 'auth/invalid-action-code', message: 'This reset link is invalid.' })
      }
      return sendJson(200, { ok: true })
    }

    if (ep === '/shutdown') {
      sendJson(200, { ok: true })
      setTimeout(() => shutdown(), 50)
      return
    }

    return sendJson(404, { message: 'Unknown auth bridge endpoint' })
  })

  await new Promise((resolve) => authBridge.listen(AUTH_BRIDGE_PORT, '127.0.0.1', resolve))

  // Start real Express API on port 5055
  const { createApp } = await import('../../server/app.js')
  const app = createApp()
  await new Promise((resolve) => app.listen(API_PORT, '127.0.0.1', resolve))

  // Start real Vite dev server on port 5175 using vite.test.config.js
  const viteBin = path.resolve(rootDir, 'node_modules/vite/bin/vite.js')
  const viteProc = spawn(
    process.execPath,
    [viteBin, '--config', path.resolve(__dirname, 'vite.test.config.js')],
    {
      cwd: rootDir,
      stdio: 'inherit',
      env: {
        ...process.env,
        TEST_API_PORT: String(API_PORT),
        TEST_AUTH_PORT: String(AUTH_BRIDGE_PORT),
      },
    },
  )

  console.log(`[TEST-HARNESS] Mock Supabase: ${mockSupabase.url}`)
  console.log(`[TEST-HARNESS] Express API:   http://127.0.0.1:${API_PORT}`)
  console.log(`[TEST-HARNESS] Auth Bridge:   http://127.0.0.1:${AUTH_BRIDGE_PORT}`)
  console.log(`[TEST-HARNESS] Frontend App:  http://127.0.0.1:${FRONTEND_PORT}`)
  console.log('[TEST-HARNESS] Accounts (all password: Password@123):')
  console.log('  Customer:       customer@vaahay.test')
  console.log('  Pending Vendor: pending@vaahay.test')
  console.log('  Seller A:       sellera@vaahay.test')
  console.log('  Seller B:       sellerb@vaahay.test')
  console.log('  Super Admin:    superadmin@vaahay.test')

  function shutdown() {
    viteProc.kill()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

main().catch((err) => {
  console.error('[TEST-HARNESS] Fatal:', err)
  process.exit(1)
})
