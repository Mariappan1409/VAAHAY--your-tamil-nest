const hits = new Map()
const MAX_TRACKED_KEYS = 10_000

export function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader('X-DNS-Prefetch-Control', 'off')
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none')
  next()
}

export function resetRateLimits() {
  hits.clear()
}

export function rateLimit({ windowMs, max, name }) {
  return (req, res, next) => {
    const now = Date.now()
    const key = `${name}:${req.ip || 'unknown'}`

    if (hits.size > MAX_TRACKED_KEYS) {
      for (const [entryKey, stamps] of hits.entries()) {
        const active = stamps.filter((stamp) => now - stamp < windowMs)
        if (active.length === 0) hits.delete(entryKey)
        else hits.set(entryKey, active)
      }
    }

    const recent = (hits.get(key) || []).filter((stamp) => now - stamp < windowMs)
    if (recent.length >= max) {
      hits.set(key, recent)
      return res.status(429).json({
        success: false,
        message: 'Too many requests. Try again later.',
      })
    }
    recent.push(now)
    hits.set(key, recent)
    next()
  }
}
