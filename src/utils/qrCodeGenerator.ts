import QRCode from 'qrcode'

export const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
export const QR_EMAIL_RE = /^[^\s@?&#/\\]+@[^\s@?&#/\\]+\.[^\s@?&#/\\]{2,}$/
export const MAX_QR_PAYLOAD_CHARS = 2953

export function isValidHexColor(hex: string): boolean {
  return HEX_COLOR_RE.test(hex.trim())
}

export interface QrPayloadValidationResult {
  valid: boolean
  value: string
  error?: string
}

function clearCanvasSafe(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
  }
}

export type QrType = 'url' | 'text' | 'wifi' | 'email' | 'phone' | 'vcard'

export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H'

export interface QrRenderOptions {
  width: number
  margin: number
  color: {
    dark: string
    light: string
  }
  errorCorrectionLevel: QrErrorCorrection
}

export interface WifiConfig {
  ssid: string
  password?: string
  encryption: 'WPA' | 'WEP' | 'nopass'
  hidden?: boolean
}

export interface EmailConfig {
  email: string
  subject?: string
  body?: string
}

export interface VCardConfig {
  firstName: string
  lastName: string
  phone?: string
  email?: string
  company?: string
  jobTitle?: string
  website?: string
  address?: string
}

/**
 * Escapes special characters for Wi-Fi QR strings
 */
