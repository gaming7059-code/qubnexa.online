import test from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isPreviewPagesDevHost, resolvePagesRequest } from '../../functions/_middleware.ts'
import { handleContactPost, isAllowedContactOrigin } from '../../functions/api/contact.ts'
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

test('Cloudflare middleware injects consistent security headers & Report-Only CSP and externalizes theme bootstrap', async () => {
  const validNonRoot = new Set(['/tools'])
  const fetchAsset = createMockAssetsFetch(validNonRoot)
  const next = async () => new Response('from-next', { status: 200 })

  for (const reqUrl of [
    'https://qubnexa.online/',
    'https://qubnexa.online/tools/',
    'https://qubnexa.online/missing-route',
    'https://qubnexa.online/api/contact',
  ]) {
    const res = await resolvePagesRequest(new Request(reqUrl), fetchAsset, next)
    assert.strictEqual(res.headers.get('x-frame-options'), 'SAMEORIGIN')
    assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff')
    assert.strictEqual(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin')
    assert.strictEqual(res.headers.get('permissions-policy'), 'camera=(), microphone=(self), geolocation=()')
    assert.ok(res.headers.get('strict-transport-security')?.includes('max-age=31536000'))
    const csp = res.headers.get('content-security-policy-report-only') || ''
    assert.ok(csp.includes("object-src 'none'"), `Expected object-src none in CSP on ${reqUrl}`)
    assert.ok(csp.includes("frame-ancestors 'self'"), `Expected frame-ancestors self in CSP on ${reqUrl}`)
    assert.ok(csp.includes("base-uri 'self'"))
  }

  const indexHtml = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8')
  assert.ok(indexHtml.includes('theme-init.js'))
  assert.ok(!indexHtml.includes('var saved = localStorage.getItem'))
})

test('/api/contact enforces same-origin POST, mandatory timestamp, honeypot, Turnstile, and clean Resend delivery', async () => {
  const baseBody = {
    name: 'Ananya Sen',
    email: 'ananya@example.com',
    subject: 'Bug report test',
    message: 'Testing secure contact endpoint validation flow cleanly.',
    timestamp: Date.now() - 5000,
    turnstileToken: 'valid-turnstile-token',
  }
  const fullEnv = {
    RESEND_API_KEY: 're_test_123',
    TURNSTILE_SECRET_KEY: 'ts_secret_123',
  }

  // 1. Reject cross-origin and localhost-origin requests against production URL
  const crossOriginRes = await handleContactPost(
    new Request('https://qubnexa.online/api/contact', {
      method: 'POST',
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: JSON.stringify(baseBody),
    }),
    fullEnv
  )
  assert.strictEqual(crossOriginRes.status, 403)

  const localOriginProdRes = await handleContactPost(
    new Request('https://qubnexa.online/api/contact', {
      method: 'POST',
      headers: { Origin: 'http://localhost:5173', 'Content-Type': 'application/json' },
      body: JSON.stringify(baseBody),
    }),
    fullEnv
  )
  assert.strictEqual(localOriginProdRes.status, 403)

  // 2. Reject omitted or zero timestamp bypass
  const zeroTsRes = await handleContactPost(
    new Request('https://qubnexa.online/api/contact', {
      method: 'POST',
      headers: { Origin: 'https://qubnexa.online', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...baseBody, timestamp: 0 }),
    }),
    fullEnv
  )
  assert.strictEqual(zeroTsRes.status, 400)

  // 3. Reject fast submit
  const fastTsRes = await handleContactPost(
    new Request('https://qubnexa.online/api/contact', {
      method: 'POST',
      headers: { Origin: 'https://qubnexa.online', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...baseBody, timestamp: Date.now() - 200 }),
    }),
    fullEnv
  )
  assert.strictEqual(fastTsRes.status, 400)

  // 4. Honeypot returns silent 200 without external fetches
  let externalCalls = 0
  const honeypotRes = await handleContactPost(
    new Request('https://qubnexa.online/api/contact', {
      method: 'POST',
      headers: { Origin: 'https://qubnexa.online', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...baseBody, website: 'https://spam.example' }),
    }),
    fullEnv,
    async () => {
      externalCalls++
      return new Response('{}', { status: 200 })
    }
  )
  assert.strictEqual(honeypotRes.status, 200)
  assert.strictEqual(externalCalls, 0)

  // 5. Missing Turnstile token or mismatched hostname/action fails closed (403)
  const missingTokenRes = await handleContactPost(
    new Request('https://qubnexa.online/api/contact', {
      method: 'POST',
      headers: { Origin: 'https://qubnexa.online', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...baseBody, turnstileToken: '' }),
    }),
    fullEnv
  )
  assert.strictEqual(missingTokenRes.status, 403)

  const wrongHostRes = await handleContactPost(
    new Request('https://qubnexa.online/api/contact', {
      method: 'POST',
      headers: { Origin: 'https://qubnexa.online', 'Content-Type': 'application/json' },
      body: JSON.stringify(baseBody),
    }),
    fullEnv,
    async () =>
      new Response(JSON.stringify({ success: true, action: 'contact', hostname: 'attacker.example' }), {
        status: 200,
      })
  )
  assert.strictEqual(wrongHostRes.status, 403)

  // 6. Valid same-origin + verified Turnstile delivers cleanly via Resend
  const okRes = await handleContactPost(
    new Request('https://qubnexa.online/api/contact', {
      method: 'POST',
      headers: { Origin: 'https://qubnexa.online', 'Content-Type': 'application/json' },
      body: JSON.stringify(baseBody),
    }),
    fullEnv,
    async (input) => {
      const target = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (target.includes('challenges.cloudflare.com')) {
        return new Response(JSON.stringify({ success: true, action: 'contact', hostname: 'qubnexa.online' }), {
          status: 200,
        })
      }
      return new Response(JSON.stringify({ id: 'email_123' }), { status: 200 })
    }
  )
  assert.strictEqual(okRes.status, 200)
})

