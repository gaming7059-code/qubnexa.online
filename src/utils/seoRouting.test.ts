import test from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolvePagesRequest } from '../../functions/_middleware.ts'
import { getFullUrl, normalizeCanonicalPath } from './seo.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const repoRoot = path.resolve(__dirname, '../..')

function getSitemapPaths(): string[] {
  const sitemap = fs.readFileSync(path.join(repoRoot, 'public/sitemap.xml'), 'utf8')
  return [...sitemap.matchAll(/<loc>https:\/\/qubnexa\.online([^<]*)<\/loc>/g)].map((m) => m[1] || '/')
}

/**
 * Simulates Cloudflare Pages static asset serving with `dist/404.html` present:
 * - Directory index routes (`/<route>/index.html`) respond `308 -> /<route>/` when requested without slash, `200` with slash.
 * - Root `/` responds `200`.
 * - Extensionless `.html` assets like `/games/hex-drift/game` respond `200`.
 * - Unknown paths respond `404` with `404.html`.
 */
function createMockAssetsFetch(validRoutes: Set<string>, flatHtmlRoutes: Set<string> = new Set(['/games/hex-drift/game'])) {
  return async (input: Request | string | URL): Promise<Response> => {
    const req = input instanceof Request ? input : new Request(input.toString())
    const url = new URL(req.url)
    const p = url.pathname
    const hasConditional = req.headers.has('if-none-match') || req.headers.has('if-modified-since')

    if (p === '/404.html' || p === '/404') {
      return new Response('<html>404 Page Not Found</html>', { status: 404, headers: { 'content-type': 'text/html' } })
    }
    if (p === '/') {
      return hasConditional
        ? new Response(null, { status: 304 })
        : new Response('<html>Home</html>', { status: 200, headers: { 'content-type': 'text/html' } })
    }
    if (flatHtmlRoutes.has(p)) {
      return hasConditional
        ? new Response(null, { status: 304 })
        : new Response('<html>Flat</html>', { status: 200, headers: { 'content-type': 'text/html' } })
    }
    if (p.endsWith('/') && validRoutes.has(p.slice(0, -1))) {
      return hasConditional
        ? new Response(null, { status: 304 })
        : new Response(`<html>${p}</html>`, { status: 200, headers: { 'content-type': 'text/html' } })
    }
    if (!p.endsWith('/') && validRoutes.has(p)) {
      return new Response(null, { status: 308, headers: { location: `${p}/` } })
    }
    return new Response('<html>Not Found</html>', { status: 404, headers: { 'content-type': 'text/html' } })
  }
}

test('SEO canonical helpers normalize root vs non-root consistently', () => {
  assert.strictEqual(normalizeCanonicalPath('/'), '/')
  assert.strictEqual(normalizeCanonicalPath('/tools/'), '/tools')
  assert.strictEqual(normalizeCanonicalPath('/tools/fancy-font-generator/?q=1#top'), '/tools/fancy-font-generator')
  assert.strictEqual(getFullUrl('/'), 'https://qubnexa.online/')
  assert.strictEqual(getFullUrl('/popular/'), 'https://qubnexa.online/popular')
})

test('Cloudflare Pages middleware serves all 69 sitemap URLs directly at HTTP 200 with 0 redirects', async () => {
  const sitemapPaths = getSitemapPaths()
  assert.strictEqual(sitemapPaths.length, 69)

  const validNonRoot = new Set(sitemapPaths.filter((p) => p !== '/'))
  const fetchAsset = createMockAssetsFetch(validNonRoot)
  const next = async () => new Response('from-next', { status: 200 })

  for (const routePath of sitemapPaths) {
    assert.ok(routePath === '/' || !routePath.endsWith('/'), `Sitemap path should not end with /: ${routePath}`)
    const res = await resolvePagesRequest(new Request(`https://qubnexa.online${routePath}`), fetchAsset, next)
    assert.strictEqual(res.status, 200, `Expected 200 for ${routePath}, got ${res.status}`)
    assert.strictEqual(res.headers.get('location'), null, `Expected no redirect for ${routePath}`)
  }
})

test('Cloudflare Pages middleware resolves trailing-slash URLs with single 301 to canonical & zero loops', async () => {
  const validNonRoot = new Set(['/tools', '/tools/fancy-font-generator', '/categories/calculators'])
  const fetchAsset = createMockAssetsFetch(validNonRoot)
  const next = async () => new Response('from-next', { status: 200 })

  const slashRes = await resolvePagesRequest(
    new Request('https://qubnexa.online/tools/fancy-font-generator/?ref=test'),
    fetchAsset,
    next
  )
  assert.strictEqual(slashRes.status, 301)
  assert.strictEqual(slashRes.headers.get('location'), 'https://qubnexa.online/tools/fancy-font-generator?ref=test')

  // Following the 301 must resolve directly to 200 without bouncing
  const finalRes = await resolvePagesRequest(
    new Request(slashRes.headers.get('location')!),
    fetchAsset,
    next
  )
  assert.strictEqual(finalRes.status, 200)

  // Protocol-relative trick must not open-redirect
  const doubleSlashRes = await resolvePagesRequest(
    new Request('https://qubnexa.online//evil.com/'),
    fetchAsset,
    next
  )
  assert.strictEqual(doubleSlashRes.status, 404)
})

