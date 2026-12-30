import { supabase } from '../config/supabase.js'

const PROFILE_COLUMNS =
  'id, full_name, phone, avatar_url, role, email, firebase_uid, auth_user_id, created_at, updated_at'

function missingSchema(error) {
  if (!error) return false
  if (error.code === '42703' || error.code === 'PGRST204') return true
  const message = String(error.message || '')
  return /does not exist|could not find.*column/i.test(message) && /firebase_uid|email/i.test(message)
}

function schemaError() {
  const err = new Error('Apply database migration 006_firebase_uid.sql before using Firebase sign-in.')
  err.status = 503
  throw err
}

async function applyProfilePatch(profile, { name, phone, email }) {
  const patch = { updated_at: new Date().toISOString() }
  let changed = false
  if (name && name.trim() && name.trim() !== profile.full_name) {
    patch.full_name = name.trim()
    changed = true
  }
  if (phone !== undefined && phone !== null && phone !== profile.phone) {
    patch.phone = phone || null
    changed = true
  }
  if (email && !profile.email) {
    patch.email = email
    changed = true
  }
  if (!changed) return accountPayload(profile, email)

  const { data: updated, error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', profile.id)
    .select(PROFILE_COLUMNS)
    .single()

  if (error) throw error
  return accountPayload(updated, email)
}

async function accountPayload(profile, email) {
  const result = {
    ...profile,
    email: profile.email || email || null,
  }

  if (profile.role === 'vendor') {
    const { data: vendor } = await supabase
      .from('vendors')
      .select('id, status, store_name, city, country')
      .eq('profile_id', profile.id)
      .maybeSingle()

    result.vendor_id = vendor?.id || null
    result.vendor_status = vendor?.status || 'PENDING'
    result.store_name = vendor?.store_name || null
    result.store_city = vendor?.city || null
    result.store_country = vendor?.country || null
  }

  return result
}

async function findProfileByEmail(email) {
  const normalized = email.toLowerCase()
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('email', normalized)
    .maybeSingle()

  if (error) {
    if (missingSchema(error)) schemaError()
    throw error
  }
  return data
}

/**
 * Resolve the marketplace profile for a verified Firebase identity.
 * Role always comes from the profiles row. A new identity is a customer.
 * An existing profile is linked only when the Firebase email is verified.
 */
export async function resolveProfile(decoded, { name, phone } = {}) {
  const uid = decoded.uid
  const email = String(decoded.email || '').toLowerCase().trim()
  if (!uid) {
    const err = new Error('Firebase account is missing an id.')
    err.status = 401
    throw err
  }

  const { data: byUid, error: uidError } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('firebase_uid', uid)
    .maybeSingle()

  if (uidError) {
    if (missingSchema(uidError)) schemaError()
    throw uidError
  }

  if (byUid) {
    return applyProfilePatch(byUid, { name, phone, email })
  }

  const existing = email ? await findProfileByEmail(email) : null
  if (existing) {
    // Already linked to this exact Firebase user (e.g., concurrent /auth/sync during sign-up)
    if (existing.firebase_uid === uid) {
      return applyProfilePatch(existing, { name, phone, email })
    }
    if (!decoded.email_verified) {
      const err = new Error(
        'Verify your email before this sign-in can be connected to the existing account.',
      )
      err.status = 403
      err.code = 'email_unverified_link'
      throw err
    }
    if (existing.firebase_uid && existing.firebase_uid !== uid) {
      const err = new Error('This email is already linked to a different sign-in.')
      err.status = 409
      throw err
    }

    const { data: linked, error } = await supabase
      .from('profiles')
      .update({
        firebase_uid: uid,
        email: existing.email || email,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select(PROFILE_COLUMNS)
      .single()

    if (error) throw error
    return accountPayload(linked, email)
  }

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .insert({
      firebase_uid: uid,
      email: email || null,
      full_name: (name && name.trim()) || decoded.name || email.split('@')[0] || 'Customer',
      phone: phone || null,
      role: 'customer',
    })
    .select(PROFILE_COLUMNS)
    .single()

  if (insertError) {
    if (missingSchema(insertError)) schemaError()
    if (insertError.code === '23505') {
      // Concurrent /api/auth/sync for the exact same Firebase user (e.g. onAuthStateChanged racing registerCustomer)
      const { data: racedByUid } = await supabase
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('firebase_uid', uid)
        .maybeSingle()

      if (racedByUid) {
        return applyProfilePatch(racedByUid, { name, phone, email })
      }

      if (email) {
        if (!decoded.email_verified) {
          const err = new Error(
            'Verify your email before this sign-in can be connected to the existing account.',
          )
          err.status = 403
          throw err
        }
        const again = await findProfileByEmail(email)
        if (again && (!again.firebase_uid || again.firebase_uid === uid)) {
          const { data: linked, error } = await supabase
            .from('profiles')
            .update({ firebase_uid: uid, updated_at: new Date().toISOString() })
            .eq('id', again.id)
            .select(PROFILE_COLUMNS)
            .single()
          if (error) throw error
          return applyProfilePatch(linked, { name, phone, email })
        }
        if (again && again.firebase_uid && again.firebase_uid !== uid) {
          const err = new Error('This email is already linked to a different sign-in.')
          err.status = 409
          throw err
        }
      }
    }
    throw insertError
  }

  return accountPayload(created, email)
}

export async function loadProfileByFirebaseUid(uid) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, full_name, firebase_uid')
    .eq('firebase_uid', uid)
    .maybeSingle()

  if (error) {
    if (missingSchema(error)) schemaError()
    throw error
  }
  return data
}
