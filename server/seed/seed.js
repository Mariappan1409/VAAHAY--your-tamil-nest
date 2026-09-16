/**
 * VAAHAY Seed Script
 *
 * Populates the Supabase database with comprehensive demo data for
 * multi-vendor marketplace testing.
 *
 * Uses the actual database schema from migrations/001_initial_schema.sql.
 *
 * Run: node seed/run-seed.js
 * Reset: node seed/reset-seed.js
 *
 * Prerequisites:
 * - SUPABASE_URL in .env
 * - SUPABASE_SECRET_KEY (service_role) in .env
 * - All marketplace tables exist in Supabase (migration 001 applied)
 */

import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import { createClient } from '@supabase/supabase-js'
import crypto from 'crypto'

// ──────────────────────────────────────────────────────────────
// Environment setup
// ──────────────────────────────────────────────────────────────

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
 console.error('[SEED] ERROR: SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env')
 process.exit(1)
}

// Admin Supabase client — uses service_role key for bypassing RLS
const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
 auth: {
 autoRefreshToken: false,
 persistSession: false,
 },
})

// ──────────────────────────────────────────────────────────────
// Utility helpers
// ──────────────────────────────────────────────────────────────

const rng = () => crypto.randomInt(0, 0xffffffff)
const uuid = () => crypto.randomUUID()
const pick = (arr) => arr[rng() % arr.length]
const randInt = (min, max) => rng() % (max - min + 1) + min
const randFloat = (min, max, dec = 2) => +(rng() / 0xffffffff * (max - min) + min).toFixed(dec)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function section(name) {
 console.log(`\n${'═'.repeat(50)}`)
 console.log(` 📦 ${name}`)
 console.log(`${'═'.repeat(50)}`)
}

/**
 * Call Supabase Admin Auth API directly via REST to create a user.
 * If the user already exists, returns the existing user.
 */
async function createAuthUser({ email, password, fullName, role }) {
 const endpoint = `${SUPABASE_URL}/auth/v1/admin/users`

 const resp = await fetch(endpoint, {
 method: 'POST',
 headers: {
 'Content-Type': 'application/json',
 apikey: SUPABASE_SECRET_KEY,
 Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
 },
 body: JSON.stringify({
 email,
 password,
 email_confirm: true,
 user_metadata: { full_name: fullName, role },
 }),
 })

 if (!resp.ok) {
 const body = await resp.text()
 // If user already exists (422 email_exists or 400 already_registered), fetch the existing one
 const isAlreadyExists = resp.status === 422
 || resp.status === 400
 || body.includes('already registered')
 || body.includes('email_exists')
 if (isAlreadyExists) {
 const listResp = await fetch(
 `${SUPABASE_URL}/auth/v1/admin/users?email=${encodeURIComponent(email)}`,
 {
 headers: {
 apikey: SUPABASE_SECRET_KEY,
 Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
 },
 }
 )
 const listData = await listResp.json()
 if (listData.users && listData.users.length > 0) {
 console.log(` ~ Auth user exists: ${email}`)
 return listData.users[0]
 }
 }
 throw new Error(`Failed to create auth user ${email}: ${resp.status} ${body}`)
 }

 const user = await resp.json()
 console.log(` ✓ Auth user created: ${email}`)
 return user
}

/**
 * Insert rows into a table. Returns inserted rows or null on error.
 */
async function insertTable(label, table, rows) {
 const { data, error } = await supabase.from(table).insert(rows).select()
 if (error) {
 console.error(` ✗ ${label}:`, error.message)
 return null
 }
 return data
}

/**
 * Upsert rows into a table (idempotent). Returns upserted rows or null.
 */
async function upsertTable(label, table, rows, onConflict) {
 const { data, error } = await supabase
 .from(table)
 .upsert(rows, { onConflict })
 .select()
 if (error) {
 console.error(` ✗ ${label}:`, error.message)
 return null
 }
 return data
}

// ──────────────────────────────────────────────────────────────
// Section 1: Auth Users
// Create Supabase Auth users for each profile
// ──────────────────────────────────────────────────────────────

// User definitions — each gets an auth user + a profile row
// Role in profiles table: 'super_admin', 'vendor', 'customer' (lowercase)

const AUTH_USER_DEFS = [
 // Admin
 { email: 'admin@vaahay.com', password: 'Admin@123', fullName: 'Super Admin', role: 'super_admin' },
 // Customers (5)
 { email: 'aanya@vaahay.com', password: 'Customer@123', fullName: 'Aanya Raman', role: 'customer', phone: '+1 555 0100' },
 { email: 'ravi@test.com', password: 'Test@123', fullName: 'Ravi Krishnan', role: 'customer', phone: '+91 98765 43210' },
 { email: 'meena@test.com', password: 'Test@123', fullName: 'Meena Sundaram', role: 'customer', phone: '+91 87654 32109' },
 { email: 'karthik@test.com', password: 'Test@123', fullName: 'Karthik Raja', role: 'customer', phone: '+91 76543 21098' },
 { email: 'lakshmi@test.com', password: 'Test@123', fullName: 'Lakshmi Iyer', role: 'customer', phone: '+91 65432 10987' },
 // Vendors (5)
 { email: 'seller@vaahay.com', password: 'Seller@123', fullName: 'Nilgiri Botanics', role: 'vendor' },
 { email: 'kaveri@test.com', password: 'Test@123', fullName: 'Kaveri Looms', role: 'vendor' },
 { email: 'spices@test.com', password: 'Test@123', fullName: 'Dakshin Spices', role: 'vendor' },
 { email: 'eco@test.com', password: 'Test@123', fullName: 'Eco Chettinad', role: 'vendor' },
 { email: 'crafts@test.com', password: 'Test@123', fullName: 'Tamil Heritage Crafts', role: 'vendor' },
]

async function seedAuthUsers() {
 section('Auth Users')
 const users = []
 for (const u of AUTH_USER_DEFS) {
 try {
 const user = await createAuthUser({
 email: u.email,
 password: u.password,
 fullName: u.fullName,
 role: u.role,
 })
 users.push({ ...u, id: user.id })
 } catch (err) {
 console.error(` ✗ Auth user ${u.email}:`, err.message)
 }
 // Small delay to avoid rate limiting
 await sleep(200)
 }
 console.log(` → ${users.length} auth users processed`)
 return users
}

// ──────────────────────────────────────────────────────────────
// Section 2: Profiles
// Insert profile rows linked to auth users
// ──────────────────────────────────────────────────────────────

async function seedProfiles(authUsers) {
 section('Profiles')
 const profiles = []

 if (authUsers.length === 0) {
 console.warn(' ⚠ No auth users to create profiles for.')
 return profiles
 }

 for (const u of authUsers) {
 const profileData = {
 auth_user_id: u.id,
 full_name: u.fullName,
 phone: u.phone || null,
 avatar_url: null,
 role: u.role, // 'customer' | 'vendor' | 'super_admin'
 }

 const { data, error } = await supabase
 .from('profiles')
 .upsert(profileData, { onConflict: 'auth_user_id' })
 .select()

 if (error) {
 console.error(` ✗ Profile for ${u.email}: ${error.message}`)
 continue
 }

 profiles.push(data[0])
 console.log(` ✓ Profile: ${u.fullName} (${u.role})`)
 await sleep(50)
 }
 console.log(` → ${profiles.length} profiles seeded`)
 return profiles
}

// ──────────────────────────────────────────────────────────────
// Section 3: Vendors
// Insert vendor store rows linked to profiles
// ──────────────────────────────────────────────────────────────

