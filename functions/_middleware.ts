/**
 * Cloudflare Pages Middleware for QUBNEXA
 * Enforces non-trailing-slash canonical URLs, clean 301 redirects for legacy/slash aliases,
 * and genuine HTTP 404 responses via /404.html (preventing Soft-404 HTTP 200 responses).
 */

interface AssetsBinding {
  fetch(input: Request | string | URL, init?: RequestInit): Promise<Response>;
}

export interface PagesEnv {
  ASSETS: AssetsBinding;
}

const REPORT_ONLY_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob: https://pagead2.googlesyndication.com https://*.googlesyndication.com https://www.googletagmanager.com https://cdn.jsdelivr.net https://challenges.cloudflare.com https://*.doubleclick.net https://www.google.com https://*.adtrafficquality.google",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' blob: data: https://i.ytimg.com https://*.googlesyndication.com https://*.doubleclick.net https://www.google.com https://www.googletagmanager.com https://*.google-analytics.com https://*.adtrafficquality.google",
  "media-src 'self' blob: data: https: http:",
  "connect-src 'self' blob: data: https: http://127.0.0.1:8000",
  "worker-src 'self' blob:",
  "frame-src 'self' https://*.googlesyndication.com https://*.doubleclick.net https://www.google.com https://challenges.cloudflare.com https://*.adtrafficquality.google",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const SHARED_SECURITY_HEADERS: ReadonlyArray<[string, string]> = [
  ['X-Frame-Options', 'SAMEORIGIN'],
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Permissions-Policy', 'camera=(), microphone=(self), geolocation=()'],
  ['Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload'],
  ['Content-Security-Policy-Report-Only', REPORT_ONLY_CSP],
];

const CANONICAL_ORIGIN = 'https://qubnexa.online';
const CANONICAL_PAGES_DEV_HOST = 'qubnexa-online.pages.dev';
const PREVIEW_PAGES_DEV_HOST_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.qubnexa-online\.pages\.dev$/;
const PRODUCTION_HOSTS = new Set(['qubnexa.online', 'www.qubnexa.online']);
const LOCAL_DEV_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Returns true strictly for single-label preview subdomains under qubnexa-online.pages.dev. */
export function isPreviewPagesDevHost(hostname: string): boolean {
  return PREVIEW_PAGES_DEV_HOST_RE.test(hostname.toLowerCase());
}

function isAllowedRequestHost(hostname: string): boolean {
  return (
    PRODUCTION_HOSTS.has(hostname) ||
    hostname === CANONICAL_PAGES_DEV_HOST ||
    isPreviewPagesDevHost(hostname) ||
    LOCAL_DEV_HOSTS.has(hostname)
  );
}

function isMatchingHostHeader(hostHeader: string, url: URL): boolean {
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed || trimmed.includes('/') || trimmed.includes('@') || /\s/.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(`${url.protocol}//${trimmed}`);
    return (
      parsed.username === '' &&
      parsed.password === '' &&
      parsed.pathname === '/' &&
      parsed.host.toLowerCase() === url.host.toLowerCase()
    );
  } catch {
    return false;
  }
}

function applySecurityHeaders(response: Response, forceNoindex = false): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of SHARED_SECURITY_HEADERS) {
    headers.set(name, value);
  }
  if (forceNoindex) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function createRedirect(location: string, forceNoindex = false): Response {
  return applySecurityHeaders(Response.redirect(location, 301), forceNoindex);
}

const LEGACY_REDIRECTS: Record<string, string> = {
  '/tools/date-calculator': '/tools/date-time-calculator',
  '/tools/profit-and-loss-calculator': '/tools/profit-loss-calculator',
};

const ASSET_EXTENSION_RE = /\.[a-z0-9]{1,8}$/i;

function isStaticAssetPath(pathname: string): boolean {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/branding/') ||
    pathname.startsWith('/pdfjs/') ||
    ASSET_EXTENSION_RE.test(pathname)
  );
}

async function serve404(
  request: Request,
  origin: string,
  fetchAsset: AssetsBinding['fetch']
): Promise<Response> {
  const notFoundRes = await fetchAsset(
    new Request(`${origin}/404`, {
      method: request.method,
    })
  );
  const headers = new Headers(notFoundRes.headers);
  headers.delete('location');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Cache-Control', 'no-store');
  return applySecurityHeaders(
    new Response(request.method === 'HEAD' ? null : notFoundRes.body, {
      status: 404,
      statusText: 'Not Found',
      headers,
    })
  );
}

