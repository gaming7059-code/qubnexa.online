/**
 * Cloudflare Pages Function: /api/contact
 * Hardened server-side email delivery + Turnstile bot verification handler for QUBNEXA.
 * Official Destination: qubnexa.official@gmail.com
 */

import { isPreviewPagesDevHost } from '../_middleware.ts';

export interface ContactEnv {
  RESEND_API_KEY?: string;
  CONTACT_EMAIL_TO?: string;
  CONTACT_EMAIL_FROM?: string;
  TURNSTILE_SECRET_KEY?: string;
  TURNSTILE_HOSTNAMES?: string;
}

interface ContactPayload {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
  website?: string; // honeypot
  timestamp?: number;
  turnstileToken?: string;
  'cf-turnstile-response'?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OFFICIAL_RECIPIENT = 'qubnexa.official@gmail.com';
const PRODUCTION_ORIGINS = new Set(['https://qubnexa.online', 'https://www.qubnexa.online']);
const PRODUCTION_HOSTNAMES = new Set(['qubnexa.online', 'www.qubnexa.online']);
const MAX_PAYLOAD_CHARS = 50_000;
const MIN_ELAPSED_MS = 1_500;
const MAX_CLOCK_FUTURE_SKEW_MS = 60_000;
const MAX_FORM_AGE_MS = 86_400_000;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function isLocalhostHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

function isPreviewPagesOrigin(origin: string, requestUrl: URL): boolean {
  try {
    const parsed = new URL(origin);
    return (
      parsed.protocol === 'https:' &&
      isPreviewPagesDevHost(parsed.hostname) &&
      parsed.origin === requestUrl.origin
    );
  } catch {
    return false;
  }
}

export function isAllowedContactOrigin(origin: string, requestUrl: URL): boolean {
  if (!origin) return false;
  if (PRODUCTION_ORIGINS.has(origin) || isPreviewPagesOrigin(origin, requestUrl)) {
    return true;
  }
  if (isLocalhostHost(requestUrl.hostname)) {
    return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  }
  return false;
}

function getCorsAllowOrigin(request: Request): string {
  const requestUrl = new URL(request.url);
  const origin = request.headers.get('origin') || '';
  return isAllowedContactOrigin(origin, requestUrl) ? origin : 'https://qubnexa.online';
}

function createJsonResponse(data: Record<string, unknown>, status: number, request: Request): Response {
  const allowOrigin = getCorsAllowOrigin(request);
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': allowOrigin,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    },
  });
}

function parseExpectedHostnames(env: ContactEnv, requestUrl: URL): Set<string> {
  if (env.TURNSTILE_HOSTNAMES && env.TURNSTILE_HOSTNAMES.trim()) {
    return new Set(
      env.TURNSTILE_HOSTNAMES.split(',')
        .map((h) => h.trim().toLowerCase())
        .filter((h) => Boolean(h) && (isLocalhostHost(requestUrl.hostname) || !isLocalhostHost(h)))
    );
  }
  if (isLocalhostHost(requestUrl.hostname)) {
    return new Set(['localhost', '127.0.0.1']);
  }
  if (isPreviewPagesDevHost(requestUrl.hostname)) {
    return new Set([...PRODUCTION_HOSTNAMES, requestUrl.hostname.toLowerCase()]);
  }
  return PRODUCTION_HOSTNAMES;
}

