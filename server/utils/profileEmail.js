import { supabase } from '../config/supabase.js'
import { getFirebaseAuthAdmin, isFirebaseAdminConfigured } from '../config/firebaseAdmin.js'

/** Email for admin customer views. Passwords are never read or returned. */
export async function emailForProfile(profile) {
  if (!profile) return null
  if (profile.email) return profile.email

  if (profile.firebase_uid && isFirebaseAdminConfigured()) {
    try {
      const record = await getFirebaseAuthAdmin().getUser(profile.firebase_uid)
      return record.email || null
    } catch (err) {
      console.error('[profile email] Firebase lookup failed:', err.message)
    }
  }

  if (profile.auth_user_id) {
    const { data } = await supabase.auth.admin.getUserById(profile.auth_user_id)
    return data?.user?.email || null
  }

  return null
}