/** Resolves Pages requests with consistent canonical non-trailing-slash routing and true 404s. */
export async function resolvePagesRequest(
  request: Request,
  fetchAsset: AssetsBinding['fetch'],
  next: () => Promise<Response>
): Promise<Response> {
  const url = new URL(request.url);
  const { search, origin } = url;
  const hostname = url.hostname.toLowerCase();

  // Reject unconfigured hostnames and spoofed Host headers; never consult X-Forwarded-Host or Forwarded.
  const hostHeader = request.headers.get('host');
  if (
    !isAllowedRequestHost(hostname) ||
    (hostHeader !== null && !isMatchingHostHeader(hostHeader, url))
  ) {
    return applySecurityHeaders(
      new Response('Forbidden', {
        status: 403,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      }),
      true
    );
  }

  const isPreviewHost = isPreviewPagesDevHost(hostname);
  // Collapse consecutive slashes to prevent protocol-relative redirect tricks like //evil.com
  const pathname = url.pathname.replace(/\/+/g, '/');

  // Redirect only the exact production Pages hostname to the canonical custom domain, preserving path + query.
  if (
    hostname === CANONICAL_PAGES_DEV_HOST &&
    !pathname.startsWith('/api/') &&
    (request.method === 'GET' || request.method === 'HEAD')
  ) {
    return createRedirect(`${CANONICAL_ORIGIN}${pathname}${search}`);
  }

  if (pathname.startsWith('/api/')) {
    const apiRes = await next();
    if (apiRes.status === 404) {
      return serve404(request, origin, fetchAsset);
    }
    return applySecurityHeaders(apiRes, isPreviewHost);
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return next();
  }

  const normalizedWithoutSlash =
    pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : pathname;

  const legacyTarget = LEGACY_REDIRECTS[normalizedWithoutSlash];
  if (legacyTarget) {
    return createRedirect(`${origin}${legacyTarget}${search}`, isPreviewHost);
  }

  if (normalizedWithoutSlash === '/404' || pathname === '/404.html') {
    return serve404(request, origin, fetchAsset);
  }

  if (isStaticAssetPath(pathname)) {
    const staticRes = await fetchAsset(new Request(request, { redirect: 'manual' }));
    if (staticRes.status === 404) {
      return pathname.endsWith('.html')
        ? serve404(request, origin, fetchAsset)
        : applySecurityHeaders(
            new Response('Not Found', {
              status: 404,
              headers: {
                'X-Robots-Tag': 'noindex, nofollow',
                'Cache-Control': 'no-store',
              },
            }),
            true
          );
    }
    return applySecurityHeaders(staticRes, isPreviewHost);
  }

  // Non-root trailing-slash requests (e.g. /tools/ or /tools/fancy-font-generator/)
  if (pathname.length > 1 && pathname.endsWith('/')) {
    if (normalizedWithoutSlash === '/') {
      return createRedirect(`${origin}/${search}`, isPreviewHost);
    }

    // Verify destination actually exists without client conditional headers (If-None-Match/If-Modified-Since)
    // so cached pages never get a 304 misclassified as missing/404.
    const cleanTargetUrl = new URL(`${normalizedWithoutSlash}${search}`, origin);
    const probeUrls = [`${origin}${normalizedWithoutSlash}/`, `${origin}${normalizedWithoutSlash}`];
    for (const probeUrl of probeUrls) {
      const probeRes = await fetchAsset(
        new Request(probeUrl, { method: 'HEAD', redirect: 'manual' })
      );
      if (probeRes.status === 200 || probeRes.status === 304) {
        return createRedirect(cleanTargetUrl.toString(), isPreviewHost);
      }
    }

    return serve404(request, origin, fetchAsset);
  }

  const assetRes = await fetchAsset(new Request(request, { redirect: 'manual' }));

  // Intercept Cloudflare Pages' directory 308 (<route> -> <route>/) and serve directly
  if (assetRes.status >= 300 && assetRes.status < 400) {
    const location = assetRes.headers.get('location');
    if (location) {
      const resolved = new URL(location, `${origin}${pathname}${search}`);
      if (resolved.origin === origin && resolved.pathname === `${pathname}/`) {
        const indexRes = await fetchAsset(
          new Request(`${resolved.origin}${resolved.pathname}${search}`, {
            method: request.method,
            headers: request.headers,
            redirect: 'manual',
          })
        );
        if (indexRes.status === 200 || indexRes.status === 304) {
          return applySecurityHeaders(indexRes, isPreviewHost);
        }
        if (indexRes.status === 404) {
          return serve404(request, origin, fetchAsset);
        }
        return applySecurityHeaders(indexRes, isPreviewHost);
      }
    }
  }

  if (assetRes.status === 404) {
    return serve404(request, origin, fetchAsset);
  }

  return applySecurityHeaders(assetRes, isPreviewHost);
}

export async function onRequest(context: {
  request: Request;
  env: PagesEnv;
  next: () => Promise<Response>;
}): Promise<Response> {
  return resolvePagesRequest(
    context.request,
    (input, init) => context.env.ASSETS.fetch(input, init),
    context.next
  );
}
