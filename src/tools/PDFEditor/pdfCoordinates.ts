import type { HeaderFooterSettings, PageCropMargins, PageNumberSettings } from './types'

/**
 * Converts a hex color string to normalized RGB components (0 - 1).
 */
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const cleaned = (hex || '').replace('#', '').trim()
  if (cleaned.length === 3) {
    return {
      r: parseInt(cleaned[0] + cleaned[0], 16) / 255,
      g: parseInt(cleaned[1] + cleaned[1], 16) / 255,
      b: parseInt(cleaned[2] + cleaned[2], 16) / 255,
    }
  }
  if (cleaned.length === 6) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16) / 255,
      g: parseInt(cleaned.slice(2, 4), 16) / 255,
      b: parseInt(cleaned.slice(4, 6), 16) / 255,
    }
  }
  return { r: 0, g: 0, b: 0 }
}

/**
 * Sanitizes and normalizes an exported PDF filename, ensuring safe characters and .pdf extension.
 */
export function sanitizePdfFileName(
  fileName: string,
  defaultName: string = 'document_edited.pdf'
): string {
  if (!fileName || typeof fileName !== 'string' || !fileName.trim()) {
    return defaultName
  }
  let clean = fileName.split(/[/\\]/).pop() || defaultName
  clean = clean
    .split('')
    .filter((ch) => {
      const code = ch.charCodeAt(0)
      return code >= 32 && code !== 127
    })
    .join('')
    .replace(/[/\\:*?"<>|]/g, '_')
    .trim()
  clean = clean.replace(/^[.\s]+|[.\s]+$/g, '')
  if (!clean) return defaultName
  if (!clean.toLowerCase().endsWith('.pdf')) {
    clean = `${clean}.pdf`
  }
  return clean
}

/**
 * Maps a visual rectangle (top-left origin, screen coordinates) to native PDF page coordinates,
 * accounting for page rotation.
 */
export function visualRectToPdfRect(
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  pageW: number,
  pageH: number,
  pageRotation: number
): { x: number; y: number; width: number; height: number } {
  const rot = ((pageRotation % 360) + 360) % 360
  if (rot === 0) {
    return { x: sx, y: pageH - sy - sh, width: sw, height: sh }
  }
  if (rot === 90) {
    return { x: sy, y: sx, width: sh, height: sw }
  }
  if (rot === 180) {
    return { x: pageW - sx - sw, y: sy, width: sw, height: sh }
  }
  return { x: pageW - sy - sh, y: pageH - sx - sw, width: sh, height: sw }
}

/**
 * Maps a visual text line baseline coordinate to native PDF coordinates and rotation angle.
 */
export function visualTextToPdfCoords(
  sx: number,
  syBaseline: number,
  pageW: number,
  pageH: number,
  pageRotation: number
): { x: number; y: number; rotate: number } {
  const rot = ((pageRotation % 360) + 360) % 360
  if (rot === 0) {
    return { x: sx, y: pageH - syBaseline, rotate: 0 }
  }
  if (rot === 90) {
    return { x: syBaseline, y: sx, rotate: -90 }
  }
  if (rot === 180) {
    return { x: pageW - sx, y: syBaseline, rotate: -180 }
  }
  return { x: pageW - syBaseline, y: pageH - sx, rotate: -270 }
}

/**
 * Parses a human-friendly 1-based page range string (e.g. "1-3, 5, 7-9" or "all")
 * into sorted unique 0-based page indices bounded by totalPages.
 */
export function parsePageRangeIndices(
  totalPages: number,
  scope: 'all' | 'odd' | 'even' | 'custom',
  customRange?: string
): number[] {
  if (totalPages <= 0) return []
  if (scope === 'all') {
    return Array.from({ length: totalPages }, (_, i) => i)
  }
  if (scope === 'odd') {
    return Array.from({ length: totalPages }, (_, i) => i).filter((i) => (i + 1) % 2 === 1)
  }
  if (scope === 'even') {
    return Array.from({ length: totalPages }, (_, i) => i).filter((i) => (i + 1) % 2 === 0)
  }

  const raw = (customRange || '').trim().toLowerCase()
  if (!raw || raw === 'all') {
    return Array.from({ length: totalPages }, (_, i) => i)
  }

  const result = new Set<number>()
  for (const part of raw.split(',')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    if (trimmed.includes('-')) {
      const [sStr, eStr] = trimmed.split('-')
      const s = parseInt(sStr, 10)
      const e = parseInt(eStr, 10)
      if (!Number.isNaN(s) && !Number.isNaN(e)) {
        const start = Math.max(1, Math.min(s, e))
        const end = Math.min(totalPages, Math.max(s, e))
        for (let p = start; p <= end; p++) {
          result.add(p - 1)
        }
      }
    } else {
      const p = parseInt(trimmed, 10)
      if (!Number.isNaN(p) && p >= 1 && p <= totalPages) {
        result.add(p - 1)
      }
    }
  }
  return [...result].sort((a, b) => a - b)
}

/**
 * Formats page number string based on PageNumberSettings.
 */
export function formatPageNumberText(
  pageIndex: number,
  totalPages: number,
  settings: PageNumberSettings
): string {
  const num = settings.startNumber + pageIndex
  const total = settings.startNumber + totalPages - 1
  switch (settings.format) {
    case 'page-n':
      return `Page ${num}`
    case 'n-of-total':
      return `${num} / ${total}`
    case 'page-n-of-total':
      return `Page ${num} of ${total}`
    case 'number':
    default:
      return `${num}`
  }
}

/**
 * Expands dynamic tokens ({page}, {total}, {date}) in header/footer text safely.
 */
export function expandHeaderFooterText(
  template: string,
  pageNumber: number,
  totalPages: number,
  dateStr?: string
): string {
  if (!template) return ''
  const today = dateStr || new Date().toISOString().slice(0, 10)
  return template
    .replace(/\{page\}/gi, String(pageNumber))
    .replace(/\{total\}/gi, String(totalPages))
    .replace(/\{date\}/gi, today)
}

export function hasHeaderFooterContent(settings?: HeaderFooterSettings | null): boolean {
  if (!settings || !settings.enabled) return false
  return Boolean(
    settings.headerLeft.trim() ||
      settings.headerCenter.trim() ||
      settings.headerRight.trim() ||
      settings.footerLeft.trim() ||
      settings.footerCenter.trim() ||
      settings.footerRight.trim()
  )
}

/**
 * Computes responsive Fit-Width or Fit-Page zoom factor clamped within [0.35, 3.0].
 */
export function computeFitZoom(
  mode: 'width' | 'page',
  containerWidth: number,
  containerHeight: number,
  pageWidth: number,
  pageHeight: number,
  padding: number = 48
): number {
  const availW = Math.max(200, containerWidth - padding)
  const availH = Math.max(200, containerHeight - padding)
  const safePageW = Math.max(50, pageWidth)
  const safePageH = Math.max(50, pageHeight)

  const scaleW = availW / safePageW
  const raw = mode === 'width' ? scaleW : Math.min(scaleW, availH / safePageH)
  return Math.max(0.35, Math.min(3.0, Math.round(raw * 100) / 100))
}

/**
 * Maps an unrotated normalized widget box [0..1] into visible normalized stage percentages
 * accounting for page rotation, percentage crops, added margins, and target page resizing.
 */
export function mapNormalizedWidgetBox(
  x: number,
  y: number,
  w: number,
  h: number,
  rotation: number,
  baseWidth: number,
  baseHeight: number,
  geometry?: {
    crop?: PageCropMargins
    marginPt?: number
    targetPageSize?: { width: number; height: number }
  }
): { left: number; top: number; width: number; height: number; visible: boolean } {
  const rot = ((rotation % 360) + 360) % 360
  let rx = x
  let ry = y
  let rw = w
  let rh = h

  if (rot === 90) {
    rx = 1 - y - h
    ry = x
    rw = h
    rh = w
  } else if (rot === 180) {
    rx = 1 - x - w
    ry = 1 - y - h
  } else if (rot === 270) {
    rx = y
    ry = 1 - x - w
    rw = h
    rh = w
  }

  const crop = geometry?.crop
  const cropL = crop ? Math.max(0, Math.min(0.45, crop.left)) : 0
  const cropR = crop ? Math.max(0, Math.min(0.45, crop.right)) : 0
  const cropT = crop ? Math.max(0, Math.min(0.45, crop.top)) : 0
  const cropB = crop ? Math.max(0, Math.min(0.45, crop.bottom)) : 0
  const margin = Math.max(0, geometry?.marginPt || 0)

  if (cropL === 0 && cropR === 0 && cropT === 0 && cropB === 0 && margin === 0 && !geometry?.targetPageSize) {
    return { left: rx, top: ry, width: rw, height: rh, visible: true }
  }

  const baseW = Math.max(10, baseWidth)
  const baseH = Math.max(10, baseHeight)
  const srcX = baseW * cropL
  const srcY = baseH * cropT
  const srcW = Math.max(10, baseW * (1 - cropL - cropR))
  const srcH = Math.max(10, baseH * (1 - cropT - cropB))

  const unscaledVisW = srcW + margin * 2
  const unscaledVisH = srcH + margin * 2
  const outW = geometry?.targetPageSize ? Math.max(10, geometry.targetPageSize.width) : unscaledVisW
  const outH = geometry?.targetPageSize ? Math.max(10, geometry.targetPageSize.height) : unscaledVisH

  const innerW = Math.max(10, outW - margin * 2)
  const innerH = Math.max(10, outH - margin * 2)
  const fitScale = Math.min(innerW / srcW, innerH / srcH)
  const drawW = srcW * fitScale
  const drawH = srcH * fitScale
  const drawX = (outW - drawW) / 2
  const drawY = (outH - drawH) / 2

  const left = (drawX + (rx * baseW - srcX) * fitScale) / outW
  const top = (drawY + (ry * baseH - srcY) * fitScale) / outH
  const width = (rw * baseW * fitScale) / outW
  const height = (rh * baseH * fitScale) / outH
  const visible = left + width > 0 && left < 1 && top + height > 0 && top < 1

  return { left, top, width, height, visible }
}