const VENDOR_DEFS = [
 {
 store_name: 'Nilgiri Botanics',
 store_slug: 'nilgiri-botanics',
 description: 'Premium herbal wellness products sourced from the Nilgiri hills. Specializing in Ayurvedic oils, herbal powders, and natural wellness solutions rooted in Tamil tradition.',
 country: 'India',
 state: 'Tamil Nadu',
 city: 'Coonoor',
 address: '42, Ooty Main Road, Near Botanical Garden, Coonoor',
 business_type: 'Wellness & Herbal Products',
 business_name: 'Nilgiri Botanics',
 tax_number: 'TBN123456789',
 status: 'APPROVED',
 commission_rate: 10,
 },
 {
 store_name: 'Kaveri Looms',
 store_slug: 'kaveri-looms',
 description: 'Handwoven textiles from the ancient looms of the Kaveri delta. Authentic Kanjivaram silks, cotton sarees, and traditional dress materials crafted by master weavers of Tamil Nadu.',
 country: 'India',
 state: 'Tamil Nadu',
 city: 'Kanchipuram',
 address: '15, Temple Street, Near Kāmākshi Amman Temple, Kanchipuram',
 business_type: 'Handloom Textiles',
 business_name: 'Kaveri Looms',
 tax_number: 'TBN987654321',
 status: 'APPROVED',
 commission_rate: 10,
 },
 {
 store_name: 'Dakshin Spices',
 store_slug: 'dakshin-spices',
 description: 'Authentic spices and traditional food products from Tamil Nadu. From Chettinad masalas to organic millets and filter coffee — bring the taste of Dakshin Bharat to your kitchen.',
 country: 'India',
 state: 'Tamil Nadu',
 city: 'Madurai',
 address: '78, Sivaganga Main Street, Old Town, Madurai',
 business_type: 'Traditional Foods & Spices',
 business_name: 'Dakshin Spices',
 tax_number: 'TBN456789123',
 status: 'APPROVED',
 commission_rate: 10,
 },
 {
 store_name: 'Eco Chettinad',
 store_slug: 'eco-chettinad',
 description: 'Sustainable, eco-friendly kitchenware inspired by Chettinad heritage. Clay pots, brass utensils, natural fibre products — all handcrafted by local Chettinad artisans.',
 country: 'India',
 state: 'Tamil Nadu',
 city: 'Chettinad',
 address: '33, Karaikudi Bazaar Street, Chettinad House, Chettinad',
 business_type: 'Eco-Friendly Products',
 business_name: 'Eco Chettinad',
 tax_number: 'TBN789123456',
 status: 'APPROVED',
 commission_rate: 10,
 },
 {
 store_name: 'Tamil Heritage Crafts',
 store_slug: 'tamil-heritage-crafts',
 description: 'Curated collection of traditional Tamil artisan crafts — Tanjore paintings, bronze idols, hand-carved woodwork, and terracotta pieces celebrating Tamil heritage.',
 country: 'India',
 state: 'Tamil Nadu',
 city: 'Thanjavur',
 address: '55, South Main Street, Near Brihadeeswarar Temple, Thanjavur',
 business_type: 'Artisan Crafts',
 business_name: 'Tamil Heritage Crafts',
 tax_number: 'TBN321654987',
 status: 'PENDING',
 commission_rate: 10,
 },
]

async function seedVendors(vendorProfiles) {
 section('Vendors')
 const vendors = []

 for (let i = 0; i < VENDOR_DEFS.length; i++) {
 const vDef = VENDOR_DEFS[i]
 const profile = vendorProfiles[i]
 if (!profile) continue

 const vendorData = {
 profile_id: profile.id,
 ...vDef,
 }

 const { data, error } = await supabase
 .from('vendors')
 .upsert(vendorData, { onConflict: 'store_slug' })
 .select()

 if (error) {
 console.error(` ✗ Vendor "${vDef.store_name}":`, error.message)
 continue
 }

 vendors.push(data[0])
 console.log(` ✓ Vendor: ${vDef.store_name} (${vDef.status})`)
 await sleep(100)
 }
 console.log(` → ${vendors.length} vendors seeded`)
 return vendors
}

// ──────────────────────────────────────────────────────────────
// Section 4: Vendor Documents
// Add verification documents for each vendor
// ──────────────────────────────────────────────────────────────

async function seedVendorDocuments(vendors) {
 section('Vendor Documents')
 let count = 0

 const docTypes = ['gst_certificate', 'pan_card', 'aadhar_card', 'business_registration', 'address_proof', 'bank_statement']

 for (const vendor of vendors) {
 // Add 3-5 documents per vendor
 const numDocs = randInt(3, 5)
 const shuffled = [...docTypes].sort(() => rng() - 0x5fffffff)
 const picked = shuffled.slice(0, numDocs)

 for (const docType of picked) {
 const docData = {
 vendor_id: vendor.id,
 document_type: docType,
 file_url: `https://storage.vaahay.com/documents/${vendor.store_slug}/${docType}.pdf`,
 verified: vendor.status === 'APPROVED',
 }

 const { error } = await supabase.from('vendor_documents').insert(docData)
 if (error) {
 console.error(` ✗ Document ${docType} for ${vendor.store_name}:`, error.message)
 continue
 }
 console.log(` ✓ ${vendor.store_name}: ${docType}`)
 count++
 }
 }
 console.log(` → ${count} vendor documents seeded`)
}

// ──────────────────────────────────────────────────────────────
// Section 5: Categories
// Seed product categories
// ──────────────────────────────────────────────────────────────

const CATEGORY_DEFS = [
 { name: 'Tamil Heritage', slug: 'tamil-heritage', description: 'Traditional Tamil art, crafts, and cultural products', sort_order: 1 },
 { name: 'Traditional Foods', slug: 'traditional-foods', description: 'Authentic Tamil Nadu snacks, spices, and food products', sort_order: 2 },
 { name: 'Wellness', slug: 'wellness', description: 'Ayurvedic and herbal wellness products from South India', sort_order: 3 },
 { name: 'Eco Friendly', slug: 'eco-friendly', description: 'Sustainable and environmentally friendly products', sort_order: 4 },
 { name: 'Handmade', slug: 'handmade', description: 'Handcrafted products by skilled artisans', sort_order: 5 },
 { name: 'Home & Living', slug: 'home-living', description: 'Home decor, furniture, and living essentials', sort_order: 6 },
 { name: 'Fashion', slug: 'fashion', description: 'Traditional and contemporary fashion wear', sort_order: 7 },
 { name: 'Beauty', slug: 'beauty', description: 'Natural beauty and personal care products', sort_order: 8 },
 { name: 'Kitchen', slug: 'kitchen', description: 'Kitchenware, cookware, and culinary tools', sort_order: 9 },
 { name: 'Books', slug: 'books', description: 'Tamil literature, spiritual books, and educational materials', sort_order: 10 },
]

async function seedCategories() {
 section('Categories')
 const { data, error } = await supabase
 .from('categories')
 .upsert(CATEGORY_DEFS, { onConflict: 'slug' })
 .select()

 if (error) {
 console.error(' ✗ Categories:', error.message)
 return []
 }
 console.log(` ✓ ${data.length} categories seeded`)
 return data
}

// Helper: find category id by slug
function getCategoryId(categories, slug) {
 const cat = categories.find((c) => c.slug === slug)
 return cat ? cat.id : null
}

// ──────────────────────────────────────────────────────────────
// Section 6: Products
// Seed 30+ products across 5 vendors (FK-respecting order)
// ──────────────────────────────────────────────────────────────

// Vendor indices: 0=Nilgiri Botanics, 1=Kaveri Looms, 2=Dakshin Spices, 3=Eco Chettinad, 4=Tamil Heritage Crafts
// Each product specifies which vendor index it belongs to.

