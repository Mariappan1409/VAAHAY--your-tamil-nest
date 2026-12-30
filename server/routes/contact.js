import express from 'express'
import { notifyAdmins } from '../utils/notifications.js'
import { rateLimit } from '../middleware/security.js'

const router = express.Router()

router.post(
  '/',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 5, name: 'contact' }),
  async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim()
      const email = String(req.body?.email || '').trim().toLowerCase()
      const message = String(req.body?.message || '').trim()

      if (name.length < 2 || name.length > 80) {
        return res.status(400).json({ success: false, message: 'Enter your name.' })
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
        return res.status(400).json({ success: false, message: 'Enter a valid email address.' })
      }
      if (message.length < 10 || message.length > 2000) {
        return res.status(400).json({ success: false, message: 'Message must be between 10 and 2000 characters.' })
      }

      await notifyAdmins({
        title: 'New contact message',
        message: `${name} (${email}): ${message.slice(0, 500)}`,
        type: 'info',
        data: { name, email },
      })

      return res.status(201).json({
        success: true,
        message: 'Message sent. The VAAHAY team will reply by email.',
      })
    } catch (err) {
      console.error('[contact]', err.message)
      return res.status(500).json({ success: false, message: 'Could not send your message.' })
    }
  },
)

export default router
