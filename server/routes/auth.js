/**
 * VAAHAY Auth Routes
 *
 * POST /api/auth/register - Register customer|vendor
 * POST /api/auth/login - Login
 * POST /api/auth/logout - Logout
 * POST /api/auth/forgot-password - Request password reset
 * POST /api/auth/reset-password - Reset password
 * GET /api/auth/me - Get current user profile
 * PUT /api/auth/me - Update current user profile
 */

import express from 'express'
import { supabase, createAuthClient } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'

const router = express.Router()

/**
 * POST /api/auth/register
 * Body: { name, email, password, phone?, role?: 'customer'|'vendor' }
 */
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, phone, role: rawRole } = req.body

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'name, email and password are required' })
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' })
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Invalid email format' })
    }

    const role = rawRole === 'vendor' ? 'vendor' : 'customer'
    const normalizedEmail = email.toLowerCase().trim()

    // Server-side Admin Auth createUser (service role) — reliable for Express backends.
    // Avoids signUp quirks with secret keys / email confirmation blocking login.
    const { data, error } = await supabase.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: {
        name: name.trim(),
        phone: phone || null,
        role,
      },
    })

    if (error) {
      console.error('[auth/register] Supabase error:', error.message)
      const msg = error.message || 'Registration failed'
      if (
        msg.toLowerCase().includes('already') ||
        msg.toLowerCase().includes('registered') ||
        msg.toLowerCase().includes('exists')
      ) {
        return res.status(409).json({ success: false, message: 'Email already registered' })
      }
      return res.status(400).json({ success: false, message: msg })
    }

    if (!data.user) {
      return res.status(500).json({ success: false, message: 'Registration failed – no user returned' })
    }

    // profiles has no email column — insert with auth_user_id, full_name, phone, role
    const { error: profileErr } = await supabase.from('profiles').insert({
      auth_user_id: data.user.id,
      full_name: name.trim(),
      phone: phone || null,
      role,
    })

    if (profileErr) {
      console.error('[auth/register] Profile insert error:', profileErr.message)
      // User exists in auth; profile may already exist via trigger — continue
      if (!profileErr.message?.includes('duplicate') && profileErr.code !== '23505') {
        return res.status(500).json({ success: false, message: 'Account created but profile setup failed' })
      }
    }

    return res.status(201).json({
      success: true,
      data: {
        id: data.user.id,
        email: data.user.email,
        name,
        phone,
        role,
      },
      message: 'Account created successfully',
    })
  } catch (err) {
    console.error('[auth/register] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})


/**
 * POST /api/auth/login
 * Body: { email, password }
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' })
    }

    // Disposable client — NEVER sign in on the shared service-role client
    const authClient = createAuthClient()
    const { data, error } = await authClient.auth.signInWithPassword({
      email: email.toLowerCase().trim(),
      password,
    })

    if (error || !data?.session) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' })
    }

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: data.user.id,
          email: data.user.email,
        },
        token: data.session.access_token,
        refreshToken: data.session.refresh_token,
      },
    })
  } catch (err) {
    console.error('[auth/login] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * POST /api/auth/logout
 */
router.post('/logout', requireAuth, async (req, res) => {
  try {
    // Client clears tokens; avoid mutating the shared service-role session
    return res.status(200).json({ success: true, message: 'Logged out successfully' })
  } catch (err) {
    return res.status(200).json({ success: true, message: 'Logged out' })
  }
})

/**
 * POST /api/auth/forgot-password
 * Body: { email }
 */
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' })
    }

    const { error } = await supabase.auth.resetPasswordForEmail(
      email.toLowerCase().trim(),
    )

    if (error) {
      console.error('[auth/forgot-password] Supabase error:', error.message)
      return res.status(400).json({ success: false, message: error.message || 'Failed to send reset email' })
    }

    return res.status(200).json({
      success: true,
      message: 'If an account with that email exists, a password reset link has been sent.',
    })
  } catch (err) {
    console.error('[auth/forgot-password] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * POST /api/auth/reset-password
 * Body: { token, password }
 */
router.post('/reset-password', async (req, res) => {
  try {
    const { token, password } = req.body

    if (!token || !password) {
      return res.status(400).json({ success: false, message: 'Token and password are required' })
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' })
    }

    const { error } = await supabase.auth.updateUser(token, {
      password,
    })

    if (error) {
      console.error('[auth/reset-password] Supabase error:', error.message)
      return res.status(400).json({ success: false, message: error.message || 'Password reset failed' })
    }

    return res.status(200).json({ success: true, message: 'Password reset successful' })
  } catch (err) {
    console.error('[auth/reset-password] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * GET /api/auth/me
 */
router.get('/me', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, phone, avatar_url, role, created_at, updated_at')
      .eq('id', req.user.profileId)
      .single()

    if (error || !data) {
      return res.status(404).json({ success: false, message: 'Profile not found' })
    }

    const result = {
      ...data,
      email: req.user.email || null,
    }

    if (data.role === 'vendor') {
      const { data: vendor } = await supabase
        .from('vendors')
        .select('id, status')
        .eq('profile_id', data.id)
        .maybeSingle()

      if (vendor) {
        result.vendor_id = vendor.id
        result.vendor_status = vendor.status
      }
    }

    return res.status(200).json({ success: true, data: result })
  } catch (err) {
    console.error('[auth/me] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * PUT /api/auth/me
 * Body: { name?, phone? }
 */
router.put('/me', requireAuth, async (req, res) => {
  try {
    const { name, phone } = req.body
    const updates = {}

    if (name !== undefined) updates.full_name = name.trim()
    if (phone !== undefined) updates.phone = phone || null
    updates.updated_at = new Date().toISOString()

    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', req.user.profileId)
      .select('id, full_name, phone, avatar_url, role, created_at, updated_at')
      .single()

    if (error || !data) {
      return res.status(500).json({ success: false, message: 'Failed to update profile' })
    }

    return res.status(200).json({
      success: true,
      data: { ...data, email: req.user.email || null },
    })
  } catch (err) {
    console.error('[auth/me] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