const PRODUCT_DEFS = [
 // ── Vendor 0: Nilgiri Botanics (6 products) ──
 { name: 'Sesame Oil (Cold Pressed)', description: 'Pure cold-pressed sesame oil from organic Nilgiri sesame seeds. Rich in calcium and vitamin E. Essential for Tamil cooking, oil pulling, and Ayurvedic massage.', price: 450, compare_price: 550, stock: 50, categorySlug: 'wellness', status: 'APPROVED', vendorIdx: 0, sku: 'NB-SEO-001' },
 { name: 'Coconut Oil (Virgin)', description: '100% pure virgin coconut oil cold-pressed from fresh coconut kernels. Ideal for cooking, hair care, and skin moisturizing. Chemical-free and preservative-free.', price: 380, compare_price: 450, stock: 75, categorySlug: 'wellness', status: 'APPROVED', vendorIdx: 0, sku: 'NB-VCO-002' },
 { name: 'Castor Oil (Pure)', description: 'Pure cold-pressed castor oil for hair growth, skin care, and traditional Ayurvedic remedies. Extracted from organically grown castor seeds.', price: 220, compare_price: 280, stock: 100, categorySlug: 'wellness', status: 'APPROVED', vendorIdx: 0, sku: 'NB-CO-003' },
 { name: 'Herbal Hair Oil', description: 'Traditional ayurvedic hair oil infused with hibiscus, amla, fenugreek, and coconut oil. Promotes hair growth, reduces dandruff. Based on ancient Tamil formulations.', price: 320, compare_price: 400, stock: 60, categorySlug: 'beauty', status: 'APPROVED', vendorIdx: 0, sku: 'NB-HHO-004' },
 { name: 'Amla Hair Powder', description: 'Finely ground organic amla (Indian gooseberry) powder. Rich in Vitamin C. Used for hair care, skin care, and dietary supplementation.', price: 180, compare_price: 220, stock: 80, categorySlug: 'wellness', status: 'APPROVED', vendorIdx: 0, sku: 'NB-AHP-005' },
 { name: 'Sandalwood Face Pack', description: 'Pure sandalwood face pack for deep cleansing and glowing skin. Mixed with rose water, it gives a blemish-free complexion. A timeless South Indian beauty secret.', price: 290, compare_price: 350, stock: 40, categorySlug: 'beauty', status: 'APPROVED', vendorIdx: 0, sku: 'NB-SFP-006' },

 // ── Vendor 1: Kaveri Looms (6 products) ──
 { name: 'Kanjivaram Silk Saree', description: 'Exquisite pure silk Kanjivaram saree with intricate temple border design. Woven with real zari (gold thread) using traditional pit looms. A treasured heirloom for every Tamil woman.', price: 4500, compare_price: 5500, stock: 15, categorySlug: 'fashion', status: 'APPROVED', vendorIdx: 1, sku: 'KL-KSS-001' },
 { name: 'Cotton Handloom Throw', description: 'Handwoven cotton throw blanket with traditional Tamil temple motifs. Made from 100% organic cotton. Adds warmth and heritage charm to any room.', price: 1200, compare_price: 1500, stock: 25, categorySlug: 'home-living', status: 'APPROVED', vendorIdx: 1, sku: 'KL-CHT-002' },
 { name: 'Silk Stole (Handwoven)', description: 'Elegant handwoven silk stole with traditional Kanjivaram patterns. Lightweight and versatile — perfect for pairing with sarees or western wear.', price: 1800, compare_price: 2200, stock: 20, categorySlug: 'fashion', status: 'APPROVED', vendorIdx: 1, sku: 'KL-HSS-003' },
 { name: 'Cotton Cushion Cover Set', description: 'Set of 4 handwoven cotton cushion covers with traditional Tamil border patterns. Adds a touch of South Indian heritage to your living space.', price: 680, compare_price: 850, stock: 40, categorySlug: 'home-living', status: 'APPROVED', vendorIdx: 1, sku: 'KL-CCCS-004' },
 { name: 'Jute Table Runner', description: 'Handwoven jute table runner with traditional Tamil kolam-inspired patterns. Natural, eco-friendly, and beautifully textured. Perfect for dining and puja decor.', price: 450, compare_price: 550, stock: 35, categorySlug: 'home-living', status: 'APPROVED', vendorIdx: 1, sku: 'KL-JTR-005' },
 { name: 'Handwoven Cotton Towel', description: 'Ultra-soft handwoven cotton towel from traditional Tamil looms. Highly absorbent, quick-drying, with a classic border pattern. A daily-use luxury.', price: 350, compare_price: 420, stock: 60, categorySlug: 'home-living', status: 'APPROVED', vendorIdx: 1, sku: 'KL-HCT-006' },

 // ── Vendor 2: Dakshin Spices (6 products) ──
 { name: 'Organic Millet Dosa Mix', description: 'Ready-to-use organic millet dosa mix made from foxtail, pearl, and little millets. Nutritious, gluten-free, and delicious. Just add water and ferment.', price: 280, compare_price: 340, stock: 100, categorySlug: 'traditional-foods', status: 'APPROVED', vendorIdx: 2, sku: 'DS-OMDM-001' },
 { name: 'Filter Coffee Powder', description: 'Premium filter coffee powder from selected Arabica and Robusta beans sourced from Tamil Nadu estates. Medium-dark roast with 20% chicory. The quintessential South Indian kaapi.', price: 320, compare_price: 380, stock: 80, categorySlug: 'traditional-foods', status: 'APPROVED', vendorIdx: 2, sku: 'DS-FCP-002' },
 { name: 'Sambar Powder (Home Style)', description: 'Rich and aromatic sambar powder from roasted coriander, fenugreek, chana dal, and a secret spice blend. Makes the most authentic Tamil sambar every time.', price: 150, compare_price: 180, stock: 120, categorySlug: 'kitchen', status: 'APPROVED', vendorIdx: 2, sku: 'DS-SPH-003' },
 { name: 'Organic Rice (Matta)', description: 'Premium organic Matta rice from Kerala farms. Parboiled red rice with distinctive flavour and texture. Perfect for puttu, appam, and Kerala sadya.', price: 950, compare_price: 1100, stock: 50, categorySlug: 'kitchen', status: 'APPROVED', vendorIdx: 2, sku: 'DS-ORM-004' },
 { name: 'Traditional Murukku', description: 'Crunchy spiral-shaped Tamil snack made from rice flour and urad dal. Infused with cumin, sesame, and asafoetida. Handmade in small batches for authentic taste.', price: 200, compare_price: 250, stock: 70, categorySlug: 'traditional-foods', status: 'APPROVED', vendorIdx: 2, sku: 'DS-TMM-005' },
 { name: 'Pickle Combo (4 Varieties)', description: 'Authentic Tamil homemade pickle combo — Mango, Lemon, Ginger, and Garlic pickles. Preserved in premium gingelly oil. No preservatives, no artificial flavours.', price: 480, compare_price: 600, stock: 45, categorySlug: 'traditional-foods', status: 'APPROVED', vendorIdx: 2, sku: 'DS-PC4-006' },

 // ── Vendor 3: Eco Chettinad (6 products) ──
 { name: 'Bamboo Cutlery Set', description: 'Eco-friendly reusable cutlery set made from 100% natural bamboo. Includes fork, knife, spoon, and chopsticks. Perfect for travel, picnics, and sustainable living.', price: 350, compare_price: 450, stock: 80, categorySlug: 'eco-friendly', status: 'APPROVED', vendorIdx: 3, sku: 'EC-BCS-001' },
 { name: 'Coconut Shell Bowl', description: 'Handcrafted bowl from natural coconut shells. Polished to a smooth finish with food-safe coconut oil. Each piece is unique. Perfect for serving snacks, curd rice, or desserts.', price: 220, compare_price: 280, stock: 60, categorySlug: 'kitchen', status: 'APPROVED', vendorIdx: 3, sku: 'EC-CSB-002' },
 { name: 'Areca Leaf Plate Pack', description: 'Disposable plates and bowls from dried areca palm leaves. 100% biodegradable and compostable. Elegant natural texture. Perfect for festivals, weddings, and eco-friendly events.', price: 180, compare_price: 220, stock: 100, categorySlug: 'kitchen', status: 'APPROVED', vendorIdx: 3, sku: 'EC-ALPP-003' },
 { name: 'Beeswax Food Wrap', description: 'Reusable beeswax food wraps — a natural alternative to plastic wrap. Made with organic cotton, beeswax, jojoba oil, and tree resin. Washable and compostable.', price: 290, compare_price: 350, stock: 50, categorySlug: 'kitchen', status: 'APPROVED', vendorIdx: 3, sku: 'EC-BFW-004' },
 { name: 'Natural Coir Doormat', description: 'Handmade doormat woven from natural coconut coir fibre with a traditional Tamil elephant motif. Durable, anti-slip, naturally water-resistant. Welcomes guests in style.', price: 450, compare_price: 550, stock: 30, categorySlug: 'home-living', status: 'APPROVED', vendorIdx: 3, sku: 'EC-NCD-005' },
 { name: 'Bamboo Storage Container', description: 'Airtight storage containers made from natural bamboo with stainless steel lids. Set of 3 different sizes. Perfect for kitchen pantry, spices, and dry goods.', price: 380, compare_price: 450, stock: 40, categorySlug: 'kitchen', status: 'APPROVED', vendorIdx: 3, sku: 'EC-BSC-006' },

 // ── Vendor 4: Tamil Heritage Crafts (3 products, PENDING_REVIEW) ──
 { name: 'Brass Diya (Set of 5)', description: 'Set of 5 handcrafted brass diyas (oil lamps) with intricate traditional designs. Perfect for daily pooja, festival decorations, and gifting. Made by skilled Tamil artisans.', price: 650, compare_price: 800, stock: 20, categorySlug: 'tamil-heritage', status: 'PENDING_REVIEW', vendorIdx: 4, sku: 'TC-BD5-001' },
 { name: 'Tanjore Painting (Small)', description: 'Authentic Tanjore painting with 22K gold foil on a wooden panel. Depicts Lord Ganesha with traditional vibrant colours and intricate details. A timeless piece of Tamil art.', price: 2500, compare_price: 3000, stock: 10, categorySlug: 'tamil-heritage', status: 'PENDING_REVIEW', vendorIdx: 4, sku: 'TC-TPS-002' },
 { name: 'Terracotta Ganesha Idol', description: 'Hand-sculpted terracotta Ganesha idol with traditional Tamil temple motifs. Each piece is unique, hand-painted with natural colours. A divine addition to your home altar.', price: 450, compare_price: 550, stock: 15, categorySlug: 'tamil-heritage', status: 'PENDING_REVIEW', vendorIdx: 4, sku: 'TC-TGI-003' },
]

