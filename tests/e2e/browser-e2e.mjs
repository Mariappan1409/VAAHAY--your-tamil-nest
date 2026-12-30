/**
 * Real Chrome End-to-End Browser Verification Suite for VAAHAY
 *
 * Drives real Google Chrome (via playwright-core) against the live React + Express app
 * launched by tests/harness/startTestApp.js (http://127.0.0.1:5175).
 *
 * Tests EVERY role (Guest, Customer, Pending Vendor, Approved Vendor, Super Admin),
 * EVERY module, forms, modals, file uploads, reload persistence, multi-vendor order
 * ownership, SEO tags, console/network hygiene, and desktop + mobile responsive layouts.
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '../..')
const BASE_URL = 'http://127.0.0.1:5175'

const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean)

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate
  }
  throw new Error('No Chrome/Edge/Chromium executable found. Set CHROME_PATH env var.')
}

async function waitForUrl(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url)
      if (res.ok) return true
    } catch {
      /* waiting */
    }
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`Timed out waiting for ${url}`)
}

async function isAlreadyRunning(url) {
  try {
    const res = await fetch(url)
    return res.ok
  } catch {
    return false
  }
}

const results = []
async function step(name, fn) {
  const start = Date.now()
  try {
    await fn()
    const ms = Date.now() - start
    console.log(`  PASS  ${name} (${ms}ms)`)
    results.push({ name, status: 'PASS', ms })
  } catch (err) {
    const ms = Date.now() - start
    console.error(`  FAIL  ${name} (${ms}ms) -> ${err.message}`)
    results.push({ name, status: 'FAIL', ms, error: err.message })
    throw err
  }
}

