import express from 'express'
import { supabase } from '../config/supabase.js'

const router = express.Router()

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

router.get('/', async (_req, res) => {
  const site = String(process.env.SITE_URL || '').replace(/\/$/, '')
  if (!site || !/^https?:\/\//.test(site)) {
    return res.status(503).json({
      success: false,
      message: 'Set SITE_URL to the public site origin before serving a sitemap.',
    })
  }

  try {
    const { data: products, error } = await supabase
      .from('products')
      .select('id, updated_at')
      .eq('status', 'APPROVED')
      .order('updated_at', { ascending: false })
      .limit(5000)

    if (error) throw error

    const staticPaths = ['/', '/shop', '/categories', '/about', '/contact', '/become-seller']
    const urls = [
      ...staticPaths.map((path) => ({ loc: `${site}${path}` })),
      ...(products || []).map((product) => ({
        loc: `${site}/shop/${product.id}`,
        lastmod: product.updated_at ? String(product.updated_at).slice(0, 10) : null,
      })),
    ]

    const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map((url) => {
    const lastmod = url.lastmod ? `\n    <lastmod>${escapeXml(url.lastmod)}</lastmod>` : ''
    return `  <url>\n    <loc>${escapeXml(url.loc)}</loc>${lastmod}\n  </url>`
  })
  .join('\n')}
</urlset>`

    res.setHeader('Content-Type', 'application/xml; charset=utf-8')
    res.setHeader('Cache-Control', 'public, max-age=300')
    return res.status(200).send(body)
  } catch (err) {
    console.error('[sitemap]', err.message)
    return res.status(500).json({ success: false, message: 'Could not build sitemap' })
  }
})

export default router
