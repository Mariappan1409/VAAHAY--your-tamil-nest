/**
 * VAAHAY Address Routes
 *
 * Schema columns: full_name, phone, address_line1, address_line2, city, state, country, postal_code
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { isValidUuid } from '../utils/sanitize.js'

const router = express.Router()

function normalizeAddressBody(body = {}) {
  const address_line1 = body.address_line1 || body.line1 || body.address || ''
  const address_line2 = body.address_line2 || body.line2 || null
  const postal_code = body.postal_code || body.pincode || body.postalCode || body.zip || ''
  return {
    full_name: String(body.full_name || body.name || body.label || '').trim(),
    phone: String(body.phone || '').trim(),
    address_line1: String(address_line1).trim(),
    address_line2: address_line2 ? String(address_line2).trim() : null,
    city: String(body.city || '').trim(),
    state: String(body.state || '').trim(),
    country: String(body.country || 'India').trim(),
    postal_code: String(postal_code).trim(),
    is_default: Boolean(body.is_default ?? body.isDefault),
  }
}

function mapAddressOut(row) {
  if (!row) return row
  return {
    ...row,
    line1: row.address_line1,
    line2: row.address_line2,
    pincode: row.postal_code,
    postalCode: row.postal_code,
    label: row.full_name,
    isDefault: row.is_default,
  }
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('addresses')
      .select('*')
      .eq('user_id', req.user.profileId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) {
      console.error('[addresses] list error:', error.message)
      return res.status(500).json({ success: false, message: 'Failed to fetch addresses' })
    }

    return res.json({ success: true, data: (data || []).map(mapAddressOut) })
  } catch (err) {
    console.error('[addresses]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.post('/', requireAuth, async (req, res) => {
  try {
    const addr = normalizeAddressBody(req.body)

    if (!addr.full_name || !addr.phone || !addr.address_line1 || !addr.city || !addr.state || !addr.postal_code) {
      return res.status(400).json({
        success: false,
        message: 'full_name, phone, address, city, state and postal code are required',
      })
    }

    if (addr.is_default) {
      await supabase
        .from('addresses')
        .update({ is_default: false })
        .eq('user_id', req.user.profileId)
    }

    const { data, error } = await supabase
      .from('addresses')
      .insert({
        user_id: req.user.profileId,
        ...addr,
      })
      .select()
      .single()

    if (error || !data) {
      console.error('[addresses/create]', error?.message || error)
      return res.status(500).json({ success: false, message: error?.message || 'Failed to create address' })
    }

    return res.status(201).json({ success: true, data: mapAddressOut(data) })
  } catch (err) {
    console.error('[addresses/create]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.put('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params
    if (!isValidUuid(id)) {
      return res.status(404).json({ success: false, message: 'Address not found' })
    }
    const { data: existing } = await supabase
      .from('addresses')
      .select('user_id')
      .eq('id', id)
      .single()

    if (!existing || existing.user_id !== req.user.profileId) {
      return res.status(404).json({ success: false, message: 'Address not found' })
    }

    const addr = normalizeAddressBody(req.body)
    const updates = { updated_at: new Date().toISOString() }

    if (req.body.full_name !== undefined || req.body.name !== undefined || req.body.label !== undefined) {
      updates.full_name = addr.full_name
    }
    if (req.body.phone !== undefined) updates.phone = addr.phone
    if (req.body.address_line1 !== undefined || req.body.line1 !== undefined || req.body.address !== undefined) {
      updates.address_line1 = addr.address_line1
    }
    if (req.body.address_line2 !== undefined || req.body.line2 !== undefined) {
      updates.address_line2 = addr.address_line2
    }
    if (req.body.city !== undefined) updates.city = addr.city
    if (req.body.state !== undefined) updates.state = addr.state
    if (req.body.country !== undefined) updates.country = addr.country
    if (req.body.postal_code !== undefined || req.body.pincode !== undefined || req.body.postalCode !== undefined) {
      updates.postal_code = addr.postal_code
    }
    if (req.body.is_default !== undefined || req.body.isDefault !== undefined) {
      updates.is_default = addr.is_default
    }

    if (updates.is_default) {
      await supabase
        .from('addresses')
        .update({ is_default: false })
        .eq('user_id', req.user.profileId)
    }

    const { data, error } = await supabase
      .from('addresses')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error || !data) {
      console.error('[addresses/update]', error?.message || error)
      return res.status(500).json({ success: false, message: 'Failed to update address' })
    }

    return res.json({ success: true, data: mapAddressOut(data) })
  } catch (err) {
    console.error('[addresses/update]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Address not found' })
    }
    const { data: existing } = await supabase
      .from('addresses')
      .select('user_id')
      .eq('id', req.params.id)
      .single()

    if (!existing || existing.user_id !== req.user.profileId) {
      return res.status(404).json({ success: false, message: 'Address not found' })
    }

    const { error } = await supabase.from('addresses').delete().eq('id', req.params.id)
    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to delete address' })
    }

    return res.json({ success: true, message: 'Address deleted' })
  } catch (err) {
    console.error('[addresses/delete]', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
