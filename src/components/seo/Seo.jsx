import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const PRIVATE = [
  /^\/admin(?:\/|$)/,
  /^\/vendor(?:\/|$)/,
  /^\/cart(?:\/|$)/,
  /^\/checkout(?:\/|$)/,
  /^\/orders(?:\/|$)/,
  /^\/profile(?:\/|$)/,
  /^\/addresses(?:\/|$)/,
  /^\/notifications(?:\/|$)/,
  /^\/wishlist(?:\/|$)/,
  /^\/login(?:\/|$)/,
  /^\/register(?:\/|$)/,
  /^\/forgot-password(?:\/|$)/,
  /^\/reset-password(?:\/|$)/,
  /^\/verify-email(?:\/|$)/,
  /^\/seller(?:\/|$)/,
]

function upsertMeta(attribute, key, content) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`)
  if (!content) {
    element?.remove()
    return
  }
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

function Seo({ title, description, noindex = false, path, jsonLd = null }) {
  const location = useLocation()

  useEffect(() => {
    const pageTitle = title ? `${title} · VAAHAY` : 'VAAHAY — Your Tamil Nest'
    const summary =
      description ||
      'VAAHAY, your Tamil nest, is a marketplace for Tamil heritage, eco-friendly, traditional, and wellness products.'
    document.title = pageTitle
    upsertMeta('name', 'description', summary)

    const privatePage = noindex || PRIVATE.some((pattern) => pattern.test(location.pathname))
    upsertMeta('name', 'robots', privatePage ? 'noindex, nofollow' : 'index, follow')

    const origin = (import.meta.env.VITE_SITE_URL || window.location.origin).replace(/\/$/, '')
    const canonical = `${origin}${path || location.pathname}`
    let link = document.head.querySelector('link[rel="canonical"]')
    if (!link) {
      link = document.createElement('link')
      link.setAttribute('rel', 'canonical')
      document.head.appendChild(link)
    }
    link.setAttribute('href', canonical)

    upsertMeta('property', 'og:title', pageTitle)
    upsertMeta('property', 'og:description', summary)
    upsertMeta('property', 'og:type', 'website')
    upsertMeta('property', 'og:url', canonical)
    upsertMeta('name', 'twitter:card', 'summary')

    let script = document.getElementById('vaahay-jsonld')
    if (jsonLd) {
      if (!script) {
        script = document.createElement('script')
        script.id = 'vaahay-jsonld'
        script.type = 'application/ld+json'
        document.head.appendChild(script)
      }
      script.textContent = JSON.stringify(jsonLd)
    } else if (script) {
      script.remove()
    }
  }, [title, description, noindex, path, jsonLd, location.pathname])

  return null
}

export default Seo
