/**
 * VAAHAY Notification Routes
 *
 * GET /api/notifications - Get user's notifications
 * PUT /api/notifications/:id/read - Mark as read
 * PUT /api/notifications/read-all - Mark all as read
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'

const router = express.Router()

/**
 * GET /api/notifications
 */
router.get('/', requireAuth, async (req, res) => {
 try {
 const { data, error } = await supabase
 .from('notifications')
 .select('*')
 .eq('user_id', req.user.profileId)
 .order('created_at', { ascending: false })
 .limit(50)

 if (error) throw error

 const unreadCount = (data || []).filter(n => !n.read).length

 res.json({ success: true, data: data || [], unreadCount })
 } catch (err) {
 console.error('[notifications]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * PUT /api/notifications/:id/read
 */
router.put('/:id/read', requireAuth, async (req, res) => {
 try {
 const { data, error } = await supabase
 .from('notifications')
 .update({ read: true })
 .eq('id', req.params.id)
 .eq('user_id', req.user.profileId)
 .select()
 .single()

 if (error || !data) return res.status(404).json({ success: false, message: 'Notification not found' })
 res.json({ success: true, data })
 } catch (err) {
 console.error('[notifications/:id/read]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

/**
 * PUT /api/notifications/read-all
 */
router.put('/read-all', requireAuth, async (req, res) => {
 try {
 const { error } = await supabase
 .from('notifications')
 .update({ read: true })
 .eq('user_id', req.user.profileId)
 .eq('read', false)

 if (error) throw error
 res.json({ success: true, message: 'All notifications marked as read' })
 } catch (err) {
 console.error('[notifications/read-all]', err)
 res.status(500).json({ success: false, message: 'Internal server error' })
 }
})

export default router