export async function handleContactPost(
  request: Request,
  env: ContactEnv,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  const requestUrl = new URL(request.url);
  const originHeader = request.headers.get('origin') || '';
  const secFetchSite = request.headers.get('sec-fetch-site') || '';

  // 1. Strict same-origin / Sec-Fetch-Site validation
  if (originHeader && !isAllowedContactOrigin(originHeader, requestUrl)) {
    return createJsonResponse(
      {
        success: false,
        code: 'ORIGIN_FORBIDDEN',
        message: 'Cross-origin submissions are not permitted.',
      },
      403,
      request
    );
  }
  if (secFetchSite && secFetchSite !== 'same-origin') {
    return createJsonResponse(
      {
        success: false,
        code: 'ORIGIN_FORBIDDEN',
        message: 'Cross-site requests are not permitted.',
      },
      403,
      request
    );
  }
  if (!originHeader && secFetchSite !== 'same-origin') {
    return createJsonResponse(
      {
        success: false,
        code: 'ORIGIN_REQUIRED',
        message: 'Same-origin request metadata is required.',
      },
      403,
      request
    );
  }

  // 2. Content-Type check
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return createJsonResponse(
      {
        success: false,
        code: 'INVALID_CONTENT_TYPE',
        message: 'Content-Type must be application/json.',
      },
      415,
      request
    );
  }

  // 3. Parse body safely with early Content-Length + size limit
  const contentLength = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_PAYLOAD_CHARS) {
    return createJsonResponse(
      {
        success: false,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Payload size exceeds 50 KB limit.',
      },
      413,
      request
    );
  }

  let body: ContactPayload;
  try {
    const rawText = await request.text();
    if (rawText.length > MAX_PAYLOAD_CHARS) {
      return createJsonResponse(
        {
          success: false,
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Payload size exceeds 50 KB limit.',
        },
        413,
        request
      );
    }
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Expected JSON object');
    }
    body = parsed as ContactPayload;
  } catch {
    return createJsonResponse(
      {
        success: false,
        code: 'INVALID_JSON',
        message: 'Malformed JSON payload.',
      },
      400,
      request
    );
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const honeypot = typeof body.website === 'string' ? body.website.trim() : '';
  const turnstileToken =
    typeof body.turnstileToken === 'string'
      ? body.turnstileToken.trim()
      : typeof body['cf-turnstile-response'] === 'string'
        ? body['cf-turnstile-response'].trim()
        : '';

  // 4. Spam Protection: Honeypot trap
  if (honeypot) {
    return createJsonResponse(
      {
        success: true,
        message: 'Inquiry received successfully.',
      },
      200,
      request
    );
  }

  // 5. Spam Protection: Mandatory valid submission timestamp (cannot be omitted or zero)
  const timestamp = body.timestamp;
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp <= 0) {
    return createJsonResponse(
      {
        success: false,
        code: 'INVALID_TIMESTAMP',
        message: 'Valid form load timestamp is required.',
      },
      400,
      request
    );
  }

  const elapsed = Date.now() - timestamp;
  if (elapsed < -MAX_CLOCK_FUTURE_SKEW_MS || elapsed > MAX_FORM_AGE_MS) {
    return createJsonResponse(
      {
        success: false,
        code: 'INVALID_TIMESTAMP',
        message: 'Form session expired or timestamp out of range. Please reload and try again.',
      },
      400,
      request
    );
  }
  if (elapsed >= -MAX_CLOCK_FUTURE_SKEW_MS && elapsed < MIN_ELAPSED_MS) {
    return createJsonResponse(
      {
        success: false,
        code: 'SUBMISSION_TOO_FAST',
        message: 'Form submitted too quickly. Please take your time.',
      },
      400,
      request
    );
  }

  // 6. Input Validation & Email Header Injection Protection
  if (!name || name.length < 2 || name.length > 100) {
    return createJsonResponse(
      {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Name must be between 2 and 100 characters.',
      },
      400,
      request
    );
  }

  if (!email || !EMAIL_REGEX.test(email) || email.length > 254) {
    return createJsonResponse(
      {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Please provide a valid email address.',
      },
      400,
      request
    );
  }

  if (!subject || subject.length < 3 || subject.length > 150) {
    return createJsonResponse(
      {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Subject must be between 3 and 150 characters.',
      },
      400,
      request
    );
  }

  if (!message || message.length < 10 || message.length > 5000) {
    return createJsonResponse(
      {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Message must be between 10 and 5,000 characters.',
      },
      400,
      request
    );
  }

  if (/[\r\n]/.test(name) || /[\r\n]/.test(email) || /[\r\n]/.test(subject)) {
    return createJsonResponse(
      {
        success: false,
        code: 'MALICIOUS_INPUT',
        message: 'Carriage return or newline characters are not permitted in header fields.',
      },
      400,
      request
    );
  }

  // 7. Required Server Secrets Check (fail closed if email or Turnstile secret is not configured)
  const targetRecipient = env.CONTACT_EMAIL_TO || OFFICIAL_RECIPIENT;
  const apiKey = env.RESEND_API_KEY?.trim();
  const turnstileSecret = env.TURNSTILE_SECRET_KEY?.trim();

  if (!apiKey || !turnstileSecret) {
    return createJsonResponse(
      {
        success: false,
        code: 'BACKEND_NOT_CONFIGURED',
        message: `Direct server-side email delivery is pending API key or Turnstile configuration in Cloudflare Pages. Please email us directly at ${OFFICIAL_RECIPIENT}.`,
        recipient: OFFICIAL_RECIPIENT,
      },
      503,
      request
    );
  }

  // 8. Cloudflare Turnstile Server-Side Verification (fail closed)
  const expectedHostnames = parseExpectedHostnames(env, requestUrl);
  if (!turnstileToken || turnstileToken.length > 2048 || expectedHostnames.size === 0) {
    return createJsonResponse(
      {
        success: false,
        code: 'TURNSTILE_REQUIRED',
        message: 'Please complete the human verification challenge before submitting.',
      },
      403,
      request
    );
  }

  try {
    const verifyParams = new URLSearchParams({
      secret: turnstileSecret,
      response: turnstileToken,
    });
    const clientIp = request.headers.get('CF-Connecting-IP');
    if (clientIp) {
      verifyParams.set('remoteip', clientIp);
    }

    const verifyRes = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: verifyParams,
    });

    if (!verifyRes.ok) {
      throw new Error(`siteverify HTTP ${verifyRes.status}`);
    }

    const verifyData = (await verifyRes.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
    };

    const verifiedHostname = (verifyData.hostname || '').toLowerCase();
    if (
      !verifyData.success ||
      verifyData.action !== 'contact' ||
      !expectedHostnames.has(verifiedHostname)
    ) {
      return createJsonResponse(
        {
          success: false,
          code: 'TURNSTILE_FAILED',
          message: 'Bot verification failed or expired. Please complete the challenge again.',
        },
        403,
        request
      );
    }
  } catch {
    return createJsonResponse(
      {
        success: false,
        code: 'TURNSTILE_UNAVAILABLE',
        message: 'Unable to verify human challenge right now. Please try again or email us directly.',
      },
      403,
      request
    );
  }

  // 9. Resend API Delivery
  try {
    const fromSender = env.CONTACT_EMAIL_FROM || 'QUBNEXA Contact Form <onboarding@resend.dev>';
    const resendResponse = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        from: fromSender,
        to: [targetRecipient],
        reply_to: email,
        subject: `[QUBNEXA Contact] ${subject}`,
        text: `New message from QUBNEXA Contact Form:\n\nName: ${name}\nEmail: ${email}\nSubject: ${subject}\n\nMessage:\n${message}\n\nSubmitted at: ${new Date().toISOString()}`,
        html: `<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #0891b2; margin-top: 0;">New Contact Form Submission — QUBNEXA</h2>
          <p><strong>From:</strong> ${escapeHtml(name)} (&lt;<a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>&gt;)</p>
          <p><strong>Subject:</strong> ${escapeHtml(subject)}</p>
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
          <h3 style="color: #334155; margin-bottom: 8px;">Message Content:</h3>
          <div style="background-color: #f8fafc; padding: 14px; border-radius: 6px; white-space: pre-wrap; font-size: 14px; color: #1e293b; line-height: 1.6;">${escapeHtml(message)}</div>
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
          <p style="font-size: 12px; color: #64748b;">Delivered securely to ${escapeHtml(targetRecipient)} via Cloudflare Pages Function on ${new Date().toUTCString()}.</p>
        </div>`,
      }),
    });

    if (!resendResponse.ok) {
      const errorData = await resendResponse.text();
      console.error('Resend API delivery error:', resendResponse.status, errorData);
      return createJsonResponse(
        {
          success: false,
          code: 'DELIVERY_PROVIDER_ERROR',
          message: `Email provider encountered an error. Please contact us directly at ${OFFICIAL_RECIPIENT}.`,
        },
        502,
        request
      );
    }

    return createJsonResponse(
      {
        success: true,
        message: `Thank you! Your message has been sent successfully to ${targetRecipient}.`,
      },
      200,
      request
    );
  } catch (err) {
    console.error('Contact handler internal error:', err);
    return createJsonResponse(
      {
        success: false,
        code: 'INTERNAL_ERROR',
        message: `An unexpected transmission error occurred. Please contact us directly at ${OFFICIAL_RECIPIENT}.`,
      },
      500,
      request
    );
  }
}

export async function onRequestPost(context: { request: Request; env: ContactEnv }): Promise<Response> {
  return handleContactPost(context.request, context.env);
}

export async function onRequestOptions(context: { request: Request }): Promise<Response> {
  const allowOrigin = getCorsAllowOrigin(context.request);
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': allowOrigin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    },
  });
}
