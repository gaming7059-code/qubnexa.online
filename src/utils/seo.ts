import { useEffect } from 'react'

export interface BreadcrumbItem {
  name: string
  path: string
}

export interface FAQItemSEO {
  question: string
  answer: string
}

export interface PageSEOMetadata {
  title: string
  description: string
  canonicalPath?: string
  noindex?: boolean
  nofollow?: boolean
  ogType?: 'website' | 'article'
  schema?: Record<string, unknown> | Array<Record<string, unknown>>
  keywords?: string
  ogImage?: string
}

// Official canonical apex domain
export const CANONICAL_DOMAIN = 'https://qubnexa.online'

// Configurable base domain template - easy to swap for your production domain
export const SITE_DOMAIN = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SITE_URL) || CANONICAL_DOMAIN

/**
 * Normalizes a path for canonical URLs:
 * - Strips query parameters and hash fragments
 * - Collapses consecutive slashes into a single slash
 * - Ensures a leading slash
 * - Enforces trailing slash consistency: root is '/', non-root paths have no trailing slash
 */
export function normalizeCanonicalPath(path: string = '/'): string {
  if (!path) return '/'
  const cleanPath = path.split('?')[0].split('#')[0].trim()
  const collapsed = cleanPath.replace(/\/+/g, '/')
  const withLeading = collapsed.startsWith('/') ? collapsed : `/${collapsed}`
  if (withLeading === '/' || withLeading === '') {
    return '/'
  }
  return withLeading.endsWith('/') ? withLeading.slice(0, -1) : withLeading
}

/**
 * Constructs a fully qualified, deterministic canonical URL using the official apex domain.
 * Never relies on window.location.origin so previews, alternate hosts, or www requests
 * always output the authoritative apex canonical URL.
 */
export function getFullUrl(path: string = '/'): string {
  const normalizedPath = normalizeCanonicalPath(path)
  return normalizedPath === '/'
    ? `${CANONICAL_DOMAIN}/`
    : `${CANONICAL_DOMAIN}${normalizedPath}`
}

// Shared metadata collector for build-time prerendering
let ssrMetadata: PageSEOMetadata | null = null

export function setSsrMetadata(meta: PageSEOMetadata | null) {
  ssrMetadata = meta
}

export function getSsrMetadata(): PageSEOMetadata | null {
  return ssrMetadata
}

export function clearSsrMetadata() {
  ssrMetadata = null
}

export function setMetaTag(selector: string, attribute: string, value: string, createAttr: Record<string, string>) {
  let element = document.querySelector(selector)
  if (!element) {
    element = document.createElement('meta')
    Object.entries(createAttr).forEach(([k, v]) => element!.setAttribute(k, v))
    document.head.appendChild(element)
  }
  element.setAttribute(attribute, value)
}

export function removeCanonicalUrl() {
  const existingLinks = document.querySelectorAll('link[rel="canonical"]')
  existingLinks.forEach((link) => link.remove())
}

export function setCanonicalUrl(url: string) {
  const existingLinks = document.querySelectorAll('link[rel="canonical"]')
  if (existingLinks.length > 0) {
    existingLinks[0].setAttribute('href', url)
    for (let i = 1; i < existingLinks.length; i++) {
      existingLinks[i].remove()
    }
    return
  }
  const link = document.createElement('link')
  link.setAttribute('rel', 'canonical')
  link.setAttribute('href', url)
  document.head.appendChild(link)
}

export function setRobots(noindex: boolean = false, nofollow: boolean = noindex) {
  const content = noindex
    ? `noindex, ${nofollow ? 'nofollow' : 'follow'}`
    : 'index, follow, max-snippet:-1, max-image-preview:large'
  setMetaTag('meta[name="robots"]', 'content', content, { name: 'robots' })
}

export function injectStructuredData(schema?: Record<string, unknown> | Array<Record<string, unknown>>) {
  const existingScript = document.getElementById('structured-data')
  if (existingScript) {
    existingScript.remove()
  }

  if (!schema) return

  const script = document.createElement('script')
  script.id = 'structured-data'
  script.type = 'application/ld+json'

  if (Array.isArray(schema)) {
    const validItems = schema.filter(Boolean)
    if (validItems.length === 0) return
    if (validItems.length === 1) {
      script.textContent = JSON.stringify(validItems[0])
    } else {
      script.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': validItems.map((item) => {
          const { ['@context']: _, ...rest } = item
          return rest
        }),
      })
    }
  } else {
    script.textContent = JSON.stringify(schema)
  }

  document.head.appendChild(script)
}