function escapeWifiString(str: string): string {
  return str.replace(/([\\;,":])/g, '\\$1')
}

/**
 * Validates and normalizes an http/https QR URL while rejecting dangerous schemes, userinfo phishing, and protocol-relative forms.
 */
export function validateUrlPayload(url: string): QrPayloadValidationResult {
  const trimmed = url.trim()
  if (!trimmed) return { valid: false, value: '' }

  const hasControlChars = Array.from(trimmed).some((ch) => {
    const code = ch.charCodeAt(0)
    return code <= 0x1f || code === 0x7f
  })
  if (hasControlChars) {
    return {
      valid: false,
      value: '',
      error: 'URLs cannot contain control characters or line breaks.',
    }
  }

  if (/^\s*(?:javascript|data|vbscript|file|about|blob):/i.test(trimmed)) {
    return {
      valid: false,
      value: '',
      error: 'Blocked unsafe URL scheme. Only http:// and https:// URLs are allowed.',
    }
  }
  if (trimmed.startsWith('//') || /^https?:\/\/\//i.test(trimmed)) {
    return {
      valid: false,
      value: '',
      error: 'Malformed protocol-relative or extra-slash URL is not allowed.',
    }
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      value: '',
      error: 'URLs cannot contain spaces or line breaks.',
    }
  }

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? ''
    : `https://${trimmed}`

  if (!candidate) {
    return {
      valid: false,
      value: '',
      error: 'Unsupported URL scheme. Only http:// and https:// URLs are allowed.',
    }
  }

  try {
    const parsed = new URL(candidate)
    if (parsed.username || parsed.password) {
      return {
        valid: false,
        value: '',
        error: 'URLs containing embedded @ credentials are blocked.',
      }
    }
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
      return { valid: false, value: '', error: 'Please enter a valid http:// or https:// URL.' }
    }
    return { valid: true, value: candidate }
  } catch {
    return { valid: false, value: '', error: 'Please enter a valid http:// or https:// URL.' }
  }
}

/**
 * Formats a valid URL payload
 */
export function formatUrlPayload(url: string): string {
  const result = validateUrlPayload(url)
  return result.valid ? result.value : ''
}

/**
 * Formats a standard Wi-Fi configuration string
 */
export function formatWifiPayload(config: WifiConfig): string {
  const { ssid, password, encryption, hidden } = config
  if (!ssid.trim()) return ''
  const enc = encryption === 'nopass' ? 'nopass' : encryption
  const pass = password ? escapeWifiString(password) : ''
  const h = hidden ? 'true' : 'false'
  return `WIFI:S:${escapeWifiString(ssid.trim())};T:${enc};P:${pass};H:${h};;`
}

function stripControlChars(input: string): string {
  return Array.from(input)
    .map((ch) => {
      const code = ch.charCodeAt(0)
      return code <= 0x1f || code === 0x7f ? ' ' : ch
    })
    .join('')
}

/**
 * Validates an email address and formats a mailto URI cleanly without header/query injection.
 */
export function validateEmailPayload(config: EmailConfig): QrPayloadValidationResult {
  const cleanEmail = config.email.trim()
  if (!cleanEmail) return { valid: false, value: '' }
  if (!QR_EMAIL_RE.test(cleanEmail)) {
    return {
      valid: false,
      value: '',
      error: 'Please enter a valid email address (for example, contact@example.com).',
    }
  }
  const params: string[] = []
  const safeSubject = config.subject ? stripControlChars(config.subject).trim() : ''
  const safeBody = config.body ? config.body.replace(/\r/g, '').trim() : ''
  if (safeSubject) params.push(`subject=${encodeURIComponent(safeSubject)}`)
  if (safeBody) params.push(`body=${encodeURIComponent(safeBody)}`)
  const query = params.length > 0 ? `?${params.join('&')}` : ''
  return { valid: true, value: `mailto:${cleanEmail}${query}` }
}

/**
 * Formats a mailto URI
 */
export function formatEmailPayload(config: EmailConfig): string {
  const result = validateEmailPayload(config)
  return result.valid ? result.value : ''
}

/**
 * Formats a telephone link
 */
export function formatPhonePayload(phone: string): string {
  const cleaned = phone.replace(/[^\d+*#]/g, '')
  if (!cleaned) return ''
  return `tel:${cleaned}`
}

function sanitizeVCardValue(val: string | undefined): string {
  return stripControlChars(val ?? '').trim()
}

function escapeVCardText(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,')
}

/**
 * Validates vCard contact fields and formats a vCard 3.0 payload with RFC 2426 delimiter escaping.
 */
export function validateVCardPayload(card: VCardConfig): QrPayloadValidationResult {
  const first = sanitizeVCardValue(card.firstName)
  const last = sanitizeVCardValue(card.lastName)
  const fn = `${first} ${last}`.trim()
  if (!fn) return { valid: false, value: '' }

  const email = sanitizeVCardValue(card.email)
  if (email && !QR_EMAIL_RE.test(email)) {
    return {
      valid: false,
      value: '',
      error: 'Contact email must be a valid email address.',
    }
  }

  let safeWebsite = ''
  const rawWebsite = sanitizeVCardValue(card.website)
  if (rawWebsite) {
    const urlCheck = validateUrlPayload(rawWebsite)
    if (!urlCheck.valid) {
      return {
        valid: false,
        value: '',
        error: urlCheck.error || 'Contact website must be a valid http:// or https:// URL.',
      }
    }
    safeWebsite = urlCheck.value
  }

  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${escapeVCardText(last)};${escapeVCardText(first)};;;`,
    `FN:${escapeVCardText(fn)}`,
  ]

  const company = sanitizeVCardValue(card.company)
  const jobTitle = sanitizeVCardValue(card.jobTitle)
  const phone = sanitizeVCardValue(card.phone)
  const address = sanitizeVCardValue(card.address)

  if (company) lines.push(`ORG:${escapeVCardText(company)}`)
  if (jobTitle) lines.push(`TITLE:${escapeVCardText(jobTitle)}`)
  if (phone) lines.push(`TEL;TYPE=CELL:${escapeVCardText(phone)}`)
  if (email) lines.push(`EMAIL;TYPE=INTERNET:${email}`)
  if (safeWebsite) lines.push(`URL:${safeWebsite}`)
  if (address) lines.push(`ADR;TYPE=WORK:;;${escapeVCardText(address)};;;;`)

  lines.push('END:VCARD')
  return { valid: true, value: lines.join('\n') }
}

/**
 * Formats a standard vCard 3.0 contact string
 */
export function formatVCardPayload(card: VCardConfig): string {
  const result = validateVCardPayload(card)
  return result.valid ? result.value : ''
}

/**
 * Renders a QR code onto an HTML canvas element
 */
export async function renderQrToCanvas(
  canvas: HTMLCanvasElement,
  text: string,
  options: QrRenderOptions
): Promise<void> {
  if (!text) {
    clearCanvasSafe(canvas)
    return
  }

  if (!isValidHexColor(options.color.dark) || !isValidHexColor(options.color.light)) {
    clearCanvasSafe(canvas)
    throw new Error('Colors must be valid 3- or 6-digit hex codes (e.g., #000000 and #FFFFFF).')
  }

  try {
    await QRCode.toCanvas(canvas, text, {
      width: options.width,
      margin: options.margin,
      color: {
        dark: options.color.dark.trim(),
        light: options.color.light.trim(),
      },
      errorCorrectionLevel: options.errorCorrectionLevel,
    })
  } catch (err) {
    clearCanvasSafe(canvas)
    throw err instanceof Error ? err : new Error('Failed to generate QR code for this input.')
  }
}

/**
 * Generates an SVG string representation of the QR code
 */
export async function generateQrSvgString(
  text: string,
  options: QrRenderOptions
): Promise<string> {
  if (!isValidHexColor(options.color.dark) || !isValidHexColor(options.color.light)) {
    throw new Error('Colors must be valid 3- or 6-digit hex codes (e.g., #000000 and #FFFFFF).')
  }
  return await QRCode.toString(text, {
    type: 'svg',
    width: options.width,
    margin: options.margin,
    color: {
      dark: options.color.dark.trim(),
      light: options.color.light.trim(),
    },
    errorCorrectionLevel: options.errorCorrectionLevel,
  })
}

/**
 * Copies canvas image to the system clipboard
 */
export async function copyCanvasImageToClipboard(canvas: HTMLCanvasElement): Promise<boolean> {
  return new Promise((resolve) => {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      resolve(false)
      return
    }

    canvas.toBlob(async (blob) => {
      if (!blob) {
        resolve(false)
        return
      }
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ])
        resolve(true)
      } catch {
        resolve(false)
      }
    }, 'image/png')
  })
}
