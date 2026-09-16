/**
 * VAAHAY Upload Routes
 *
 * POST /api/upload/image - Upload image to Supabase Storage
 * - Accepts JSON { base64, mime_type, bucket } or multipart if req.file exists
 * - Returns public URL
 * - Requires auth
 */

import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'

const router = express.Router()

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5 MB
const VALID_BUCKETS = ['products', 'vendors', 'categories', 'banners']

/**
 * POST /api/upload/image
 * JSON: { base64, mime_type?, bucket? }
 * multipart: req.file + body.bucket
 */
router.post('/image', requireAuth, async (req, res) => {
  try {
    let fileBuffer = null
    let mimeType = 'image/jpeg'
    let bucket = 'products'

    // Multipart path (if multer or similar populated req.file)
    if (req.file) {
      fileBuffer = req.file.buffer
      mimeType = req.file.mimetype || mimeType
      bucket = req.body?.bucket || bucket
    } else if (req.body?.base64) {
      // JSON base64 body
      const raw = String(req.body.base64)
      const base64Data = raw.includes(',') ? raw.split(',')[1] : raw
      fileBuffer = Buffer.from(base64Data, 'base64')
      mimeType = req.body.mime_type || req.body.mimeType || mimeType
      bucket = req.body.bucket || bucket
    } else if (Buffer.isBuffer(req.body)) {
      fileBuffer = req.body
      mimeType = req.headers['content-type'] || mimeType
      bucket = req.query.bucket || bucket
    } else {
      return res.status(400).json({
        success: false,
        message: 'Provide JSON { base64, mime_type, bucket } or multipart file',
      })
    }

    if (!fileBuffer || fileBuffer.length === 0) {
      return res.status(400).json({ success: false, message: 'Empty file buffer rejected' })
    }

    if (!VALID_BUCKETS.includes(bucket)) {
      return res.status(400).json({
        success: false,
        message: `Invalid bucket. Allowed: ${VALID_BUCKETS.join(', ')}`,
      })
    }

    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid file type. Allowed: ${ALLOWED_MIME_TYPES.join(', ')}`,
      })
    }

    if (fileBuffer.length > MAX_FILE_SIZE) {
      return res.status(422).json({ success: false, message: 'File size exceeds 5MB limit' })
    }

    const ext = mimeType.split('/')[1] || 'jpeg'
    const timestamp = Date.now()
    const userId = (req.user.profileId || req.user.id || 'anon').toString().slice(0, 8)
    const safeFileName = `${bucket}/${userId}/${timestamp}.${ext}`

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(safeFileName, fileBuffer, {
        contentType: mimeType,
        upsert: true,
      })

    if (uploadError) {
      console.error('[upload/image] Supabase storage error:', uploadError.message)
      return res.status(500).json({ success: false, message: 'Upload failed' })
    }

    const { data: urlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(safeFileName)

    return res.status(200).json({
      success: true,
      data: {
        url: urlData.publicUrl,
        path: uploadData.path,
        bucket,
        mime_type: mimeType,
      },
      message: 'Image uploaded successfully',
    })
  } catch (err) {
    console.error('[upload/image] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

/**
 * DELETE /api/upload/image - Delete uploaded image
 * Query: path, bucket
 */
router.delete('/image', requireAuth, async (req, res) => {
  try {
    const { path, bucket } = req.query

    if (!path) {
      return res.status(400).json({ success: false, message: 'path is required' })
    }

    const storageBucket = VALID_BUCKETS.includes(bucket) ? bucket : 'products'

    const { error } = await supabase.storage
      .from(storageBucket)
      .remove([path])

    if (error) {
      return res.status(500).json({ success: false, message: 'Failed to delete image' })
    }

    return res.status(200).json({ success: true, message: 'Image deleted' })
  } catch (err) {
    console.error('[upload/image] Unexpected error:', err)
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