export function usePageSEO({
  title,
  description,
  canonicalPath,
  noindex = false,
  nofollow = noindex,
  ogType = 'website',
  schema,
  keywords,
  ogImage = '/branding/qubnexa-logo.png',
}: PageSEOMetadata) {
  const effectiveCanonicalPath = canonicalPath ?? (noindex ? undefined : '/')

  // During SSR / build-time prerendering, capture metadata synchronously
  if (typeof window === 'undefined') {
    setSsrMetadata({
      title,
      description,
      canonicalPath: effectiveCanonicalPath,
      noindex,
      nofollow,
      ogType,
      schema,
      keywords,
      ogImage,
    })
  }

  useEffect(() => {
    // 1. Title
    document.title = title

    // 2. Meta description
    setMetaTag('meta[name="description"]', 'content', description, { name: 'description' })

    // 3. Keywords (if provided)
    if (keywords) {
      setMetaTag('meta[name="keywords"]', 'content', keywords, { name: 'keywords' })
    }

    // 4. Robots
    setRobots(noindex, nofollow)

    // 5. Canonical URL & Open Graph URL (omit canonical pointing to '/' on noindex error pages)
    if (effectiveCanonicalPath) {
      const fullCanonicalUrl = getFullUrl(effectiveCanonicalPath)
      setCanonicalUrl(fullCanonicalUrl)
      setMetaTag('meta[property="og:url"]', 'content', fullCanonicalUrl, { property: 'og:url' })
    } else {
      removeCanonicalUrl()
    }

    // 6. Open Graph
    setMetaTag('meta[property="og:title"]', 'content', title, { property: 'og:title' })
    setMetaTag('meta[property="og:description"]', 'content', description, { property: 'og:description' })
    setMetaTag('meta[property="og:type"]', 'content', ogType, { property: 'og:type' })
    setMetaTag('meta[property="og:site_name"]', 'content', 'QUBNEXA', { property: 'og:site_name' })
    if (ogImage) {
      const fullImageUrl = ogImage.startsWith('http') ? ogImage : getFullUrl(ogImage)
      setMetaTag('meta[property="og:image"]', 'content', fullImageUrl, { property: 'og:image' })
    }

    // 7. Twitter Card
    setMetaTag('meta[name="twitter:card"]', 'content', 'summary_large_image', { name: 'twitter:card' })
    setMetaTag('meta[name="twitter:title"]', 'content', title, { name: 'twitter:title' })
    setMetaTag('meta[name="twitter:description"]', 'content', description, { name: 'twitter:description' })
    if (ogImage) {
      const fullImageUrl = ogImage.startsWith('http') ? ogImage : getFullUrl(ogImage)
      setMetaTag('meta[name="twitter:image"]', 'content', fullImageUrl, { name: 'twitter:image' })
    }

    // 8. Inject JSON-LD Structured Data
    injectStructuredData(schema)

    // Scroll to top on navigation
    window.scrollTo({ top: 0, behavior: 'instant' })

    return () => {
      // Clean up script on unmount
      const script = document.getElementById('structured-data')
      if (script) script.remove()
    }
  }, [title, description, effectiveCanonicalPath, noindex, nofollow, ogType, schema, keywords, ogImage])
}

/**
 * Generate WebSite JSON-LD Schema for Homepage
 */
export function createWebSiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'QUBNEXA',
    url: getFullUrl('/'),
    description: 'Your All-in-One Online Tools Platform. Explore free AI tools, calculators, PDF utilities, image and video tools, audio studio, converters, and browser games on QUBNEXA.',
    inLanguage: 'en',
    publisher: {
      '@type': 'Organization',
      name: 'QUBNEXA',
      url: getFullUrl('/'),
      logo: {
        '@type': 'ImageObject',
        url: getFullUrl('/branding/qubnexa-logo.png'),
      },
    },
  }
}

/**
 * Generate WebApplication JSON-LD Schema for Tool Pages
 */
export function createWebApplicationSchema(toolName: string, description: string, path: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: `${toolName} — QUBNEXA`,
    url: getFullUrl(path),
    applicationCategory: 'UtilityApplication',
    operatingSystem: 'All',
    browserRequirements: 'Requires JavaScript. Requires HTML5.',
    description: description,
    inLanguage: 'en',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  }
}

/**
 * Generate BreadcrumbList JSON-LD Schema
 */
export function createBreadcrumbSchema(items: BreadcrumbItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: getFullUrl(item.path),
    })),
  }
}

/**
 * Generate FAQPage JSON-LD Schema strictly from visible FAQs
 */
export function createFAQSchema(faqs: FAQItemSEO[]) {
  if (!faqs || faqs.length === 0) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  }
}