test('Cloudflare middleware enforces canonical qubnexa.online over qubnexa-online.pages.dev, tags previews noindex, and blocks host spoofing', async () => {
  const validNonRoot = new Set(['/tools', '/tools/json-formatter'])
  const fetchAsset = createMockAssetsFetch(validNonRoot)
  const next = async () => new Response('{"ok":true}', { status: 200 })

  // 1. Exact production Pages hostname 301-redirects to https://qubnexa.online, preserving path & query
  for (const [reqUrl, expectedLocation] of [
    ['https://qubnexa-online.pages.dev/', 'https://qubnexa.online/'],
    ['https://qubnexa-online.pages.dev/tools/json-formatter?sample=1&tab=tree', 'https://qubnexa.online/tools/json-formatter?sample=1&tab=tree'],
    ['https://qubnexa-online.pages.dev/tools/?ref=nav', 'https://qubnexa.online/tools/?ref=nav'],
    ['https://qubnexa-online.pages.dev//evil.com?x=1', 'https://qubnexa.online/evil.com?x=1'],
  ]) {
    const res = await resolvePagesRequest(new Request(reqUrl, { method: 'GET' }), fetchAsset, next)
    assert.strictEqual(res.status, 301, `Expected 301 for ${reqUrl}, got ${res.status}`)
    assert.strictEqual(res.headers.get('location'), expectedLocation)
    assert.strictEqual(res.headers.get('x-robots-tag'), null)
  }

  // HEAD on qubnexa-online.pages.dev redirects identically, and following Location reaches 200 with zero loops
  const headPagesRes = await resolvePagesRequest(
    new Request('https://qubnexa-online.pages.dev/tools/json-formatter?a=1', { method: 'HEAD' }),
    fetchAsset,
    next
  )
  assert.strictEqual(headPagesRes.status, 301)
  assert.strictEqual(headPagesRes.headers.get('location'), 'https://qubnexa.online/tools/json-formatter?a=1')

  const followedRes = await resolvePagesRequest(new Request(headPagesRes.headers.get('location')!), fetchAsset, next)
  assert.strictEqual(followedRes.status, 200)
  assert.strictEqual(followedRes.headers.get('location'), null)
  assert.strictEqual(followedRes.headers.get('x-robots-tag'), null)

  // 2. Custom domains (apex + www) remain 200 in middleware with no noindex on valid pages
  for (const prodUrl of ['https://qubnexa.online/', 'https://qubnexa.online/tools', 'https://www.qubnexa.online/', 'https://www.qubnexa.online/tools']) {
    const prodRes = await resolvePagesRequest(new Request(prodUrl), fetchAsset, next)
    assert.strictEqual(prodRes.status, 200, `Expected 200 for ${prodUrl}`)
    assert.strictEqual(prodRes.headers.get('location'), null)
    assert.strictEqual(prodRes.headers.get('x-robots-tag'), null)
  }

  // 3. Preview hostnames under qubnexa-online.pages.dev stay on preview host and always receive X-Robots-Tag: noindex, nofollow
  for (const previewHost of ['preview-abc123.qubnexa-online.pages.dev', 'feature-seo.qubnexa-online.pages.dev']) {
    assert.strictEqual(isPreviewPagesDevHost(previewHost), true)

    const previewHome = await resolvePagesRequest(new Request(`https://${previewHost}/`), fetchAsset, next)
    assert.strictEqual(previewHome.status, 200)
    assert.strictEqual(previewHome.headers.get('location'), null)
    assert.strictEqual(previewHome.headers.get('x-robots-tag'), 'noindex, nofollow')

    const previewSlash = await resolvePagesRequest(new Request(`https://${previewHost}/tools/?q=1`), fetchAsset, next)
    assert.strictEqual(previewSlash.status, 301)
    assert.strictEqual(previewSlash.headers.get('location'), `https://${previewHost}/tools?q=1`)
    assert.strictEqual(previewSlash.headers.get('x-robots-tag'), 'noindex, nofollow')

    const previewMissing = await resolvePagesRequest(new Request(`https://${previewHost}/missing`), fetchAsset, next)
    assert.strictEqual(previewMissing.status, 404)
    assert.strictEqual(previewMissing.headers.get('x-robots-tag'), 'noindex, nofollow')

    const previewApi = await resolvePagesRequest(
      new Request(`https://${previewHost}/api/contact`, { method: 'POST' }),
      fetchAsset,
      next
    )
    assert.strictEqual(previewApi.status, 200)
    assert.strictEqual(previewApi.headers.get('x-robots-tag'), 'noindex, nofollow')
  }

  // 4. Host-header spoofing and X-Forwarded-Host injection must never poison redirects or bypass host checks
  const forwardedSpoofRes = await resolvePagesRequest(
    new Request('https://qubnexa.online/tools/?q=safe', {
      headers: {
        'X-Forwarded-Host': 'evil.example',
        'X-Host': 'qubnexa-online.pages.dev',
        Forwarded: 'host=evil.example;proto=https',
      },
    }),
    fetchAsset,
    next
  )
  assert.strictEqual(forwardedSpoofRes.status, 301)
  assert.strictEqual(forwardedSpoofRes.headers.get('location'), 'https://qubnexa.online/tools?q=safe')

  for (const mismatchedHost of ['evil.example', 'qubnexa-online.pages.dev', 'qubnexa.online@evil.example']) {
    const spoofHostRes = await resolvePagesRequest(
      new Request('https://qubnexa.online/tools', { headers: { Host: mismatchedHost } }),
      fetchAsset,
      next
    )
    assert.strictEqual(spoofHostRes.status, 403)
    assert.strictEqual(spoofHostRes.headers.get('x-robots-tag'), 'noindex, nofollow')
  }

  for (const untrustedUrl of [
    'https://evil.example/tools',
    'https://smarttools-india-clean.pages.dev/',
    'https://qubnexa.pages.dev/',
    'https://qubnexa-online.pages.dev.evil.example/',
    'https://a.b.qubnexa-online.pages.dev/',
    'https://fakequbnexa-online.pages.dev/',
  ]) {
    const blockedRes = await resolvePagesRequest(new Request(untrustedUrl), fetchAsset, next)
    assert.strictEqual(blockedRes.status, 403, `Expected 403 for untrusted host ${untrustedUrl}`)
    assert.strictEqual(blockedRes.headers.get('x-robots-tag'), 'noindex, nofollow')
  }
})

