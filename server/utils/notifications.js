/**
 * Shared notification helpers (service-role inserts).
 * Schema types allowed: info | success | warning | error | order | payment | review
 */

import { supabase } from '../config/supabase.js'

const ALLOWED_TYPES = new Set(['info', 'success', 'warning', 'error', 'order', 'payment', 'review'])

function normalizeType(type) {
  if (ALLOWED_TYPES.has(type)) return type
  if (type === 'payment' || type?.includes('payment')) return 'payment'
  if (type === 'order' || type?.includes('order')) return 'order'
  if (type === 'review') return 'review'
  return 'info'
}

/**
 * Insert a notification for a single profile (profiles.id).
 */
export async function notifyUser({ userId, title, message, type = 'info', data = null }) {
  if (!userId || !title || !message) return null
  const { data: row, error } = await supabase
    .from('notifications')
    .insert({
      user_id: userId,
      title,
      message,
      type: normalizeType(type),
      data,
      read: false,
    })
    .select()
    .single()

  if (error) {
    console.error('[notifyUser]', error.message)
    return null
  }
  return row
}

/**
 * Notify every super_admin profile.
 */
export async function notifyAdmins({ title, message, type = 'info', data = null }) {
  const { data: admins, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('role', 'super_admin')

  if (error) {
    console.error('[notifyAdmins]', error.message)
    return []
  }

  const results = []
  for (const admin of admins || []) {
    const row = await notifyUser({
      userId: admin.id,
      title,
      message,
      type,
      data,
    })
    if (row) results.push(row)
  }
  return results
}