async function main() {
  let harnessProc = null
  const alreadyUp = await isAlreadyRunning(`${BASE_URL}/api/health`)

  if (!alreadyUp) {
    console.log('[E2E] Starting isolated test app harness...')
    harnessProc = spawn(process.execPath, [path.resolve(rootDir, 'tests/harness/startTestApp.js')], {
      cwd: rootDir,
      stdio: 'pipe',
    })
    harnessProc.stderr.on('data', (d) => process.stderr.write(d))
    await waitForUrl(`${BASE_URL}/api/health`, 25000)
    await waitForUrl(BASE_URL, 25000)
  } else {
    console.log('[E2E] Connecting to running test app at', BASE_URL)
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vaahay-e2e-'))
  const testPngPath = path.join(tmpDir, 'test-upload.png')
  fs.writeFileSync(testPngPath, PNG_BYTES)

  const executablePath = findChromeExecutable()
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  })

  const pageErrors = []
  const consoleErrors = []
  const serverErrors = []

  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()

  page.on('pageerror', (err) => {
    pageErrors.push(`${page.url()}: ${err.message}`)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text()
      // Ignore expected 401/403/409 network logs triggered intentionally during negative tests
      if (!/status of (401|403|409|422)/.test(text)) {
        consoleErrors.push(`${page.url()}: ${text}`)
      }
    }
  })
  page.on('response', (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`)
    }
  })

  let createdOrderNumber = ''

  try {
    console.log('\n=== 1. PUBLIC STOREFRONT & SEO (DESKTOP) ===')

    await step('Homepage loads real banner, categories, approved products only, and SEO tags', async () => {
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
      await page.getByText('Tamil Heritage Crafts').waitFor({ timeout: 10000 })
      await page.getByText('Kumbakonam Brass Vilakku').first().waitFor()
      await page.getByText('Nilgiri Eucalyptus Oil').first().waitFor()
      await page.getByText('VAAHAY Heritage Gift Box').first().waitFor()

      // Pending product must NEVER appear on public homepage
      assert.equal(await page.getByText('Handwoven Silk Angavastram').count(), 0)

      // SEO verification
      const seo = await page.evaluate(() => ({
        title: document.title,
        robots: document.querySelector('meta[name="robots"]')?.getAttribute('content'),
        canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
        ogTitle: document.querySelector('meta[property="og:title"]')?.getAttribute('content'),
        overflow: document.documentElement.scrollWidth > window.innerWidth + 2,
      }))
      assert.match(seo.title, /VAAHAY/i)
      assert.equal(seo.robots, 'index, follow')
      assert.ok(seo.canonical?.startsWith(BASE_URL))
      assert.ok(seo.ogTitle)
      assert.equal(seo.overflow, false, 'Homepage should not horizontally overflow on desktop')
    })

    await step('Categories page renders category images and filters Shop on click', async () => {
      await page.goto(`${BASE_URL}/categories`, { waitUntil: 'networkidle' })
      await page.getByRole('heading', { name: 'Tamil Heritage' }).waitFor()
      const imgLoaded = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('main img'))
        return imgs.length > 0 && imgs.every((img) => img.complete && img.naturalWidth > 0)
      })
      assert.equal(imgLoaded, true, 'Category images must load cleanly')

      await page.getByRole('heading', { name: 'Tamil Heritage' }).click()
      await page.waitForURL(/\/shop\?category=/)
      await page.getByText('Kumbakonam Brass Vilakku').first().waitFor()
    })

    await step('Shop filters (All categories, search, price sorting, in-stock toggle) work end-to-end', async () => {
      const catSelect = page.locator('aside select, main select').first()
      await catSelect.selectOption('')
      await page.waitForTimeout(300)

      // Search
      const searchInput = page.locator('input[name="q"]')
      await searchInput.fill('Brass')
      await page.waitForTimeout(400)
      await page.getByText('Kumbakonam Brass Vilakku').first().waitFor()
      await searchInput.fill('')
      await page.waitForTimeout(400)

      // Sort Price: Low to high -> ₹450 Oil before ₹1,200 Vilakku
      const sortSelect = page.locator('select').nth(1)
      await sortSelect.selectOption('price-asc')
      await page.waitForTimeout(500)
      const firstPriceAsc = await page.locator('main h3').first().textContent()
      assert.match(firstPriceAsc || '', /Nilgiri Eucalyptus Oil/i)

      // Sort Price: High to low -> ₹1,200 Vilakku before ₹450 Oil
      await sortSelect.selectOption('price-desc')
      await page.waitForTimeout(500)
      const firstPriceDesc = await page.locator('main h3').first().textContent()
      assert.match(firstPriceDesc || '', /Kumbakonam Brass Vilakku/i)

      // Toggle in-stock only
      const inStockBox = page.getByLabel('In stock only')
      await inStockBox.click()
      await page.waitForURL(/inStock=1/)
      await page.waitForTimeout(300)
      assert.equal(await inStockBox.isChecked(), true, `In stock checkbox should be checked (url=${page.url()})`)
      await inStockBox.click()
      await page.waitForTimeout(300)
      assert.equal(await inStockBox.isChecked(), false, `In stock checkbox should uncheck (url=${page.url()})`)
    })

    await step('Product detail displays real category badge, JSON-LD, seller, and wishlist/cart actions', async () => {
      await page.getByRole('link', { name: 'Kumbakonam Brass Vilakku' }).first().click()
      await page.waitForURL(/\/shop\/[0-9a-f-]+/)
      await page.getByRole('heading', { level: 1, name: 'Kumbakonam Brass Vilakku' }).waitFor()
      await page.waitForFunction(() => Boolean(document.getElementById('vaahay-jsonld')))

      const badgeText = await page.locator('main').textContent()
      assert.match(badgeText || '', /Tamil Heritage/)
      assert.doesNotMatch(badgeText || '', /Uncategorized/)
      assert.match(badgeText || '', /Kanchipuram Craft House/)

      const jsonLd = await page.evaluate(() => {
        const el = document.getElementById('vaahay-jsonld')
        return el ? JSON.parse(el.textContent) : null
      })
      assert.equal(jsonLd?.['@type'], 'Product')
      assert.equal(jsonLd?.offers?.priceCurrency, 'INR')
      assert.equal(jsonLd?.offers?.price, '1200.00')

      await page.getByRole('button', { name: 'Wishlist' }).click()
      await page.getByRole('button', { name: 'Add to cart' }).click()
      await page.getByText('Added to cart.').waitFor()
    })

    await step('Public Contact form submits cleanly and NotFound page sets noindex', async () => {
      await page.goto(`${BASE_URL}/contact`, { waitUntil: 'networkidle' })
      await page.fill('input[name="name"]', 'Guest Tester')
      await page.fill('input[name="email"]', 'guest@vaahay.test')
      await page.fill('textarea[name="message"]', 'Checking contact form end to end delivery.')
      await page.getByRole('button', { name: 'Send Message' }).click()
      await page.getByText(/Message sent/i).waitFor()

      await page.goto(`${BASE_URL}/does-not-exist-page`, { waitUntil: 'networkidle' })
      await page.getByText('Page not found').waitFor()
      const robots = await page.evaluate(() =>
        document.querySelector('meta[name="robots"]')?.getAttribute('content'),
      )
      assert.equal(robots, 'noindex, nofollow')
    })

    console.log('\n=== 2. CUSTOMER AUTH, SECURITY REDIRECTS, CART, CHECKOUT, ORDERS, REVIEWS ===')

    await step('Customer registration works and invalid login shows error', async () => {
      await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' })
      await page.fill('input[name="name"]', 'Fresh Customer')
      await page.fill('input[name="email"]', 'fresh.customer@vaahay.test')
      await page.fill('input[name="phone"]', '9876501234')
      await page.fill('input[name="password"]', 'Password@123')
      await page.fill('input[name="confirmPassword"]', 'Password@123')
      await page.getByRole('button', { name: 'Register' }).click()
      await page.waitForURL(/\/verify-email/)
      await page.getByText(/Verify your email/i).waitFor()

      // Logout fresh user via profile
      await page.goto(`${BASE_URL}/profile`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: 'Logout' }).click()
      await page.waitForURL(/\/login/)

      // Invalid credentials test
      await page.fill('input[name="email"]', 'customer@vaahay.test')
      await page.fill('input[name="password"]', 'WrongPassword!')
      await page.getByRole('button', { name: 'Login' }).click()
      await page.getByText(/Invalid email or password/i).waitFor()

      // Forgot password flow
      await page.goto(`${BASE_URL}/forgot-password`, { waitUntil: 'networkidle' })
      await page.fill('input[name="email"]', 'customer@vaahay.test')
      await page.getByRole('button', { name: 'Send reset link' }).click()
      await page.getByText(/Password reset email sent/i).waitFor()

      // Google Sign-In flow + logout
      await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: /Google/i }).click()
      await page.waitForURL((url) => url.pathname === '/' || url.pathname === '/profile')
      await page.goto(`${BASE_URL}/profile`, { waitUntil: 'networkidle' })
      assert.equal(await page.inputValue('input[name="email"]'), 'google.customer@vaahay.test')
      await page.getByRole('button', { name: 'Logout' }).click()
      await page.waitForURL(/\/login/)
    })

    await step('Customer login persists across reload and blocks /admin and /vendor', async () => {
      await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' })
      await page.fill('input[name="email"]', 'customer@vaahay.test')
      await page.fill('input[name="password"]', 'Password@123')
      await page.getByRole('button', { name: 'Login' }).click()
      await page.waitForURL((url) => url.pathname === '/' || url.pathname === '/profile')

      await page.reload({ waitUntil: 'networkidle' })
      await page.goto(`${BASE_URL}/profile`, { waitUntil: 'networkidle' })
      assert.equal(await page.inputValue('input[name="email"]'), 'customer@vaahay.test')
      const robots = await page.evaluate(() =>
        document.querySelector('meta[name="robots"]')?.getAttribute('content'),
      )
      assert.equal(robots, 'noindex, nofollow')

      // Unauthorized routes redirect away
      await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' })
      await page.waitForURL(/\/admin\/login/)
      await page.goto(`${BASE_URL}/vendor`, { waitUntil: 'networkidle' })
      await page.waitForURL(/\/seller\/login/)
    })

    await step('Customer manages addresses (create, reload persistence, edit, delete)', async () => {
      await page.goto(`${BASE_URL}/addresses`, { waitUntil: 'networkidle' })
      await page.fill('input[name="full_name"]', 'Ananya Office')
      await page.fill('input[name="phone"]', '9123456789')
      await page.fill('input[name="line1"]', '99 Anna Nagar')
      await page.fill('input[name="city"]', 'Chennai')
      await page.fill('input[name="state"]', 'Tamil Nadu')
      await page.fill('input[name="postalCode"]', '600040')
      await page.getByRole('button', { name: 'Save address' }).click()
      await page.getByText('Address saved.').waitFor()
      await page.getByRole('heading', { name: 'Ananya Office' }).waitFor()

      await page.reload({ waitUntil: 'networkidle' })
      await page.getByRole('heading', { name: 'Ananya Office' }).waitFor()

      // Edit
      const officeCard = page.locator('div', { hasText: 'Ananya Office' }).filter({ has: page.getByRole('button', { name: 'Edit' }) }).last()
      await officeCard.getByRole('button', { name: 'Edit' }).click()
      await page.fill('input[name="city"]', 'Coimbatore')
      await page.getByRole('button', { name: 'Update address' }).click()
      await page.getByText('Address updated.').waitFor()
      await page.getByText(/Coimbatore/).waitFor()

      // Remove
      await officeCard.getByRole('button', { name: 'Remove' }).click()
      await page.waitForTimeout(400)
      assert.equal(await page.getByRole('heading', { name: 'Ananya Office' }).count(), 0)
    })

    await step('Customer builds 3-vendor cart, tests payment failure, then completes checkout', async () => {
      await page.goto(`${BASE_URL}/shop`, { waitUntil: 'networkidle' })
      for (const prodName of [
        'Kumbakonam Brass Vilakku',
        'Nilgiri Eucalyptus Oil',
        'VAAHAY Heritage Gift Box',
      ]) {
        const card = page.locator('div.group', { hasText: prodName }).first()
        const addBtn = card.getByRole('button', { name: /Add to Cart/i })
        await addBtn.waitFor()
        await addBtn.click()
        await page.waitForTimeout(350)
      }

      await page.goto(`${BASE_URL}/cart`, { waitUntil: 'networkidle' })
      await page.getByText('Kumbakonam Brass Vilakku').waitFor()
      await page.getByText('Nilgiri Eucalyptus Oil').waitFor()
      await page.getByText('VAAHAY Heritage Gift Box').waitFor()

      // Increment & decrement quantity
      await page.getByRole('button', { name: 'Increase quantity' }).first().click()
      await page.waitForTimeout(300)
      await page.getByRole('button', { name: 'Decrease quantity' }).first().click()
      await page.waitForTimeout(300)

      await page.getByRole('link', { name: 'Proceed to checkout' }).click()
      await page.waitForURL(/\/checkout/)
      await page.getByText('42 Mylapore Tank Road').waitFor()

      // Test simulated failure first -> cart NOT cleared
      await page.getByLabel('Simulated payment failed').check()
      await page.getByRole('button', { name: 'Place order' }).click()
      await page.getByText(/Simulated payment failed/i).waitFor()

      // Now complete with simulated payment success
      await page.getByLabel('Simulated payment success').check()
      await page.getByRole('button', { name: 'Place order' }).click()
      await page.getByText('Thank you for your order!').waitFor({ timeout: 10000 })

      createdOrderNumber = (await page.locator('span.font-mono').first().textContent())?.trim() || ''
      assert.ok(createdOrderNumber.startsWith('VAAH-'), `Expected VAAH- order number, got ${createdOrderNumber}`)
    })

    await step('Customer views multi-vendor order tracking, submits review, updates profile, reads notifications', async () => {
      await page.getByRole('link', { name: 'View My Orders' }).click()
      await page.waitForURL(/\/orders$/)
      await page.getByText(createdOrderNumber).waitFor()
      await page.getByText(createdOrderNumber).click()
      await page.waitForURL(/\/orders\/[0-9a-f-]+/)
      await page.getByRole('heading', { name: 'Shipment progress' }).waitFor()
      await page.getByText('Kumbakonam Brass Vilakku').waitFor()
      await page.getByText('Nilgiri Eucalyptus Oil').waitFor()
      await page.getByText('VAAHAY Heritage Gift Box').waitFor()

      // Submit product review & add to authenticated server wishlist
      await page.goto(`${BASE_URL}/shop`, { waitUntil: 'networkidle' })
      await page.getByRole('link', { name: 'Kumbakonam Brass Vilakku' }).first().click()
      await page.waitForURL(/\/shop\/[0-9a-f-]+/)
      await page.getByRole('heading', { level: 1, name: 'Kumbakonam Brass Vilakku' }).waitFor()
      await page.getByRole('button', { name: 'Wishlist', exact: true }).click()
      await page.waitForTimeout(300)
      await page.fill('textarea[name="comment"]', 'Authentic brass lamp and great finish!')
      await page.getByRole('button', { name: 'Submit review' }).click()
      await page.getByText(/Review submitted/i).waitFor()

      // Profile edit + reload persistence
      await page.goto(`${BASE_URL}/profile`, { waitUntil: 'networkidle' })
      await page.fill('input[name="phone"]', '9876543211')
      await page.getByRole('button', { name: 'Save changes' }).click()
      await page.getByText(/Profile updated/i).waitFor()
      await page.reload({ waitUntil: 'networkidle' })
      assert.equal(await page.inputValue('input[name="phone"]'), '9876543211')

      // Notifications
      await page.goto(`${BASE_URL}/notifications`, { waitUntil: 'networkidle' })
      await page.getByText(/Order confirmed/i).first().waitFor()
      await page.getByText(/Order confirmed/i).first().click()
      await page.waitForTimeout(300)

      // Wishlist check
      await page.goto(`${BASE_URL}/wishlist`, { waitUntil: 'networkidle' })
      await page.getByText('Kumbakonam Brass Vilakku').waitFor()

      // Logout
      await page.goto(`${BASE_URL}/profile`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: 'Logout' }).click()
      await page.waitForURL(/\/login/)
    })

    console.log('\n=== 3. SELLER REGISTRATION & PENDING VENDOR ACCESS CONTROL ===')

    await step('3-step seller registration creates pending vendor confined to /seller/status', async () => {
      await page.goto(`${BASE_URL}/seller/register`, { waitUntil: 'networkidle' })
      await page.fill('input[name="name"]', 'Thanjavur Potter')
      await page.fill('input[name="email"]', 'new.seller@vaahay.test')
      await page.fill('input[name="phone"]', '9876540001')
      await page.fill('input[name="password"]', 'Password@123')
      await page.fill('input[name="confirmPassword"]', 'Password@123')
      await page.getByRole('button', { name: 'Continue to business details' }).click()
      await page.waitForURL(/\/seller\/business-details/)

      await page.fill('input[name="businessName"]', 'Thanjavur Clay Studio')
      await page.fill('input[name="businessType"]', 'Artisan')
      await page.fill('input[name="gstNumber"]', '33BBBBB1111B1Z2')
      await page.fill('textarea[name="address"]', '15 Palace Street, Thanjavur')
      await page.getByRole('button', { name: 'Continue to KYC' }).click()
      await page.waitForURL(/\/seller\/kyc/)

      await page.getByRole('button', { name: 'Submit for approval' }).click()
      await page.waitForURL(/\/seller\/status/)
      await page.getByText(/Pending review/i).waitFor()

      await page.goto(`${BASE_URL}/vendor`, { waitUntil: 'networkidle' })
      await page.waitForURL(/\/seller\/status/)

      await page.getByRole('button', { name: 'Logout' }).click()
      await page.waitForURL(/\/seller\/login/)
    })

    await step('Pending vendor is confined to /seller/status and blocked from /vendor', async () => {
      await page.goto(`${BASE_URL}/seller/login`, { waitUntil: 'networkidle' })
      await page.fill('input[name="email"]', 'pending@vaahay.test')
      await page.fill('input[name="password"]', 'Password@123')
      await page.getByRole('button', { name: 'Seller login' }).click()
      await page.waitForURL(/\/seller\/status/)
      await page.getByText(/Pending review/i).waitFor()

      await page.goto(`${BASE_URL}/vendor`, { waitUntil: 'networkidle' })
      await page.waitForURL(/\/seller\/status/)

      await page.getByRole('button', { name: 'Logout' }).click()
      await page.waitForURL(/\/seller\/login/)
    })

    console.log('\n=== 4. APPROVED VENDOR FULL WORKFLOW ===')

    await step('Approved Vendor Dashboard loads without crashes and shows real DB metrics', async () => {
      await page.goto(`${BASE_URL}/seller/login`, { waitUntil: 'networkidle' })
      await page.fill('input[name="email"]', 'sellera@vaahay.test')
      await page.fill('input[name="password"]', 'Password@123')
      await page.getByRole('button', { name: 'Seller login' }).click()
      await page.waitForURL(`${BASE_URL}/vendor`)

      await page.getByText('Kanchipuram Craft House').first().waitFor()
      await page.locator('table').getByText(createdOrderNumber).waitFor()
      // Verify real sales amount ₹1,200 (not ₹0!)
      const bodyText = await page.locator('main').textContent()
      assert.match(bodyText || '', /₹1,200/)
    })

    await step('Vendor creates product with image upload, edits it, reloads, and deletes via ConfirmModal', async () => {
      await page.goto(`${BASE_URL}/vendor/products/add`, { waitUntil: 'networkidle' })
      await page.fill('input[name="name"]', 'Brass Temple Bell')
      await page.fill('textarea[name="short_description"]', 'Solid temple bell')
      await page.fill('textarea[name="description"]', 'Handcrafted brass temple bell.')
      await page.selectOption('select[name="category"]', { label: 'Tamil Heritage' })
      await page.fill('input[name="price"]', '650')
      await page.fill('input[name="stock"]', '7')
      await page.setInputFiles('input[type="file"]', testPngPath)
      await page.locator('img[src*="products"]').first().waitFor({ timeout: 10000 })

      await page.getByRole('button', { name: 'Create product' }).click()
      await page.waitForURL(/\/vendor\/products$/)
      await page.locator('table').getByText('Brass Temple Bell').waitFor()

      // Reload & verify persisted
      await page.reload({ waitUntil: 'networkidle' })
      await page.locator('table').getByText('Brass Temple Bell').waitFor()

      // Delete via ConfirmModal (verifies ConfirmModal import fix!)
      await page.getByRole('button', { name: 'Delete Brass Temple Bell' }).click()
      await page.getByRole('dialog').waitFor()
      await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
      await page.waitForTimeout(400)
      assert.equal(await page.locator('table').getByText('Brass Temple Bell').count(), 0)
    })

    await step('Vendor updates inventory and processes ONLY own item on multi-vendor order', async () => {
      await page.goto(`${BASE_URL}/vendor/inventory`, { waitUntil: 'networkidle' })
      const row = page.locator('tr', { hasText: 'Kumbakonam Brass Vilakku' })
      await row.locator('input[type="number"]').fill('9')
      await row.getByRole('button', { name: 'Save' }).click()
      await page.waitForTimeout(400)
      await page.reload({ waitUntil: 'networkidle' })
      assert.equal(
        await page.locator('tr', { hasText: 'Kumbakonam Brass Vilakku' }).locator('input[type="number"]').inputValue(),
        '9',
      )

      // Vendor Orders: sees ONLY Kumbakonam Brass Vilakku (NOT Seller B's oil or VAAHAY box)
      await page.goto(`${BASE_URL}/vendor/orders`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: createdOrderNumber }).click()
      await page.getByText('Kumbakonam Brass Vilakku').waitFor()
      assert.equal(await page.getByText('Nilgiri Eucalyptus Oil').count(), 0)
      assert.equal(await page.getByText('VAAHAY Heritage Gift Box').count(), 0)

      await page.getByRole('button', { name: 'Mark PROCESSING' }).first().click()
      await page.waitForTimeout(500)
      await page.reload({ waitUntil: 'networkidle' })
      await page.locator('table').getByText(/processing/i).first().waitFor()

      // Vendor Notifications
      await page.goto(`${BASE_URL}/vendor/notifications`, { waitUntil: 'networkidle' })
      await page.getByText(/New order received/i).first().waitFor()

      // Vendor cannot access /admin
      await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' })
      await page.waitForURL(/\/admin\/login/)
    })

    console.log('\n=== 5. SUPER ADMIN FULL WORKFLOW ===')

    await step('Super Admin logs in and Overview shows real KPIs, chart, and recent order', async () => {
      await page.goto(`${BASE_URL}/admin/login`, { waitUntil: 'networkidle' })
      await page.fill('input[name="email"]', 'superadmin@vaahay.test')
      await page.fill('input[name="password"]', 'Password@123')
      await page.getByRole('button', { name: 'Access dashboard' }).click()
      await page.waitForURL(`${BASE_URL}/admin`)

      await page.getByText(createdOrderNumber).first().waitFor()
      const svgChart = await page.locator('svg[aria-label="Sales analytics chart"]').count()
      assert.ok(svgChart >= 1, 'Overview sales analytics chart should render real SVG data')
    })

    await step('Super Admin approves pending vendor, manages products, features product, and verifies inventory ownership', async () => {
      // Approve pending vendor
      await page.goto(`${BASE_URL}/admin/vendor-applications`, { waitUntil: 'networkidle' })
      await page.locator('table').getByText('Madurai Brass Works').waitFor()
      const pendingRow = page.locator('tr', { hasText: 'Madurai Brass Works' })
      await pendingRow.getByRole('button', { name: 'Approve' }).click()
      await page.waitForTimeout(400)
      assert.equal(await page.locator('table').getByText('Madurai Brass Works').count(), 0)

      // Vendors list & detail
      await page.goto(`${BASE_URL}/admin/vendors`, { waitUntil: 'networkidle' })
      await page.locator('table').getByRole('link', { name: 'Madurai Brass Works' }).click()
      await page.waitForURL(/\/admin\/vendors\/[0-9a-f-]+/)
      await page.getByRole('heading', { name: 'Madurai Brass Works' }).waitFor()

      // Products: create platform product with image upload + toggle feature + reload persistence
      await page.goto(`${BASE_URL}/admin/products`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: 'Add Product' }).click()
      await page.locator('form input').first().fill('VAAHAY Bronze Kalash')
      await page.locator('form select').first().selectOption({ label: 'Tamil Heritage' })
      const numInputs = page.locator('form input[type="number"]')
      await numInputs.nth(0).fill('1400')
      await numInputs.nth(2).fill('6')
      await page.setInputFiles('form input[type="file"]', testPngPath)
      await page.locator('form img[src*="products"]').first().waitFor({ timeout: 10000 })
      await page.getByRole('button', { name: 'Create & publish' }).click()
      await page.waitForTimeout(500)
      await page.locator('table').getByText('VAAHAY Bronze Kalash').waitFor()

      // Toggle feature on Handwoven Silk Angavastram and verify persists after reload
      const silRow = page.locator('tr', { hasText: 'Handwoven Silk Angavastram' })
      await silRow.getByRole('button', { name: /Feature/ }).click()
      await page.waitForTimeout(400)
      await page.reload({ waitUntil: 'networkidle' })
      await page.locator('tr', { hasText: 'Handwoven Silk Angavastram' }).getByText('★ Featured').waitFor()

      // Admin inventory: VAAHAY product editable, external vendor read-only
      await page.goto(`${BASE_URL}/admin/inventory`, { waitUntil: 'networkidle' })
      const vaahayRow = page.locator('tr', { hasText: 'VAAHAY Bronze Kalash' })
      await vaahayRow.locator('input[type="number"]').fill('11')
      await vaahayRow.getByRole('button', { name: 'Save' }).click()
      await page.waitForTimeout(400)
      const extRow = page.locator('tr', { hasText: 'Kumbakonam Brass Vilakku' })
      assert.equal(await extRow.locator('input[type="number"]').count(), 0)
    })

    await step('Super Admin monitors all 3 items on order, processes ONLY VAAHAY item (monitor-only on vendor items)', async () => {
      await page.goto(`${BASE_URL}/admin/orders`, { waitUntil: 'networkidle' })
      await page.locator('table').getByRole('button', { name: createdOrderNumber }).click()
      await page.getByText('Kumbakonam Brass Vilakku').waitFor()
      await page.getByText('Nilgiri Eucalyptus Oil').waitFor()
      await page.getByText('VAAHAY Heritage Gift Box').waitFor()

      // Vendor items must be View only; VAAHAY item has Mark PROCESSING button
      const modal = page.locator('.fixed.inset-0')
      const extItemA = modal.locator('li', { hasText: 'Kumbakonam Brass Vilakku' })
      const extItemB = modal.locator('li', { hasText: 'Nilgiri Eucalyptus Oil' })
      const vaahayItem = modal.locator('li', { hasText: 'VAAHAY Heritage Gift Box' })

      await extItemA.getByText('View only').waitFor()
      await extItemB.getByText('View only').waitFor()
      await vaahayItem.getByRole('button', { name: 'Mark PROCESSING' }).click()
      await page.waitForTimeout(500)
      await vaahayItem.getByText(/processing/i).first().waitFor()
    })

    await step('Super Admin manages Categories, Banners, Reviews, Coupons, Customers, Commissions, Analytics & Real Reports', async () => {
      // Categories CRUD + ConfirmModal
      await page.goto(`${BASE_URL}/admin/categories`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: 'Add category' }).click()
      await page.locator('form input').first().fill('Handloom Silk')
      await page.getByRole('button', { name: 'Create' }).click()
      await page.locator('table').getByText('Handloom Silk').waitFor()
      await page.locator('tr', { hasText: 'Handloom Silk' }).getByRole('button', { name: 'Delete' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
      await page.waitForTimeout(400)
      assert.equal(await page.locator('table').getByText('Handloom Silk').count(), 0)

      // Banners CRUD + Upload + ConfirmModal
      await page.goto(`${BASE_URL}/admin/banners`, { waitUntil: 'networkidle' })
      await page.locator('main input').first().fill('Diwali Lamp Fest')
      await page.setInputFiles('input[type="file"]', testPngPath)
      await page.locator('img[alt="Preview"]').waitFor({ timeout: 10000 })
      await page.getByRole('button', { name: 'Add Banner' }).click()
      await page.locator('table').getByText('Diwali Lamp Fest').waitFor()
      await page.locator('tr', { hasText: 'Diwali Lamp Fest' }).getByRole('button', { name: 'Delete' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click()
      await page.waitForTimeout(400)
      assert.equal(await page.locator('table').getByText('Diwali Lamp Fest').count(), 0)

      // Reviews moderation (Select options + ConfirmModal + API fix!)
      await page.goto(`${BASE_URL}/admin/reviews`, { waitUntil: 'networkidle' })
      await page.locator('table').getByText('Authentic brass lamp and great finish!').waitFor()
      const revRow = page.locator('tr', { hasText: 'Authentic brass lamp' })
      await revRow.locator('select').selectOption('APPROVED')
      await page.getByRole('dialog').getByRole('button', { name: 'Update' }).click()
      await page.waitForTimeout(400)
      await page.reload({ waitUntil: 'networkidle' })
      await page.locator('tr', { hasText: 'Authentic brass lamp' }).locator('span', { hasText: 'APPROVED' }).waitFor()

      // Coupons CRUD (Add coupon button + Select options + ConfirmModal fix!)
      await page.goto(`${BASE_URL}/admin/coupons`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: 'Add coupon' }).click()
      await page.locator('form input').first().fill('FESTIVE15')
      await page.locator('form input[type="number"]').first().fill('15')
      await page.getByRole('button', { name: 'Create' }).click()
      await page.locator('table').getByText('FESTIVE15').waitFor()
      await page.reload({ waitUntil: 'networkidle' })
      await page.locator('table').getByText('FESTIVE15').waitFor()
      await page.locator('tr', { hasText: 'FESTIVE15' }).getByRole('button', { name: 'Delete' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
      await page.waitForTimeout(400)
      assert.equal(await page.locator('table').getByText('FESTIVE15').count(), 0)

      // Customers list & detail
      await page.goto(`${BASE_URL}/admin/customers`, { waitUntil: 'networkidle' })
      await page.locator('table').getByRole('link', { name: 'Ananya Customer' }).click()
      await page.waitForURL(/\/admin\/customers\/[0-9a-f-]+/)
      await page.getByRole('heading', { name: 'Ananya Customer' }).waitFor()
      await page.getByText('customer@vaahay.test', { exact: true }).waitFor()

      // Commissions, Withdrawals, Analytics, Notifications
      await page.goto(`${BASE_URL}/admin/commissions`, { waitUntil: 'networkidle' })
      await page.locator('table').getByText('Kanchipuram Craft House').first().waitFor()
      await page.goto(`${BASE_URL}/admin/withdrawals`, { waitUntil: 'networkidle' })
      await page.getByText('No payout requests.').waitFor()
      await page.goto(`${BASE_URL}/admin/analytics`, { waitUntil: 'networkidle' })
      await page.getByText('Sales over time').waitFor()
      await page.goto(`${BASE_URL}/admin/notifications`, { waitUntil: 'networkidle' })
      await page.getByText(/New contact message/i).first().waitFor()

      // Real DB Reports (NO fake hardcoded ₹12,48,500 or Tamil Roots Store!)
      await page.goto(`${BASE_URL}/admin/reports`, { waitUntil: 'networkidle' })
      const reportsPageText = await page.locator('main').textContent()
      assert.doesNotMatch(reportsPageText || '', /Tamil Roots Store|Nilgiri Botanics/)
      await page.getByRole('button', { name: 'Generate Report' }).click()
      await page.getByText('Sales Report ready').waitFor()
      const reportBody = await page.locator('main').textContent()
      assert.doesNotMatch(reportBody || '', /12,48,500/)
      assert.match(reportBody || '', /₹2,625/) // 1200 + 450 + 850 = 2500 + 5% tax (125) = 2625
    })

    console.log('\n=== 6. MOBILE RESPONSIVE LAYOUT VERIFICATION (390x844) ===')

    await step('Mobile storefront and admin sidebar drawer work with zero horizontal overflow', async () => {
      await page.setViewportSize({ width: 390, height: 844 })
      for (const route of ['/', '/shop', '/admin']) {
        await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' })
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 2,
        )
        assert.equal(overflow, false, `Mobile overflow detected on ${route}`)
      }
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: 'Open menu' }).click()
      await page.locator('#mobile-nav').waitFor()
    })

    console.log('\n=== 7. CONSOLE, RUNTIME & SERVER ERROR HYGIENE ===')
    await step('Zero uncaught page errors, zero unexpected console errors, zero 5xx API responses', async () => {
      assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join('; ')}`)
      assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`)
      assert.deepEqual(serverErrors, [], `5xx API errors: ${serverErrors.join('; ')}`)
    })

    console.log(`\nALL ${results.length} REAL-CHROME BROWSER E2E CHECKS PASSED!`)
  } finally {
    await browser.close()
    fs.rmSync(tmpDir, { recursive: true, force: true })
    if (harnessProc) {
      await fetch(`${BASE_URL}/__test_auth/shutdown`, { method: 'POST' }).catch(() => {})
      await new Promise((r) => setTimeout(r, 200))
      try {
        harnessProc.kill()
      } catch {
        /* already exited */
      }
    }
  }
}

main().catch((err) => {
  console.error('\nBrowser E2E failed:', err)
  process.exit(1)
})
