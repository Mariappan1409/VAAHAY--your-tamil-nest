/**
 * VAAHAY Express API
 *
 * React Frontend → Express Backend → Supabase → PostgreSQL
 *
 * Privileged Supabase credentials stay on the server only.
 */

import './config/loadEnv.js'
import express from 'express'
import cors from 'cors'
import { validateEnv, getPort } from './config/env.js'
import healthRoutes from './routes/health.js'
import authRoutes from './routes/auth.js'
import productRoutes from './routes/products.js'
import cartRoutes from './routes/cart.js'
import wishlistRoutes from './routes/wishlist.js'
import orderRoutes from './routes/orders.js'
import vendorRoutes from './routes/vendors.js'
import adminRoutes from './routes/admin.js'
import reviewRoutes from './routes/reviews.js'
import couponRoutes from './routes/coupons.js'
import notificationRoutes from './routes/notifications.js'
import uploadRoutes from './routes/upload.js'
import paymentRoutes from './routes/payments.js'
import addressRoutes from './routes/addresses.js'
import bannerRoutes from './routes/banners.js'

validateEnv()

const app = express()
const port = getPort()
const clientUrl = process.env.CLIENT_URL

app.use(
 cors({
 origin: clientUrl,
 credentials: true,
 }),
)
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

// Health
app.use('/api/health', healthRoutes)

// Auth (no auth required)
app.use('/api/auth', authRoutes)

// Products (public read, vendor write)
app.use('/api/products', productRoutes)

// Public banners
app.use('/api/banners', bannerRoutes)

// Cart (auth required)
app.use('/api/cart', cartRoutes)

// Wishlist (auth required)
app.use('/api/wishlist', wishlistRoutes)

// Orders (auth required)
app.use('/api/orders', orderRoutes)

// Vendors (public read, auth for own data)
app.use('/api/vendors', vendorRoutes)

// Reviews
app.use('/api/reviews', reviewRoutes)

// Coupons
app.use('/api/coupons', couponRoutes)

// Notifications
app.use('/api/notifications', notificationRoutes)

// Upload
app.use('/api/upload', uploadRoutes)

// Addresses
app.use('/api/addresses', addressRoutes)

// Payments
app.use('/api/payments', paymentRoutes)

// Admin (super_admin only)
app.use('/api/admin', adminRoutes)

// 404
app.use((_req, res) => {
 res.status(404).json({
 success: false,
 message: 'Not found',
 })
})

// Error handler
app.use((err, _req, res, _next) => {
 console.error('[VAAHAY] Unhandled error:', err.message)
 res.status(500).json({
 success: false,
 message: 'Internal server error',
 })
})

app.listen(port, () => {
 console.log(`[VAAHAY] API listening on http://localhost:${port}`)
 console.log(`[VAAHAY] CORS origin: ${clientUrl}`)
})
