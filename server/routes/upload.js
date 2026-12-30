/**
 * VAAHAY Upload Routes
 *
 * POST /api/upload/image - Upload image to Supabase Storage (magic-byte verified, role + approval scoped)
 * DELETE /api/upload/image - Delete uploaded image (ownership & path-traversal enforced)
 */

import crypto from 'crypto'
import express from 'express'
import { supabase } from '../config/supabase.js'
import { requireAuth } from '../middleware/auth.js'

const router = express.Router()

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5 MB
const VALID_BUCKETS = ['products', 'vendors', 'categories', 'banners']

/**
 * Verify binary image signature matches the declared MIME type to block spoofed uploads.
 */
function matchesImageSignature(buf, mimeType) {
  if (!buf || buf.length < 12) return false
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  }
  if (mimeType === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    )
  }
  if (mimeType === 'image/gif') {
    const header = buf.subarray(0, 6).toString('ascii')
    return header === 'GIF87a' || header === 'GIF89a'
  }
  if (mimeType === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    )
  }
  return false
}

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

    if (req.file) {
      fileBuffer = req.file.buffer
      mimeType = req.file.mimetype || mimeType
      bucket = req.body?.bucket || bucket
    } else if (req.body?.base64) {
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

    const role = req.user.role
    const vendorBuckets = bucket === 'products' || bucket === 'vendors'
    if (role !== 'super_admin' && !(role === 'vendor' && vendorBuckets)) {
      return res.status(403).json({ success: false, message: 'You cannot upload to this bucket.' })
    }

    // Vendors must be APPROVED to upload product images
    if (role === 'vendor' && bucket === 'products') {
      const { data: vendor } = await supabase
        .from('vendors')
        .select('id, status')
        .eq('profile_id', req.user.profileId)
        .maybeSingle()

      if (!vendor || vendor.status !== 'APPROVED') {
        return res.status(403).json({
          success: false,
          message: 'Only approved vendors can upload product images.',
        })
      }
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

    if (!matchesImageSignature(fileBuffer, mimeType)) {
      return res.status(400).json({
        success: false,
        message: 'File content does not match the declared image type',
      })
    }

    const ext = mimeType.split('/')[1] || 'jpeg'
    const timestamp = Date.now()
    const rand = crypto.randomBytes(6).toString('hex')
    const ownerFolder = String(req.user.profileId || req.user.id)
    const safeFileName = `${bucket}/${ownerFolder}/${timestamp}-${rand}.${ext}`

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(safeFileName, fileBuffer, {
        contentType: mimeType,
        upsert: false,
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
 * DELETE /api/upload/image - Delete uploaded image (strict ownership & role enforcement)
 * Query: path, bucket
 */
router.delete('/image', requireAuth, async (req, res) => {
  try {
    const rawPath = String(req.query.path || '').trim()
    const bucket = String(req.query.bucket || 'products').trim()

    if (!rawPath) {
      return res.status(400).json({ success: false, message: 'path is required' })
    }

    if (!VALID_BUCKETS.includes(bucket)) {
      return res.status(400).json({
        success: false,
        message: `Invalid bucket. Allowed: ${VALID_BUCKETS.join(', ')}`,
      })
    }

    if (rawPath.includes('..') || rawPath.includes('\\') || rawPath.startsWith('/')) {
      return res.status(400).json({ success: false, message: 'Invalid storage path' })
    }

    const role = req.user.role
    if (role !== 'super_admin') {
      if (role !== 'vendor' || !['products', 'vendors'].includes(bucket)) {
        return res.status(403).json({ success: false, message: 'Forbidden – insufficient permissions' })
      }
      const ownerPrefix = `${bucket}/${req.user.profileId}/`
      const legacyPrefix = `${bucket}/${String(req.user.profileId).slice(0, 8)}/`
      if (!rawPath.startsWith(ownerPrefix) && !rawPath.startsWith(legacyPrefix)) {
        return res.status(403).json({
          success: false,
          message: 'You can only delete files from your own storage folder',
        })
      }
    }

    const { error } = await supabase.storage
      .from(bucket)
      .remove([rawPath])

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
