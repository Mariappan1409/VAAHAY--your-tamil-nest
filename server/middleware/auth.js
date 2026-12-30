/**
 * VAAHAY Auth Middleware
 *
 * requireAuth verifies a Firebase ID token, then loads role from profiles.
 * Role is never taken from the token, request body, or client storage.
 */

import { supabase } from '../config/supabase.js'
import { verifyFirebaseRequest } from './firebaseAuth.js'
import { loadProfileByFirebaseUid } from '../services/profileSync.js'

export function requireAuth(req, res, next) {
  ;(async () => {
    try {
      const decoded = await verifyFirebaseRequest(req)
      const profile = await loadProfileByFirebaseUid(decoded.uid)

      if (!profile) {
        return res.status(403).json({
          success: false,
          message: 'Account profile not found. Sign in again to finish account setup.',
        })
      }

      req.firebaseUser = decoded
      req.user = {
        id: decoded.uid,
        email: decoded.email || null,
        authUserId: decoded.uid,
        firebaseUid: decoded.uid,
        profileId: profile.id,
        role: profile.role,
        fullName: profile.full_name,
      }

      next()
    } catch (err) {
      const status = err.status || 500
      if (status >= 500) console.error('[auth] Token verification error:', err.message)
      return res.status(status).json({
        success: false,
        message: status === 401 ? 'Invalid or expired token' : err.message || 'Authentication failed',
      })
    }
  })()
}

/**
 * Factory: return middleware that allows only the given roles.
 */
export function requireRole(allowedRoles) {
 const allowed = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles]

 return async (req, res, next) => {
 if (!req.user) {
 return res.status(401).json({ success: false, message: 'Authentication required' })
 }

 if (!allowed.includes(req.user.role)) {
 return res.status(403).json({ success: false, message: 'Forbidden – insufficient permissions' })
 }

 next()
 }
}

/**
 * Ensure the authenticated user is an approved vendor.
 * Attaches req.vendor with vendor row data.
 */
export async function requireSeller(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required' })
  }

  if (req.user.role !== 'vendor') {
    return res.status(403).json({ success: false, message: 'Forbidden – vendor access only' })
  }

  try {
    const { data: vendor, error } = await supabase
      .from('vendors')
      .select('id, status, commission_rate')
      .eq('profile_id', req.user.profileId)
      .single()

    if (error || !vendor) {
      return res.status(403).json({ success: false, message: 'Vendor profile not found' })
    }

    if (vendor.status !== 'APPROVED') {
      return res.status(403).json({ success: false, message: `Vendor account is ${vendor.status}` })
    }

    req.vendor = vendor
    next()
  } catch (err) {
    console.error('[auth] Seller check error:', err)
    return res.status(500).json({ success: false, message: 'Authorization failed' })
  }
}

/**
 * Ensure the authenticated user is a super_admin.
 */
export async function requireAdmin(req, res, next) {
 if (!req.user) {
 return res.status(401).json({ success: false, message: 'Authentication required' })
 }

 if (req.user.role !== 'super_admin') {
 return res.status(403).json({ success: false, message: 'Forbidden – admin access only' })
 }

 next()
}