async function seedProducts(vendors, categories) {
 section('Products')
 const products = []

 for (const pDef of PRODUCT_DEFS) {
 const vendor = vendors[pDef.vendorIdx]
 if (!vendor) continue

 const categoryId = getCategoryId(categories, pDef.categorySlug)

 const productData = {
 vendor_id: vendor.id,
 category_id: categoryId,
 name: pDef.name,
 slug: pDef.sku.toLowerCase(),
 short_description: pDef.description.slice(0, 120),
 description: pDef.description,
 sku: pDef.sku,
 price: pDef.price,
 compare_price: pDef.compare_price,
 stock: pDef.stock,
 low_stock_threshold: 5,
 weight: randFloat(0.1, 5.0),
 status: pDef.status,
 country_of_origin: 'India',
 is_featured: false,
 }

 const { data, error } = await supabase
 .from('products')
 .upsert(productData, { onConflict: 'vendor_id, slug' })
 .select()

 if (error) {
 console.error(` ✗ Product "${pDef.name}":`, error.message)
 continue
 }

 products.push(data[0])
 console.log(` ✓ ${pDef.name} (${pDef.status})`)
 await sleep(30)
 }
 console.log(` → ${products.length} products seeded`)
 return products
}

// ──────────────────────────────────────────────────────────────
// Section 7: Product Images
// Add images for each product
// ──────────────────────────────────────────────────────────────

const PRODUCT_IMAGES = {
 'NB-SEO-001': ['https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=600'],
 'NB-VCO-002': ['https://images.unsplash.com/photo-1526947425960-945c6e72858f?w=600'],
 'NB-CO-003': ['https://images.unsplash.com/photo-1608248543803-ba4f8c032d66?w=600'],
 'NB-HHO-004': ['https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=600'],
 'NB-AHP-005': ['https://images.unsplash.com/photo-1615485500704-8e990f9900f7?w=600'],
 'NB-SFP-006': ['https://images.unsplash.com/photo-1602606457676-fade81c97f24?w=600'],
 'KL-KSS-001': ['https://images.unsplash.com/photo-1610031003952-ef2b8e0b25d4?w=600'],
 'KL-CHT-002': ['https://images.unsplash.com/photo-1631679706909-1844bbd07221?w=600'],
 'KL-HSS-003': ['https://images.unsplash.com/photo-1614252369475-531eba835eb2?w=600'],
 'KL-CCCS-004': ['https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?w=600'],
 'KL-JTR-005': ['https://images.unsplash.com/photo-1605515298946-d062f2e9da53?w=600'],
 'KL-HCT-006': ['https://images.unsplash.com/photo-1610557892470-55d9e80c0bce?w=600'],
 'DS-OMDM-001': ['https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600'],
 'DS-FCP-002': ['https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=600'],
 'DS-SPH-003': ['https://images.unsplash.com/photo-1596097635121-14b9a1fe1947?w=600'],
 'DS-ORM-004': ['https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600'],
 'DS-TMM-005': ['https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=600'],
 'DS-PC4-006': ['https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600'],
 'EC-BCS-001': ['https://images.unsplash.com/photo-1605218427368-35b0f996d9e1?w=600'],
 'EC-CSB-002': ['https://images.unsplash.com/photo-1590794056226-79ef3a8147e1?w=600'],
 'EC-ALPP-003': ['https://images.unsplash.com/photo-1606787366850-de6330128bfc?w=600'],
 'EC-BFW-004': ['https://images.unsplash.com/photo-1584990347449-a5d9e80083da?w=600'],
 'EC-NCD-005': ['https://images.unsplash.com/photo-1585412727339-54e4bae3bbf9?w=600'],
 'EC-BSC-006': ['https://images.unsplash.com/photo-1578749556935-ef40a7ad36c9?w=600'],
 'TC-BD5-001': ['https://images.unsplash.com/photo-1609623938513-6d147f73c26f?w=600'],
 'TC-TPS-002': ['https://images.unsplash.com/photo-1609743522653-52354461eb27?w=600'],
 'TC-TGI-003': ['https://images.unsplash.com/photo-1607346256330-dee7af15f7c5?w=600'],
}

async function seedProductImages(products) {
 section('Product Images')
 let count = 0

 for (const product of products) {
 const images = PRODUCT_IMAGES[product.sku]
 if (!images) continue

 for (let i = 0; i < images.length; i++) {
 const imgData = {
 product_id: product.id,
 image_url: images[i],
 alt_text: `${product.name} - image ${i + 1}`,
 sort_order: i,
 is_primary: i === 0,
 }

 const { error } = await supabase.from('product_images').insert(imgData)
 if (error) {
 console.error(` ✗ Image for ${product.name}:`, error.message)
 continue
 }
 count++
 }
 }
 console.log(` → ${count} product images seeded`)
}