test('Cloudflare Pages middleware redirects legacy routes 301 to canonical destinations', async () => {
  const validNonRoot = new Set(['/tools/date-time-calculator', '/tools/profit-loss-calculator'])
  const fetchAsset = createMockAssetsFetch(validNonRoot)
  const next = async () => new Response('from-next', { status: 200 })

  for (const [legacy, expected] of [
    ['/tools/date-calculator', '/tools/date-time-calculator'],
    ['/tools/date-calculator/', '/tools/date-time-calculator'],
    ['/tools/profit-and-loss-calculator', '/tools/profit-loss-calculator'],
    ['/tools/profit-and-loss-calculator/', '/tools/profit-loss-calculator'],
  ]) {
    const r = await resolvePagesRequest(new Request(`https://qubnexa.online${legacy}`), fetchAsset, next)
    assert.strictEqual(r.status, 301)
    assert.strictEqual(r.headers.get('location'), `https://qubnexa.online${expected}`)
    const finalRes = await resolvePagesRequest(new Request(r.headers.get('location')!), fetchAsset, next)
    assert.strictEqual(finalRes.status, 200)
  }
})

test('Cloudflare Pages middleware returns real HTTP 404 for nonexistent routes & passes /api and game assets', async () => {
  const validNonRoot = new Set(['/tools', '/games/hex-drift'])
  const fetchAsset = createMockAssetsFetch(validNonRoot)
  const next = async () => new Response('{"ok":true}', { status: 200 })

  for (const missing of ['/disclaimer', '/disclaimer/', '/non-existent-route-404', '/404', '/404.html']) {
    const r = await resolvePagesRequest(new Request(`https://qubnexa.online${missing}`), fetchAsset, next)
    assert.strictEqual(r.status, 404, `Expected HTTP 404 for ${missing}, got ${r.status}`)
    assert.strictEqual(r.headers.get('x-robots-tag'), 'noindex, nofollow')
    const body = await r.text()
    assert.ok(body.includes('404 Page Not Found'), `Expected 404 HTML body for ${missing}`)
  }

  // Hex Drift iframe asset passes cleanly
  const gameAsset = await resolvePagesRequest(
    new Request('https://qubnexa.online/games/hex-drift/game'),
    fetchAsset,
    next
  )
  assert.strictEqual(gameAsset.status, 200)

  // API route passes directly to next() handler
  const apiRes = await resolvePagesRequest(
    new Request('https://qubnexa.online/api/contact', { method: 'POST' }),
    fetchAsset,
    next
  )
  assert.strictEqual(apiRes.status, 200)
})

test('Cloudflare Pages middleware handles conditional headers cleanly without false 404s', async () => {
  const validNonRoot = new Set(['/tools', '/tools/fancy-font-generator', '/categories/calculators'])
  let seenProbeWithConditional = false
  const baseFetch = createMockAssetsFetch(validNonRoot)
  const spyingFetch = async (input: Request | string | URL, init?: RequestInit): Promise<Response> => {
    const req = input instanceof Request ? input : new Request(input.toString(), init)
    if (req.method === 'HEAD' && (req.headers.has('if-none-match') || req.headers.has('if-modified-since'))) {
      seenProbeWithConditional = true
    }
    return baseFetch(req)
  }
  const next = async () => new Response('from-next', { status: 200 })

  const inmSlash = await resolvePagesRequest(
    new Request('https://qubnexa.online/tools/fancy-font-generator/', {
      headers: { 'If-None-Match': '"etag-123"' },
    }),
    spyingFetch,
    next
  )
  assert.strictEqual(inmSlash.status, 301)
  assert.strictEqual(inmSlash.headers.get('location'), 'https://qubnexa.online/tools/fancy-font-generator')
  assert.strictEqual(seenProbeWithConditional, false, 'HEAD existence probe must not forward client conditional headers')

  const imsSlash = await resolvePagesRequest(
    new Request('https://qubnexa.online/tools/', {
      headers: { 'If-Modified-Since': 'Thu, 01 Jan 2026 00:00:00 GMT' },
    }),
    spyingFetch,
    next
  )
  assert.strictEqual(imsSlash.status, 301)
  assert.strictEqual(imsSlash.headers.get('location'), 'https://qubnexa.online/tools')

  // Canonical non-trailing-slash GET with conditional headers must return 304/200, never 404
  const inmCanonical = await resolvePagesRequest(
    new Request('https://qubnexa.online/tools/fancy-font-generator', {
      headers: { 'If-None-Match': '"etag-123"' },
    }),
    spyingFetch,
    next
  )
  assert.ok(inmCanonical.status === 200 || inmCanonical.status === 304)
  assert.notStrictEqual(inmCanonical.status, 404)

  const imsCanonical = await resolvePagesRequest(
    new Request('https://qubnexa.online/categories/calculators', {
      headers: { 'If-Modified-Since': 'Thu, 01 Jan 2026 00:00:00 GMT' },
    }),
    spyingFetch,
    next
  )
  assert.ok(imsCanonical.status === 200 || imsCanonical.status === 304)
  assert.notStrictEqual(imsCanonical.status, 404)
})
