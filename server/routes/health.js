import { Router } from 'express'
import { testSupabaseConnection } from '../config/supabase.js'

const router = Router()

router.get('/', (_req, res) => {
  res.json({
    success: true,
    message: 'VAAHAY API is running',
  })
})

router.get('/supabase', async (_req, res) => {
  try {
    await testSupabaseConnection()
    res.json({
      success: true,
      supabase: 'connected',
    })
  } catch (err) {
    console.error('[VAAHAY] Supabase health check failed:', err.message)
    res.status(503).json({
      success: false,
      supabase: 'disconnected',
      message: 'Unable to reach Supabase. Check server environment variables.',
    })
  }
})

export default router