// ──────────────────────────────────────────────────────────────
// Section 8: Addresses
// Seed addresses for customer profiles
// ──────────────────────────────────────────────────────────────

const ADDRESS_DEFS = [
 // Aanya Raman (2 addresses)
 { full_name: 'Aanya Raman', phone: '+1 555 0100', address_line1: '14, East Avenue', address_line2: 'Anna Nagar', city: 'Chennai', state: 'Tamil Nadu', country: 'India', postal_code: '600040', is_default: true },
 { full_name: 'Aanya Raman', phone: '+1 555 0100', address_line1: 'Tower B, Tech Park', address_line2: 'OMR, Karapakkam', city: 'Chennai', state: 'Tamil Nadu', country: 'India', postal_code: '600097', is_default: false },
 // Ravi Krishnan
 { full_name: 'Ravi Krishnan', phone: '+91 98765 43210', address_line1: '23, Gandhi Road', address_line2: 'T Nagar', city: 'Chennai', state: 'Tamil Nadu', country: 'India', postal_code: '600017', is_default: true },
 // Meena Sundaram
 { full_name: 'Meena Sundaram', phone: '+91 87654 32109', address_line1: '45, Anna Salai', address_line2: 'Near Pondy Bazaar', city: 'Chennai', state: 'Tamil Nadu', country: 'India', postal_code: '600002', is_default: true },
 // Karthik Raja
 { full_name: 'Karthik Raja', phone: '+91 76543 21098', address_line1: '12, Bharathi Street', address_line2: 'West Mambalam', city: 'Chennai', state: 'Tamil Nadu', country: 'India', postal_code: '600033', is_default: true },
 // Lakshmi Iyer
 { full_name: 'Lakshmi Iyer', phone: '+91 65432 10987', address_line1: '78, RK Salai', address_line2: 'Mylapore', city: 'Chennai', state: 'Tamil Nadu', country: 'India', postal_code: '600004', is_default: true },
]

async function seedAddresses(customerProfiles) {
 section('Addresses')
 let count = 0
 let addrIdx = 0

 for (const profile of customerProfiles) {
 // Aanya gets 2 addresses, rest get 1
 const numAddresses = (addrIdx === 0) ? 2 : 1

 for (let j = 0; j < numAddresses && addrIdx < ADDRESS_DEFS.length; j++, addrIdx++) {
 const addrDef = ADDRESS_DEFS[addrIdx]
 const addrData = {
 user_id: profile.id,
 ...addrDef,
 }

 const { error } = await supabase.from('addresses').insert(addrData)
 if (error) {
 console.error(` ✗ Address for ${addrDef.full_name}:`, error.message)
 continue
 }
 console.log(` ✓ ${addrDef.full_name} — ${addrDef.address_line1}`)
 count++
 }
 }
 console.log(` → ${count} addresses seeded`)
 return count
}

// ──────────────────────────────────────────────────────────────
// Section 9: Coupons
// Seed discount coupons
// ──────────────────────────────────────────────────────────────

async function seedCoupons(vendors) {
 section('Coupons')
 const now = new Date()

 // Find vendor IDs
 const kaveriVendor = vendors.find((v) => v.store_slug === 'kaveri-looms')
 const ecoVendor = vendors.find((v) => v.store_slug === 'eco-chettinad')

 const coupons = [
 {
 code: 'WELCOME10',
 discount_type: 'PERCENTAGE',
 discount_value: 10,
 minimum_order: 500,
 maximum_discount: 200,
 start_date: new Date(now.getTime() - 86400000 * 60).toISOString(),
 end_date: new Date(now.getTime() + 86400000 * 365).toISOString(),
 usage_limit: 10000,
 per_customer_limit: 1,
 used_count: 0,
 vendor_id: null, // platform-wide
 status: 'ACTIVE',
 },
 {
 code: 'HERITAGE20',
 discount_type: 'FIXED',
 discount_value: 200,
 minimum_order: 1000,
 maximum_discount: 200,
 start_date: new Date(now.getTime() - 86400000 * 30).toISOString(),
 end_date: new Date(now.getTime() + 86400000 * 365).toISOString(),
 usage_limit: 500,
 per_customer_limit: 2,
 used_count: 0,
 vendor_id: kaveriVendor?.id || null, // vendor-specific
 status: 'ACTIVE',
 },
 {
 code: 'NATURAL15',
 discount_type: 'PERCENTAGE',
 discount_value: 15,
 minimum_order: 300,
 maximum_discount: 500,
 start_date: new Date(now.getTime() - 86400000 * 45).toISOString(),
 end_date: new Date(now.getTime() + 86400000 * 365).toISOString(),
 usage_limit: 5000,
 per_customer_limit: 1,
 used_count: 0,
 vendor_id: null, // platform-wide
 status: 'ACTIVE',
 },
 {
 code: 'ECOFREE',
 discount_type: 'FIXED',
 discount_value: 40,
 minimum_order: 500,
 maximum_discount: 40,
 start_date: new Date(now.getTime() - 86400000 * 20).toISOString(),
 end_date: new Date(now.getTime() + 86400000 * 365).toISOString(),
 usage_limit: 2000,
 per_customer_limit: 3,
 used_count: 0,
 vendor_id: ecoVendor?.id || null, // vendor-specific
 status: 'ACTIVE',
 },
 {
 code: 'OLD50',
 discount_type: 'FIXED',
 discount_value: 50,
 minimum_order: 200,
 maximum_discount: 50,
 start_date: new Date(now.getTime() - 86400000 * 90).toISOString(),
 end_date: new Date(now.getTime() - 86400000 * 15).toISOString(), // expired
 usage_limit: 1000,
 per_customer_limit: 1,
 used_count: 847,
 vendor_id: null, // platform-wide
 status: 'INACTIVE',
 },
 ]

 const { data, error } = await supabase
 .from('coupons')
 .upsert(coupons, { onConflict: 'code' })
 .select()

 if (error) {
 console.error(' ✗ Coupons:', error.message)
 return []
 }
 console.log(` ✓ ${data.length} coupons seeded`)
 return data
}

// ──────────────────────────────────────────────────────────────
// Section 10: Banners
// Seed homepage banners
// ──────────────────────────────────────────────────────────────

async function seedBanners() {
 section('Banners')
 const now = new Date()

 const banners = [
 {
 title: 'Tamil Heritage Sale',
 description: 'Celebrate Tamil culture with handcrafted heritage products — limited time offers on Tanjore paintings, bronze idols, and more.',
 image_url: 'https://images.unsplash.com/photo-1587474260584-136574528ed5?w=1200',
 cta_text: 'Shop Now',
 cta_link: '/category/tamil-heritage',
 sort_order: 1,
 is_active: true,
 start_date: new Date(now.getTime() - 86400000 * 15).toISOString(),
 end_date: new Date(now.getTime() + 86400000 * 30).toISOString(),
 },
 {
 title: 'Wellness Festival',
 description: 'Nourish your body and soul with our curated wellness collection — cold-pressed oils, herbal powders, and Ayurvedic essentials from the Nilgiris.',
 image_url: 'https://images.unsplash.com/photo-1545205597-3d9d02c29597?w=1200',
 cta_text: 'Explore Wellness',
 cta_link: '/category/wellness',
 sort_order: 2,
 is_active: true,
 start_date: new Date(now.getTime() - 86400000 * 10).toISOString(),
 end_date: new Date(now.getTime() + 86400000 * 20).toISOString(),
 },
 {
 title: 'New Vendors Welcome',
 description: 'Discover fresh finds from our newest Tamil Nadu vendors — handloom textiles, artisan crafts, and authentic Chettinad products.',
 image_url: 'https://images.unsplash.com/photo-1558618666-fcd25c85f82e?w=1200',
 cta_text: 'Discover More',
 cta_link: '/vendors',
 sort_order: 3,
 is_active: true,
 start_date: new Date(now.getTime() - 86400000 * 5).toISOString(),
 end_date: new Date(now.getTime() + 86400000 * 25).toISOString(),
 },
 ]

 const { data, error } = await supabase
 .from('banners')
 .upsert(banners, { onConflict: 'title' })
 .select()

 if (error) {
 console.error(' ✗ Banners:', error.message)
 return []
 }
 console.log(` ✓ ${data.length} banners seeded`)
 return data
}