test('Contact API validates qubnexa-online.pages.dev preview origins cleanly and rejects legacy domains', async () => {
  const previewOrigin = 'https://abc123.qubnexa-online.pages.dev'
  assert.strictEqual(isAllowedContactOrigin(previewOrigin, new URL(`${previewOrigin}/api/contact`)), true)
  assert.strictEqual(isAllowedContactOrigin('https://other.qubnexa-online.pages.dev', new URL(`${previewOrigin}/api/contact`)), false)
  assert.strictEqual(isAllowedContactOrigin('http://abc123.qubnexa-online.pages.dev', new URL('http://abc123.qubnexa-online.pages.dev/api/contact')), false)
  assert.strictEqual(isAllowedContactOrigin('https://a.b.qubnexa-online.pages.dev', new URL('https://a.b.qubnexa-online.pages.dev/api/contact')), false)
  assert.strictEqual(isAllowedContactOrigin('https://abc123.qubnexa.pages.dev', new URL('https://abc123.qubnexa.pages.dev/api/contact')), false)
  assert.strictEqual(isAllowedContactOrigin('https://smarttools-india-clean.pages.dev', new URL('https://smarttools-india-clean.pages.dev/api/contact')), false)

  const res = await handleContactPost(
    new Request(`${previewOrigin}/api/contact`, {
      method: 'POST',
      headers: { Origin: previewOrigin, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Preview Tester',
        email: 'tester@example.com',
        subject: 'Preview environment test',
        message: 'Testing preview hostname verification for QUBNEXA contact form.',
        timestamp: Date.now() - 4000,
        turnstileToken: 'preview-token',
      }),
    }),
    { RESEND_API_KEY: 're_test_123', TURNSTILE_SECRET_KEY: 'ts_secret_123' },
    async (input) => {
      const target = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (target.includes('challenges.cloudflare.com')) {
        return new Response(
          JSON.stringify({ success: true, action: 'contact', hostname: 'abc123.qubnexa-online.pages.dev' }),
          { status: 200 }
        )
      }
      return new Response(JSON.stringify({ id: 'email_preview' }), { status: 200 })
    }
  )
  assert.strictEqual(res.status, 200)
})

test('Production sitemap, robots.txt, index.html, and TTS CORS contain zero legacy pages.dev domains', () => {
  const sitemap = fs.readFileSync(path.join(repoRoot, 'public/sitemap.xml'), 'utf8')
  const robots = fs.readFileSync(path.join(repoRoot, 'public/robots.txt'), 'utf8')
  const indexHtml = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8')
  const ttsServer = fs.readFileSync(path.join(repoRoot, 'server/tts_server.py'), 'utf8')

  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  assert.strictEqual(locs.length, 69)
  for (const loc of locs) {
    assert.ok(loc.startsWith('https://qubnexa.online/'), `Unexpected sitemap URL: ${loc}`)
  }
  assert.ok(robots.includes('Sitemap: https://qubnexa.online/sitemap.xml'))

  for (const [name, content] of [
    ['sitemap.xml', sitemap],
    ['robots.txt', robots],
    ['index.html', indexHtml],
    ['server/tts_server.py', ttsServer],
  ]) {
    assert.strictEqual(content.includes('smarttools-india-clean.pages.dev'), false, `Legacy domain found in ${name}`)
    assert.strictEqual(content.includes('qubnexa.pages.dev'), false, `Legacy domain found in ${name}`)
  }
})
