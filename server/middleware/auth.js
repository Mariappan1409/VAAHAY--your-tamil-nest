/**
 * VAAHAY Auth Middleware
 *
 * - requireAuth : verifies JWT via Supabase Auth, attaches req.user
 * - requireRole : factory middleware for allowed roles
 * - requireSeller : ensures user is an approved vendor
 * - requireAdmin : ensures user is super_admin
 *
 * req.user contains:
 * - id: auth.users.id (the Supabase Auth user ID)
 * - email: user email
 * - profileId: profiles.id (FK used for cart, orders, addresses, wishlist)
 * - authUserId: same as id, kept for clarity
 * - role: profile role (customer, vendor, super_admin)
 */

import { supabase } from '../config/supabase.js'

/**
 * Verify the Authorization: Bearer <token> header using Supabase Auth.
 * profiles.id is NOT auth.users.id — never fall back to using the auth UUID as profileId.
 */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Missing or invalid authorization header' })
  }

  const token = header.slice('Bearer '.length).trim()
  if (!token || token === 'undefined' || token === 'null') {
    return res.status(401).json({ success: false, message: 'Missing or invalid authorization header' })
  }

  ;(async () => {
    try {
      const { data, error } = await supabase.auth.getUser(token)

      if (error || !data?.user) {
        return res.status(401).json({ success: false, message: 'Invalid or expired token' })
      }

      const user = data.user
      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('id, role, full_name')
        .eq('auth_user_id', user.id)
        .maybeSingle()

      if (profileErr) {
        console.error('[auth] Profile lookup error:', profileErr.message)
        return res.status(500).json({ success: false, message: 'Failed to resolve user profile' })
      }

      if (!profile) {
        return res.status(403).json({
          success: false,
          message: 'Profile not found for this account. Contact support or re-run demo account repair.',
        })
      }

      req.user = {
        id: user.id,
        email: user.email,
        authUserId: user.id,
        profileId: profile.id,
        role: profile.role,
        fullName: profile.full_name,
      }

      next()
    } catch (err) {
      console.error('[auth] Token verification error:', err)
      return res.status(500).json({ success: false, message: 'Authentication failed' })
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
