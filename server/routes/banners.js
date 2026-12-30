/**
 * VAAHAY Public Banner Routes
 *
 * GET /api/banners — Active banners within date window
 */

import express from 'express'
import { supabase } from '../config/supabase.js'

const router = express.Router()

/**
 * GET /api/banners
 * Public — is_active and within start_date/end_date window
 */
router.get('/', async (_req, res) => {
  try {
    const now = new Date().toISOString()

    const { data, error } = await supabase
      .from('banners')
      .select('id, title, description, image_url, cta_text, cta_link, sort_order, is_active, start_date, end_date')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })

    if (error) {
      console.error('[banners] Supabase error:', error)
      return res.status(500).json({ success: false, message: 'Failed to fetch banners' })
    }

    const banners = (data || []).filter((b) => {
      if (b.start_date && b.start_date > now) return false
      if (b.end_date && b.end_date < now) return false
      return true
    })

    res.set('Cache-Control', 'public, max-age=60')
    return res.status(200).json({ success: true, data: banners })
  } catch (err) {
    console.error('[banners] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
