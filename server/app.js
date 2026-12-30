/**
 * VAAHAY Express Application Factory
 *
 * Kept separate from server.js so integration tests can mount the exact
 * production middleware and routes without side-effecting port binding.
 */

import express from 'express'
import cors from 'cors'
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
import contactRoutes from './routes/contact.js'
import sitemapRoutes from './routes/sitemap.js'
import { securityHeaders, rateLimit } from './middleware/security.js'

export function getAllowedOrigins() {
  return String(process.env.CLIENT_URL || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

export function createApp() {
  const app = express()
  const allowedOrigins = getAllowedOrigins()

  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(securityHeaders)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
        return callback(null, false)
      },
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '10mb' }))
  app.use(express.urlencoded({ extended: true, limit: '10mb' }))

  // Health
  app.use('/api/health', healthRoutes)

  // Auth (Firebase handles credential rate limits; allow normal multi-tab/NAT session sync)
  app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 300, name: 'auth' }), authRoutes)

  // Products (public read, approved vendor write)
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

  app.use('/api/contact', contactRoutes)
  app.use('/api/sitemap.xml', sitemapRoutes)

  // Admin (super_admin only)
  app.use('/api/admin', adminRoutes)

  // 404
  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      message: 'Not found',
    })
  })

  // Error handler (handles malformed JSON cleanly as 400)
  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid JSON payload',
      })
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({
        success: false,
        message: 'Request payload is too large',
      })
    }
    console.error('[VAAHAY] Unhandled error:', err.message)
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    })
  })

  return app
}

export default createApp
