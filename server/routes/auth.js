/**
 * Account routes.
 * Identity is Firebase. This API only syncs the marketplace profile and role.
 * Passwords are never accepted here.
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { verifyFirebaseRequest } from '../middleware/firebaseAuth.js'
import { resolveProfile } from '../services/profileSync.js'

const router = express.Router()

function retired(res) {
  return res.status(410).json({
    success: false,
    message: 'This sign-in method has moved to Firebase Authentication.',
  })
}

router.post('/register', (_req, res) => retired(res))
router.post('/login', (_req, res) => retired(res))
router.post('/forgot-password', (_req, res) => retired(res))
router.post('/reset-password', (_req, res) => retired(res))

/**
 * POST /api/auth/sync
 * Header: Authorization: Bearer <firebase id token>
 * Body: { name?, phone? } — role is ignored.
 */
router.post('/sync', async (req, res) => {
  try {
    const decoded = await verifyFirebaseRequest(req)
    const name = typeof req.body?.name === 'string' ? req.body.name : undefined
    const phone = typeof req.body?.phone === 'string' ? req.body.phone : undefined
    const profile = await resolveProfile(decoded, { name, phone })
    return res.status(200).json({ success: true, data: profile })
  } catch (err) {
    const status = err.status || 500
    if (status >= 500) console.error('[auth/sync]', err.message)
    return res.status(status).json({
      success: false,
      message: err.message || 'Could not sync account',
    })
  }
})

router.post('/logout', (_req, res) => {
  return res.status(200).json({ success: true, message: 'Logged out successfully' })
})

router.get('/me', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, phone, avatar_url, role, email, created_at, updated_at')
      .eq('id', req.user.profileId)
      .single()

    if (error || !data) {
      return res.status(404).json({ success: false, message: 'Profile not found' })
    }

    const result = {
      ...data,
      email: data.email || req.user.email || null,
    }

    if (data.role === 'vendor') {
      const { data: vendor } = await supabase
        .from('vendors')
        .select('id, status, store_name, city, country')
        .eq('profile_id', data.id)
        .maybeSingle()

      result.vendor_id = vendor?.id || null
      result.vendor_status = vendor?.status || 'PENDING'
      result.store_name = vendor?.store_name || null
      result.store_city = vendor?.city || null
      result.store_country = vendor?.country || null
    }

    return res.status(200).json({ success: true, data: result })
  } catch (err) {
    console.error('[auth/me] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/me', requireAuth, async (req, res) => {
  try {
    const { name, phone } = req.body || {}
    const updates = { updated_at: new Date().toISOString() }

    if (name !== undefined) {
      const cleaned = String(name).trim()
      if (!cleaned || cleaned.length > 120) {
        return res.status(400).json({ success: false, message: 'Name must be between 1 and 120 characters' })
      }
      updates.full_name = cleaned
    }
    if (phone !== undefined) {
      const cleanedPhone = phone === null ? null : String(phone).trim()
      if (cleanedPhone && cleanedPhone.length > 30) {
        return res.status(400).json({ success: false, message: 'Phone number is too long' })
      }
      updates.phone = cleanedPhone || null
    }

    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', req.user.profileId)
      .select('id, full_name, phone, avatar_url, role, email, created_at, updated_at')
      .single()

    if (error || !data) {
      return res.status(500).json({ success: false, message: 'Failed to update profile' })
    }

    return res.status(200).json({
      success: true,
      data: { ...data, email: data.email || req.user.email || null },
    })
  } catch (err) {
    console.error('[auth/me] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