// ──────────────────────────────────────────────────────────────
// Section 11: Settings
// Seed platform-wide configuration settings
// ──────────────────────────────────────────────────────────────

async function seedSettings() {
 section('Settings')
 const settings = [
 { key: 'platform_name', value: 'VAAHAY', description: 'Platform display name' },
 { key: 'platform_tagline', value: 'Your Tamil Nest', description: 'Platform tagline' },
 { key: 'default_commission_rate', value: 10, description: 'Default vendor commission rate (%)' },
 { key: 'currency', value: 'INR', description: 'Default currency' },
 { key: 'free_shipping_threshold', value: 500, description: 'Free shipping above this amount (INR)' },
 ]

 const { data, error } = await supabase
 .from('settings')
 .upsert(settings, { onConflict: 'key' })
 .select()

 if (error) {
 console.error(' ✗ Settings:', error.message)
 return []
 }
 console.log(` ✓ ${data.length} settings seeded`)
 return data
}

// ──────────────────────────────────────────────────────────────
// Section 12: Orders
// Create orders with items, payments, commissions, reviews, notifications
// ──────────────────────────────────────────────────────────────

const ORDER_STATUSES = ['PLACED', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED']
const PAYMENT_METHODS = ['credit_card', 'debit_card', 'upi', 'net_banking', 'wallet', 'cod']
const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED']

const REVIEW_TITLES = [
 'Excellent quality!',
 'Loved it — very authentic',
 'Great value for money',
 'Will definitely buy again',
 'Amazing craftsmanship',
 'Superb product quality',
 'Very happy with purchase',
 'Authentic taste and quality',
 'Good quality for the price',
 'Beautifully made',
]

const REVIEW_COMMENTS = [
 'Really happy with this purchase. The quality exceeded my expectations. You can tell it is genuinely made with care. Would definitely recommend to friends and family in Chennai.',
 'Authentic product, just like what I remember from my grandmother\'s kitchen. Fast delivery too! The packaging was excellent and the product arrived in perfect condition.',
 'Beautifully made and arrived well-packaged. Very satisfied with the overall experience on VAAHAY. Will be ordering more for my family during the festival season.',
 'The product is exactly as described. Great value for money. I appreciate that VAAHAY supports genuine Tamil artisans and small businesses.',
 'Impressed by the quality and authenticity. VAAHAY is now my go-to marketplace for traditional Tamil products. The customer service was also very responsive.',
 'Wonderful product! The craftsmanship is excellent. My family loved it for Deepavali. Already planning my next order for Pongal shopping.',
 'Got this as a gift for my mother and she was thrilled. The packaging was excellent with a nice traditional touch. Will definitely order again.',
 'The quality is top-notch. You can tell this is genuine handmade work from Tamil Nadu. Worth every rupee. Looking forward to more products from this vendor.',
 'Fast shipping and excellent product. Used it during our family function and got many compliments. Thank you VAAHAY for making authentic products accessible.',
 'Good packaging, timely delivery, and the product quality is very good. The price is fair for the quality. Hope VAAHAY brings more such products from Tamil artisans.',
]

const CUSTOMER_NOTIFICATIONS = [
 { title: 'Welcome to VAAHAY!', message: 'Discover the best of Tamil Nadu products from trusted local vendors.', type: 'info' },
 { title: 'Your order has been placed', message: 'Your order has been confirmed and will be processed shortly.', type: 'order' },
 { title: 'New coupon available!', message: 'Use WELCOME10 for 10% off on your first order above ₹500.', type: 'success' },
]

const VENDOR_NOTIFICATIONS = [
 { title: 'New vendor registration approved', message: 'Your vendor account has been approved. Start listing your products now!', type: 'success' },
 { title: 'New order received', message: 'You have received a new order. Please prepare it for shipment.', type: 'order' },
]

async function seedOrders(customerProfiles, vendors, addresses, products, coupons) {
 section('Orders')
 const now = Date.now()
 const approvedVendors = vendors.filter((v) => v.status === 'APPROVED')

 // Build vendor -> products map keyed by vendor.id
 const vendorProductMap = {}
 for (const pDef of PRODUCT_DEFS) {
 const vendor = vendors[pDef.vendorIdx]
 if (!vendor) continue
 if (!vendorProductMap[vendor.id]) vendorProductMap[vendor.id] = []
 vendorProductMap[vendor.id].push(pDef)
 }

 const orders = []
 const orderItemsAll = []
 const paymentsAll = []
 const commissionsAll = []
 const vendorLedgersAll = []
 const reviewsAll = []
 const notificationsAll = []
 let invTxnCount = 0

 // Create 15 orders
 for (let orderIdx = 0; orderIdx < 15; orderIdx++) {
 const daysAgo = randInt(1, 30)
 const orderDate = new Date(now - daysAgo * 86400000 - randInt(0, 86400000))

 // Pick a random customer (fallback if no profiles yet)
 const customer = customerProfiles.length > 0 ? pick(customerProfiles) : null

 if (!customer) {
 console.warn(' ⚠ No customer profiles available — skipping orders.')
 break
 }

 // Determine order status based on age
 let status
 if (daysAgo <= 2) status = pick(ORDER_STATUSES.slice(0, 3)) // PLACED, CONFIRMED, PROCESSING
 else if (daysAgo <= 7) status = pick(ORDER_STATUSES.slice(1, 5)) // CONFIRMED..SHIPPED
 else status = pick(ORDER_STATUSES.slice(4, 6)) // SHIPPED, DELIVERED

 // Pick 1-3 vendors (ensure at least 3 orders are multi-vendor)
 let numVendors
 if (orderIdx < 3) {
 numVendors = randInt(2, Math.min(3, approvedVendors.length)) // force multi-vendor for first 3
 } else {
 numVendors = randInt(1, Math.min(3, approvedVendors.length))
 }

 const shuffled = [...approvedVendors].sort(() => rng() - 0x5fffffff)
 const orderVendors = shuffled.slice(0, numVendors)

 // Build items per vendor
 let subtotal = 0
 const vendorItems = []

 for (const vendor of orderVendors) {
 const vProducts = vendorProductMap[vendor.id] || []
 const numItems = randInt(1, 3)
 const shuffledProds = [...vProducts].sort(() => rng() - 0x5fffffff)
 const pickedProds = shuffledProds.slice(0, Math.min(numItems, shuffledProds.length))

 const items = []
 for (const pDef of pickedProds) {
 const qty = randInt(1, 3)
 const itemSubtotal = pDef.price * qty
 subtotal += itemSubtotal
 items.push({ productDef: pDef, qty, itemSubtotal })
 }
 vendorItems.push({ vendor_id: vendor.id, items })
 }

 // Shipping
 const shippingCharge = subtotal >= 500 ? 0 : 40
 const discount = subtotal >= 500 ? randFloat(50, 200) : 0
 const tax = Math.round(subtotal * 0.05 * 100) / 100
 const total = Math.round((subtotal + shippingCharge - discount + tax) * 100) / 100

 // Build address JSON
 const shippingAddr = {
 full_name: customer.full_name,
 phone: customer.phone || '+91 99999 99999',
 address_line1: '14, East Avenue',
 address_line2: 'Anna Nagar',
 city: 'Chennai',
 state: 'Tamil Nadu',
 country: 'India',
 postal_code: '600040',
 }

 // Insert order
 const orderData = {
 order_number: `VAAH${Date.now().toString().slice(-6)}-${randInt(100000, 999999)}`,
 customer_id: customer.id,
 shipping_address: shippingAddr,
 billing_address: shippingAddr,
 payment_method: pick(PAYMENT_METHODS),
 payment_status: status === 'PLACED' ? 'PENDING' : 'PAID',
 status,
 subtotal,
 discount,
 shipping: shippingCharge,
 tax,
 total,
 notes: status === 'DELIVERED' ? 'Delivered successfully to customer address.' : '',
 }

 const { data: orderRows, error: orderErr } = await supabase
 .from('orders')
 .insert(orderData)
 .select()

 if (orderErr || !orderRows || orderRows.length === 0) {
 console.error(` ✗ Order #${orderIdx + 1}:`, orderErr?.message || 'No data returned')
 continue
 }

 const order = orderRows[0]
 orders.push(order)

 // Payment record
 const paymentData = {
 order_id: order.id,
 amount: total,
 method: order.payment_method || 'cod',
 status: order.payment_status === 'PAID' ? 'SUCCESS' : 'PENDING',
 transaction_id: `TXN${Date.now().toString(36).toUpperCase()}${orderIdx}${randInt(100, 999)}`,
 }

 const { data: paymentRows } = await supabase.from('payments').insert(paymentData).select()
 if (paymentRows) paymentsAll.push(paymentRows[0])

 // Order items + commissions + ledger entries
 for (const vi of vendorItems) {
 for (const item of vi.items) {
 const pDef = item.productDef
 const product = products.find((p) => p.sku === pDef.sku) || { id: uuid() }
 const vendor = approvedVendors.find((av) => av.id === vi.vendor_id)
 const commissionRate = vendor?.commission_rate || 10
 const commissionAmount = Math.round(item.itemSubtotal * (commissionRate / 100) * 100) / 100
 const vendorEarning = Math.round((item.itemSubtotal - commissionAmount) * 100) / 100

 const itemData = {
 order_id: order.id,
 product_id: product.id,
 vendor_id: vi.vendor_id,
 product_name: pDef.name,
 product_image: null,
 quantity: item.qty,
 unit_price: pDef.price,
 subtotal: item.itemSubtotal,
 commission_rate: commissionRate,
 commission_amount: commissionAmount,
 vendor_earning: vendorEarning,
 }

 const { data: itemRows, error: itemErr } = await supabase
 .from('order_items')
 .insert(itemData)
 .select()

 if (itemErr || !itemRows || itemRows.length === 0) {
 console.error(` ✗ Order item for ${pDef.name}:`, itemErr?.message || 'No data')
 continue
 }

 const orderItem = itemRows[0]
 orderItemsAll.push(orderItem)

 // Commission record
 const commissionData = {
 order_item_id: orderItem.id,
 vendor_id: vi.vendor_id,
 order_id: order.id,
 gross_amount: item.itemSubtotal,
 commission_rate: commissionRate,
 commission_amount: commissionAmount,
 vendor_amount: vendorEarning,
 }

 const { data: commRows } = await supabase.from('commissions').insert(commissionData).select()
 if (commRows) commissionsAll.push(commRows[0])

 // Vendor ledger — SALE entry
 const saleLedger = {
 vendor_id: vi.vendor_id,
 type: 'SALE',
 amount: item.itemSubtotal,
 reference_type: 'order_item',
 reference_id: orderItem.id,
 description: `Sale: ${pDef.name} (x${item.qty}) — Order ${order.id.toString().slice(0, 8)}`,
 }

 const { data: saleRows } = await supabase.from('vendor_ledger').insert(saleLedger).select()
 if (saleRows) vendorLedgersAll.push(saleRows[0])

 // Vendor ledger — COMMISSION entry
 const commLedger = {
 vendor_id: vi.vendor_id,
 type: 'COMMISSION',
 amount: -commissionAmount,
 reference_type: 'order_item',
 reference_id: orderItem.id,
 description: `Platform commission @${commissionRate}% on ${pDef.name}`,
 }

 const { data: commLedRows } = await supabase.from('vendor_ledger').insert(commLedger).select()
 if (commLedRows) vendorLedgersAll.push(commLedRows[0])

 // Inventory transaction
 const invTxn = {
 product_id: product.id,
 vendor_id: vi.vendor_id,
 type: 'SALE',
 quantity: item.qty,
 reference_id: orderItem.id,
 notes: `Order #${order.id.toString().slice(0, 8)}`,
 }

 const { error: invErr } = await supabase.from('inventory_transactions').insert(invTxn)
 if (!invErr) invTxnCount++
 }
 }

 // Reviews for delivered orders
 if (status === 'DELIVERED') {
 const orderItemsForReview = orderItemsAll.filter((oi) => oi.order_id === order.id)
 for (const item of orderItemsForReview) {
 // ~70% chance of review
 if (rng() % 10 < 3) continue

 const reviewData = {
 product_id: item.product_id,
 customer_id: customer.id,
 vendor_id: item.vendor_id,
 order_item_id: item.id,
 rating: randInt(3, 5),
 title: pick(REVIEW_TITLES),
 comment: pick(REVIEW_COMMENTS),
 is_verified_purchase: true,
 status: 'APPROVED',
 }

 const { data: reviewRows } = await supabase.from('reviews').insert(reviewData).select()
 if (reviewRows) reviewsAll.push(reviewRows[0])
 }
 }

 // Notifications
 // Customer notification for this order
 const custNotifData = {
 user_id: customer.id,
 title: `Order #${order.id.toString().slice(0, 8)} — ${status}`,
 message: `Your order has been ${status.toLowerCase()}. Total: ₹${total.toFixed(2)}`,
 type: 'order',
 data: { order_id: order.id, status },
 }

 const { data: custNotifRows } = await supabase.from('notifications').insert(custNotifData).select()
 if (custNotifRows) notificationsAll.push(custNotifRows[0])

 // Vendor notifications for each vendor in this order
 for (const vi of vendorItems) {
 const vendor = approvedVendors.find((av) => av.id === vi.vendor_id)
 if (!vendor) continue

 const vNotifData = {
 user_id: vendor.profile_id,
 title: 'New order received',
 message: `You have a new ${status.toLowerCase()} order. Please check your dashboard.`,
 type: 'order',
 data: { order_id: order.id, status },
 }

 const { data: vNotifRows } = await supabase.from('notifications').insert(vNotifData).select()
 if (vNotifRows) notificationsAll.push(vNotifRows[0])
 }

 // Also add some general notifications for each customer
 for (const cp of customerProfiles) {
 const notifDef = pick(CUSTOMER_NOTIFICATIONS)
 const generalNotif = {
 user_id: cp.id,
 title: notifDef.title,
 message: notifDef.message,
 type: notifDef.type,
 data: {},
 }
 const { data: gNotifRows } = await supabase.from('notifications').insert(generalNotif).select()
 if (gNotifRows) notificationsAll.push(gNotifRows[0])
 }

 // General notifications for each vendor
 for (const v of approvedVendors) {
 const notifDef = pick(VENDOR_NOTIFICATIONS)
 const vGenNotif = {
 user_id: v.profile_id,
 title: notifDef.title,
 message: notifDef.message,
 type: notifDef.type,
 data: {},
 }
 const { data: vgNotifRows } = await supabase.from('notifications').insert(vGenNotif).select()
 if (vgNotifRows) notificationsAll.push(vgNotifRows[0])
 }

 console.log(` ✓ Order #${order.id.toString().slice(0, 8)} | ${customer.full_name} | ${status} | ₹${total.toFixed(2)} | ${vendorItems.length} vendor(s)`)
 await sleep(50)
 }

 console.log(` → ${orders.length} orders, ${orderItemsAll.length} items, ${paymentsAll.length} payments, ${commissionsAll.length} commissions, ${vendorLedgersAll.length} ledger entries, ${reviewsAll.length} reviews, ${notificationsAll.length} notifications, ${invTxnCount} inv. txns`)
 return { orders, orderItems: orderItemsAll, payments: paymentsAll, commissions: commissionsAll, ledgers: vendorLedgersAll, reviews: reviewsAll, notifications: notificationsAll, invTxnCount }
}

// ──────────────────────────────────────────────────────────────
// Section 13: Product Variants
// Add variants for select products
// ──────────────────────────────────────────────────────────────

async function seedProductVariants(products) {
 section('Product Variants')
 let count = 0

 // Add variants for a few select products
 const variantDefs = [
 { sku: 'KL-KSS-001', variants: [
 { name: 'Color', value: 'Maroon', price_adjustment: 0, stock: 8 },
 { name: 'Color', value: 'Green', price_adjustment: 500, stock: 5 },
 { name: 'Color', value: 'Blue', price_adjustment: 300, stock: 5 },
 ] },
 { sku: 'KL-HCT-006', variants: [
 { name: 'Size', value: 'Medium (30x60)', price_adjustment: 0, stock: 20 },
 { name: 'Size', value: 'Large (35x70)', price_adjustment: 100, stock: 20 },
 { name: 'Size', value: 'XL (40x80)', price_adjustment: 200, stock: 20 },
 ] },
 { sku: 'EC-BCS-001', variants: [
 { name: 'Set', value: 'Single Piece', price_adjustment: 0, stock: 50 },
 { name: 'Set', value: 'Family Pack (4)', price_adjustment: 800, stock: 20 },
 ] },
 ]

 const skuToProduct = {}
 for (const p of products) {
 skuToProduct[p.sku] = p
 }

 for (const vDef of variantDefs) {
 const product = skuToProduct[vDef.sku]
 if (!product) continue

 for (const v of vDef.variants) {
 const variantData = {
 product_id: product.id,
 ...v,
 sku: `${product.sku}-${v.value.toUpperCase().replace(/\s/g, '-')}`,
 }

 const { error } = await supabase.from('product_variants').insert(variantData)
 if (error) {
 console.error(` ✗ Variant ${product.name} (${v.name}: ${v.value}):`, error.message)
 continue
 }
 count++
 }
 }
 console.log(` → ${count} product variants seeded`)
}

// ──────────────────────────────────────────────────────────────
// Main Orchestrator
// Seeds data in FK-respecting order
// ──────────────────────────────────────────────────────────────

export async function seed() {
 const startTime = Date.now()
 console.log('\n🌱 VAAHAY Database Seeding')
 console.log('═'.repeat(50))

 // Step 1: Create Auth users (required before profiles)
 const authUsers = await seedAuthUsers()
 console.log(`\n → ${authUsers.length} auth users processed\n`)
 if (authUsers.length === 0) {
 console.error('[SEED] No auth users created. Aborting.')
 process.exit(1)
 }

 // Step 2: Insert profiles linked to auth users
 const profiles = await seedProfiles(authUsers)
 const customerProfiles = profiles.filter((p) => p.role === 'customer')
 const vendorProfiles = profiles.filter((p) => p.role === 'vendor')
 const adminProfiles = profiles.filter((p) => p.role === 'super_admin')

 // Step 3: Insert vendors linked to vendor profiles
 const vendors = await seedVendors(vendorProfiles)

 // Step 4: Add vendor verification documents
 await seedVendorDocuments(vendors)

 // Step 5: Seed categories (referenced by products)
 const categories = await seedCategories()

 // Step 6: Seed products (FK to vendors and categories)
 const products = await seedProducts(vendors, categories)

 // Step 7: Seed product images
 await seedProductImages(products)

 // Step 8: Seed product variants
 await seedProductVariants(products)

 // Step 9: Seed customer addresses (FK to profiles)
 await seedAddresses(customerProfiles)

 // Step 10: Seed coupons (FK to vendors)
 const coupons = await seedCoupons(vendors)

 // Step 11: Seed banners
 await seedBanners()

 // Step 12: Seed settings
 const settings = await seedSettings()

 // Step 13: Seed initial inventory transactions
 section('Initial Inventory')
 let invCount = 0
 for (const p of products) {
 const pDef = PRODUCT_DEFS.find((pd) => pd.sku === p.sku)
 if (!pDef) continue
 const vIdx = pDef.vendorIdx
 const vendor = vendors[vIdx]
 if (!vendor) continue

 const { error } = await supabase.from('inventory_transactions').insert({
 product_id: p.id,
 vendor_id: vendor.id,
 type: 'RESTOCK',
 quantity: pDef.stock,
 reference_type: 'initial',
 notes: 'Initial stock on product creation',
 })
 if (!error) invCount++
 await sleep(10)
 }
 console.log(` → ${invCount} initial inventory transactions seeded`)

 // Step 14: Seed orders and related records
 const orderData = await seedOrders(customerProfiles, vendors, [], products, coupons)

 // ──────────────────────────────────────────────
 // Summary
 // ──────────────────────────────────────────────
 const elapsed = ((Date.now() - startTime) / 1000).toFixed(1)
 console.log('\n' + '═'.repeat(50))
 console.log('🌿 Seed Summary')
 console.log('═'.repeat(50))
 console.log(` Auth Users: ${authUsers.length}`)
 console.log(` Profiles: ${profiles.length}`)
 console.log(` ├─ Admins: ${adminProfiles.length}`)
 console.log(` ├─ Vendors: ${vendorProfiles.length}`)
 console.log(` └─ Customers: ${customerProfiles.length}`)
 console.log(` Vendors: ${vendors.length}`)
 console.log(` Categories: ${categories.length}`)
 console.log(` Products: ${products.length}`)
 console.log(` Coupons: ${coupons.length}`)
 console.log(` Banners: 3`)
 console.log(` Settings: ${settings.length}`)
 console.log('─'.repeat(50))
 console.log(` Orders: ${orderData.orders.length}`)
 console.log(` Order Items: ${orderData.orderItems.length}`)
 console.log(` Payments: ${orderData.payments.length}`)
 console.log(` Commissions: ${orderData.commissions.length}`)
 console.log(` Ledger Entries: ${orderData.ledgers.length}`)
 console.log(` Reviews: ${orderData.reviews.length}`)
 console.log(` Notifications: ${orderData.notifications.length}`)
 console.log('─'.repeat(50))
 console.log(` ⏱ Completed in ${elapsed}s`)
 console.log('═'.repeat(50))
 console.log('\n✨ VAAHAY database seeded successfully!\n')
 console.log('Demo accounts:')
 console.log(' ┌─────────────────────────────────────────────')
 console.log(' │ Admin: admin@vaahay.com / Admin@123')
 console.log(' │ Vendor: seller@vaahay.com / Seller@123')
 console.log(' │ Customer: aanya@vaahay.com / Customer@123')
 console.log(' │ Customer: ravi@test.com / Test@123')
 console.log(' │ Customer: meena@test.com / Test@123')
 console.log(' │ Customer: karthik@test.com / Test@123')
 console.log(' │ Customer: lakshmi@test.com / Test@123')
 console.log(' └─────────────────────────────────────────────\n')
}

export default seed
