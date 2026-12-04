import { PDFDocument, PDFPage, PDFFont, degrees, rgb } from 'pdf-lib'
import type {
  Annotation,
  CompressionLevel,
  CompressionPreviewResult,
  HeaderFooterSettings,
  PDFPageItem,
  PageNumberSettings,
  PdfMetadata,
  SourcePdfDocument,
  WatermarkSettings,
} from './types.ts'
import {
  expandHeaderFooterText,
  formatPageNumberText,
  hasHeaderFooterContent,
  hexToRgb,
  parsePageRangeIndices,
  visualRectToPdfRect,
  visualTextToPdfCoords,
} from './pdfCoordinates.ts'
import { validateRasterImageFile } from './pdfSecurityAndValidation.ts'

export const STAMP_PRESETS: Array<{
  id: 'APPROVED' | 'CONFIDENTIAL' | 'DRAFT' | 'FINAL' | 'REVIEWED' | 'VOID' | 'URGENT'
  label: string
  color: string
}> = [
  { id: 'APPROVED', label: 'APPROVED', color: '#16a34a' },
  { id: 'CONFIDENTIAL', label: 'CONFIDENTIAL', color: '#dc2626' },
  { id: 'DRAFT', label: 'DRAFT', color: '#d97706' },
  { id: 'FINAL', label: 'FINAL', color: '#2563eb' },
  { id: 'REVIEWED', label: 'REVIEWED', color: '#7c3aed' },
  { id: 'VOID', label: 'VOID', color: '#475569' },
  { id: 'URGENT', label: 'URGENT', color: '#e11d48' },
]

export const PAGE_SIZE_PRESETS: Array<{
  id: string
  label: string
  width: number
  height: number
}> = [
  { id: 'a4-portrait', label: 'A4 Portrait (595 × 842 pt)', width: 595.28, height: 841.89 },
  { id: 'a4-landscape', label: 'A4 Landscape (842 × 595 pt)', width: 841.89, height: 595.28 },
  { id: 'letter-portrait', label: 'US Letter Portrait (612 × 792 pt)', width: 612, height: 792 },
  { id: 'letter-landscape', label: 'US Letter Landscape (792 × 612 pt)', width: 792, height: 612 },
  { id: 'legal-portrait', label: 'US Legal Portrait (612 × 1008 pt)', width: 612, height: 1008 },
]

/**
 * Extracts document metadata strings safely from a pdf-lib PDFDocument.
 */
export function extractPdfMetadata(pdfLibDoc: PDFDocument): PdfMetadata {
  const safeStr = (fn: () => string | undefined): string => {
    try {
      return fn() || ''
    } catch {
      return ''
    }
  }
  let keywords = ''
  try {
    keywords = pdfLibDoc.getKeywords() || ''
  } catch {
    keywords = ''
  }
  return {
    title: safeStr(() => pdfLibDoc.getTitle()),
    author: safeStr(() => pdfLibDoc.getAuthor()),
    subject: safeStr(() => pdfLibDoc.getSubject()),
    keywords,
    creator: safeStr(() => pdfLibDoc.getCreator()),
    producer: safeStr(() => pdfLibDoc.getProducer()),
  }
}

/**
 * Updates or strips document metadata on a pdf-lib PDFDocument.
 */
export function applyPdfMetadata(
  pdfLibDoc: PDFDocument,
  metadata: PdfMetadata | null | undefined,
  stripAll: boolean = false
): void {
  if (stripAll) {
    pdfLibDoc.setTitle('')
    pdfLibDoc.setAuthor('')
    pdfLibDoc.setSubject('')
    pdfLibDoc.setKeywords([])
    pdfLibDoc.setCreator('')
    pdfLibDoc.setProducer('')
    return
  }
  if (!metadata) return
  if (metadata.title !== undefined) pdfLibDoc.setTitle(metadata.title)
  if (metadata.author !== undefined) pdfLibDoc.setAuthor(metadata.author)
  if (metadata.subject !== undefined) pdfLibDoc.setSubject(metadata.subject)
  if (metadata.keywords !== undefined) {
    const kwList = metadata.keywords
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    pdfLibDoc.setKeywords(kwList)
  }
  if (metadata.creator !== undefined) pdfLibDoc.setCreator(metadata.creator)
  if (metadata.producer !== undefined) pdfLibDoc.setProducer(metadata.producer)
}

/**
 * Applies optional crop ratios, extra margin padding, and target page size to a pdf-lib page.
 */
export function applyPageGeometryToPdfPage(page: PDFPage, pageItem: PDFPageItem): void {
  if (pageItem.crop) {
    const mb = page.getMediaBox()
    const top = Math.max(0, Math.min(0.45, pageItem.crop.top))
    const right = Math.max(0, Math.min(0.45, pageItem.crop.right))
    const bottom = Math.max(0, Math.min(0.45, pageItem.crop.bottom))
    const left = Math.max(0, Math.min(0.45, pageItem.crop.left))
    const cropW = mb.width * (1 - left - right)
    const cropH = mb.height * (1 - top - bottom)
    if (cropW > 20 && cropH > 20) {
      page.setCropBox(mb.x + mb.width * left, mb.y + mb.height * bottom, cropW, cropH)
    }
  }

  if (pageItem.marginPt && pageItem.marginPt > 0) {
    const m = Math.min(180, pageItem.marginPt)
    const mb = page.getMediaBox()
    const newW = mb.width + m * 2
    const newH = mb.height + m * 2
    page.setMediaBox(mb.x - m, mb.y - m, newW, newH)
    const cb = page.getCropBox()
    page.setCropBox(cb.x - m, cb.y - m, cb.width + m * 2, cb.height + m * 2)
  }

  if (pageItem.targetPageSize) {
    const { width: targetW, height: targetH } = pageItem.targetPageSize
    const curW = page.getWidth()
    const curH = page.getHeight()
    if (curW > 0 && curH > 0 && (Math.abs(curW - targetW) > 1 || Math.abs(curH - targetH) > 1)) {
      const scale = Math.min(targetW / curW, targetH / curH)
      const dx = (targetW - curW * scale) / 2
      const dy = (targetH - curH * scale) / 2
      page.scaleContent(scale, scale)
      page.translateContent(dx, dy)
      page.setSize(targetW, targetH)
      page.setCropBox(0, 0, targetW, targetH)
    }
  }
}

/**
 * Draws a Stamp annotation onto a preview/export Canvas 2D context.
 */
export function drawStampToCanvas(
  ctx: CanvasRenderingContext2D,
  ann: Annotation,
  pageWidth: number,
  pageHeight: number
): void {
  const x = ann.x * pageWidth
  const y = ann.y * pageHeight
  const w = Math.max(90, ann.width * pageWidth)
  const h = Math.max(36, ann.height * pageHeight)
  const cx = x + w / 2
  const cy = y + h / 2
  const color = ann.color || ann.strokeColor || '#dc2626'
  const label = (ann.text || ann.stampPreset || 'APPROVED').toUpperCase()
  const rotRad = ((ann.rotation ?? -10) * Math.PI) / 180

  ctx.save()
  ctx.globalAlpha = ann.opacity !== undefined ? ann.opacity : 0.9
  ctx.translate(cx, cy)
  ctx.rotate(rotRad)

  ctx.strokeStyle = color
  ctx.lineWidth = 3
  ctx.strokeRect(-w / 2, -h / 2, w, h)
  ctx.lineWidth = 1.2
  ctx.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8)

  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const baseFontSize = Math.max(10, Math.min(22, Math.floor(h * (ann.stampIncludeDate ? 0.38 : 0.48))))
  ctx.font = `900 ${baseFontSize}px system-ui, -apple-system, sans-serif`
  ctx.fillText(label, 0, ann.stampIncludeDate ? -h * 0.12 : 0, w - 16)

  if (ann.stampIncludeDate) {
    const dateStr = new Date().toISOString().slice(0, 10)
    ctx.font = `600 ${Math.max(8, Math.floor(baseFontSize * 0.55))}px monospace`
    ctx.fillText(dateStr, 0, h * 0.22, w - 16)
  }

  ctx.restore()
}

/**
 * Draws a Stamp annotation directly as vector geometry and text onto a pdf-lib page.
 */
export function drawStampToPdfPage(
  page: PDFPage,
  boldFont: PDFFont,
  regularFont: PDFFont,
  ann: Annotation,
  pageW: number,
  pageH: number,
  pageRotation: number
): void {
  const sx = ann.x * pageW
  const sy = ann.y * pageH
  const sw = Math.max(80, ann.width * pageW)
  const sh = Math.max(32, ann.height * pageH)
  const rot = ann.rotation ?? -10
  const effectiveRot = rot - pageRotation
  const color = hexToRgb(ann.color || ann.strokeColor || '#dc2626')
  const opacity = ann.opacity !== undefined ? ann.opacity : 0.9
  const label = (ann.text || ann.stampPreset || 'APPROVED').toUpperCase()

  const cropBox = page.getCropBox()
  const originX = cropBox.x || 0
  const originY = cropBox.y || 0
  const rect = visualRectToPdfRect(sx, sy, sw, sh, pageW, pageH, pageRotation)
  const rCenterX = originX + rect.x + rect.width / 2
  const rCenterY = originY + rect.y + rect.height / 2
  const rad = (-effectiveRot * Math.PI) / 180
  const dx = (-rect.width / 2) * Math.cos(rad) + (rect.height / 2) * Math.sin(rad)
  const dy = (-rect.width / 2) * Math.sin(rad) - (rect.height / 2) * Math.cos(rad)

  page.drawRectangle({
    x: rCenterX + dx,
    y: rCenterY + dy,
    width: rect.width,
    height: rect.height,
    borderColor: rgb(color.r, color.g, color.b),
    borderWidth: 2.5,
    borderOpacity: opacity,
    rotate: degrees(-effectiveRot),
  })

  const fontSize = Math.max(9, Math.min(20, Math.floor(sh * (ann.stampIncludeDate ? 0.36 : 0.46))))
  let textW = label.length * fontSize * 0.6
  try {
    textW = boldFont.widthOfTextAtSize(label, fontSize)
  } catch {
    // Fallback approx width
  }
  const tPos = visualTextToPdfCoords(
    sx + Math.max(6, (sw - textW) / 2),
    sy + (ann.stampIncludeDate ? sh * 0.44 : sh * 0.56),
    pageW,
    pageH,
    pageRotation
  )
  try {
    page.drawText(label, {
      x: originX + tPos.x,
      y: originY + tPos.y,
      size: fontSize,
      font: boldFont,
      color: rgb(color.r, color.g, color.b),
      opacity,
      rotate: degrees(tPos.rotate - rot),
    })
    if (ann.stampIncludeDate) {
      const dateStr = new Date().toISOString().slice(0, 10)
      const dSize = Math.max(7, Math.floor(fontSize * 0.55))
      const dW = regularFont.widthOfTextAtSize(dateStr, dSize)
      const dPos = visualTextToPdfCoords(
        sx + Math.max(6, (sw - dW) / 2),
        sy + sh * 0.78,
        pageW,
        pageH,
        pageRotation
      )
      page.drawText(dateStr, {
        x: originX + dPos.x,
        y: originY + dPos.y,
        size: dSize,
        font: regularFont,
        color: rgb(color.r, color.g, color.b),
        opacity,
        rotate: degrees(dPos.rotate - rot),
      })
    }
  } catch {
    // Non-ASCII stamps fall back seamlessly if standard font cannot encode
  }
}

/**
 * Draws document-level Watermark, Headers/Footers, and Page Numbers onto a preview/image-export Canvas.
 */
export function drawDocumentOverlaysToCanvas(
  ctx: CanvasRenderingContext2D,
  visibleW: number,
  visibleH: number,
  pageIndex: number,
  totalPages: number,
  watermark?: WatermarkSettings | null,
  pageNumbers?: PageNumberSettings | null,
  headerFooter?: HeaderFooterSettings | null
): void {
  // 1. Watermark
  if (watermark && watermark.enabled && watermark.text.trim()) {
    const allowedIndices = parsePageRangeIndices(totalPages, watermark.pageScope, watermark.customRange)
    if (allowedIndices.includes(pageIndex)) {
      ctx.save()
      ctx.fillStyle = watermark.color || '#64748b'
      ctx.globalAlpha = Math.max(0.05, Math.min(1, watermark.opacity))
      ctx.font = `700 ${Math.max(12, watermark.fontSize)}px system-ui, -apple-system, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      const angleRad = ((watermark.position === 'diagonal' ? watermark.rotation : watermark.position === 'tile' ? watermark.rotation : 0) * Math.PI) / 180

      if (watermark.position === 'tile') {
        const stepX = Math.max(180, visibleW / 2.2)
        const stepY = Math.max(160, visibleH / 3)
        for (let y = stepY / 2; y < visibleH; y += stepY) {
          for (let x = stepX / 2; x < visibleW; x += stepX) {
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(angleRad)
            ctx.fillText(watermark.text, 0, 0)
            ctx.restore()
          }
        }
      } else {
        const yPos =
          watermark.position === 'top'
            ? visibleH * 0.14
            : watermark.position === 'bottom'
            ? visibleH * 0.86
            : visibleH / 2
        ctx.translate(visibleW / 2, yPos)
        ctx.rotate(angleRad)
        ctx.fillText(watermark.text, 0, 0)
      }
      ctx.restore()
    }
  }

  // 2. Headers & Footers
  if (hasHeaderFooterContent(headerFooter) && headerFooter && !(headerFooter.skipFirstPage && pageIndex === 0)) {
    ctx.save()
    ctx.fillStyle = headerFooter.color || '#475569'
    const fSize = Math.max(8, Math.min(24, headerFooter.fontSize || 10))
    ctx.font = `500 ${fSize}px system-ui, -apple-system, sans-serif`
    const m = Math.max(12, headerFooter.marginPt || 24)
    const pNum = pageIndex + 1

    const drawAligned = (raw: string, align: CanvasTextAlign, x: number, y: number) => {
      const txt = expandHeaderFooterText(raw, pNum, totalPages)
      if (!txt) return
      ctx.textAlign = align
      ctx.fillText(txt, x, y)
    }

    ctx.textBaseline = 'top'
    drawAligned(headerFooter.headerLeft, 'left', m, m)
    drawAligned(headerFooter.headerCenter, 'center', visibleW / 2, m)
    drawAligned(headerFooter.headerRight, 'right', visibleW - m, m)

    ctx.textBaseline = 'bottom'
    drawAligned(headerFooter.footerLeft, 'left', m, visibleH - m)
    drawAligned(headerFooter.footerCenter, 'center', visibleW / 2, visibleH - m)
    drawAligned(headerFooter.footerRight, 'right', visibleW - m, visibleH - m)
    ctx.restore()
  }

  // 3. Page Numbers
  if (pageNumbers && pageNumbers.enabled && !(pageNumbers.skipFirstPage && pageIndex === 0)) {
    ctx.save()
    const text = formatPageNumberText(pageIndex, totalPages, pageNumbers)
    const fSize = Math.max(8, Math.min(28, pageNumbers.fontSize || 11))
    const m = Math.max(12, pageNumbers.marginPt || 24)
    ctx.fillStyle = pageNumbers.color || '#334155'
    ctx.font = `600 ${fSize}px system-ui, -apple-system, sans-serif`
    const isTop = pageNumbers.position.startsWith('top')
    const isLeft = pageNumbers.position.endsWith('left')
    const isRight = pageNumbers.position.endsWith('right')
    ctx.textBaseline = isTop ? 'top' : 'bottom'
    ctx.textAlign = isLeft ? 'left' : isRight ? 'right' : 'center'
    const x = isLeft ? m : isRight ? visibleW - m : visibleW / 2
    const y = isTop ? m : visibleH - m
    ctx.fillText(text, x, y)
    ctx.restore()
  }
}

/**
 * Draws vector Watermark, Headers/Footers, and Page Numbers directly onto a pdf-lib page.
 */
export function drawDocumentOverlaysToPdfPage(
  page: PDFPage,
  regularFont: PDFFont,
  boldFont: PDFFont,
  pageIndex: number,
  totalPages: number,
  pageRotation: number,
  watermark?: WatermarkSettings | null,
  pageNumbers?: PageNumberSettings | null,
  headerFooter?: HeaderFooterSettings | null
): void {
  const cb = page.getCropBox()
  const originX = cb.x || 0
  const originY = cb.y || 0
  const pageW = cb.width || page.getWidth()
  const pageH = cb.height || page.getHeight()
  const isRotatedSideways = ((pageRotation % 180) + 180) % 180 !== 0
  const visibleW = isRotatedSideways ? pageH : pageW
  const visibleH = isRotatedSideways ? pageW : pageH

  // 1. Watermark
  if (watermark && watermark.enabled && watermark.text.trim()) {
    const allowedIndices = parsePageRangeIndices(totalPages, watermark.pageScope, watermark.customRange)
    if (allowedIndices.includes(pageIndex)) {
      const col = hexToRgb(watermark.color || '#64748b')
      const opacity = Math.max(0.05, Math.min(1, watermark.opacity))
      const fontSize = Math.max(12, watermark.fontSize)
      const angle =
        watermark.position === 'diagonal' || watermark.position === 'tile'
          ? watermark.rotation
          : 0
      let textW = watermark.text.length * fontSize * 0.55
      try {
        textW = boldFont.widthOfTextAtSize(watermark.text, fontSize)
      } catch {
        // Ignore measurement failure
      }

      const drawWatermarkAt = (cx: number, cy: number) => {
        const coords = visualTextToPdfCoords(cx - textW / 2, cy + fontSize * 0.32, pageW, pageH, pageRotation)
        try {
          page.drawText(watermark.text, {
            x: originX + coords.x,
            y: originY + coords.y,
            size: fontSize,
            font: boldFont,
            color: rgb(col.r, col.g, col.b),
            opacity,
            rotate: degrees(coords.rotate - angle),
          })
        } catch {
          // Ignore non-Latin glyph encoding error
        }
      }

      if (watermark.position === 'tile') {
        const stepX = Math.max(180, visibleW / 2.2)
        const stepY = Math.max(160, visibleH / 3)
        for (let y = stepY / 2; y < visibleH; y += stepY) {
          for (let x = stepX / 2; x < visibleW; x += stepX) {
            drawWatermarkAt(x, y)
          }
        }
      } else {
        const yPos =
          watermark.position === 'top'
            ? visibleH * 0.14
            : watermark.position === 'bottom'
            ? visibleH * 0.86
            : visibleH / 2
        drawWatermarkAt(visibleW / 2, yPos)
      }
    }
  }

  // Helper to place visual-aligned single-line text onto pdf-lib page
  const drawEdgeText = (txt: string, xAlign: 'left' | 'center' | 'right', vEdge: 'top' | 'bottom', fSize: number, margin: number, hexColor: string, font: PDFFont) => {
    if (!txt.trim()) return
    const col = hexToRgb(hexColor)
    let w = txt.length * fSize * 0.5
    try {
      w = font.widthOfTextAtSize(txt, fSize)
    } catch {
      return
    }
    const sx =
      xAlign === 'left'
        ? margin
        : xAlign === 'right'
        ? Math.max(margin, visibleW - margin - w)
        : Math.max(margin, (visibleW - w) / 2)
    const syBaseline = vEdge === 'top' ? margin + fSize * 0.85 : visibleH - margin
    const coords = visualTextToPdfCoords(sx, syBaseline, pageW, pageH, pageRotation)
    try {
      page.drawText(txt, {
        x: originX + coords.x,
        y: originY + coords.y,
        size: fSize,
        font,
        color: rgb(col.r, col.g, col.b),
        rotate: degrees(coords.rotate),
      })
    } catch {
      // Skip unencodable chars safely
    }
  }

  // 2. Headers & Footers
  if (hasHeaderFooterContent(headerFooter) && headerFooter && !(headerFooter.skipFirstPage && pageIndex === 0)) {
    const fSize = Math.max(8, Math.min(24, headerFooter.fontSize || 10))
    const margin = Math.max(12, headerFooter.marginPt || 24)
    const col = headerFooter.color || '#475569'
    const pNum = pageIndex + 1

    drawEdgeText(expandHeaderFooterText(headerFooter.headerLeft, pNum, totalPages), 'left', 'top', fSize, margin, col, regularFont)
    drawEdgeText(expandHeaderFooterText(headerFooter.headerCenter, pNum, totalPages), 'center', 'top', fSize, margin, col, regularFont)
    drawEdgeText(expandHeaderFooterText(headerFooter.headerRight, pNum, totalPages), 'right', 'top', fSize, margin, col, regularFont)
    drawEdgeText(expandHeaderFooterText(headerFooter.footerLeft, pNum, totalPages), 'left', 'bottom', fSize, margin, col, regularFont)
    drawEdgeText(expandHeaderFooterText(headerFooter.footerCenter, pNum, totalPages), 'center', 'bottom', fSize, margin, col, regularFont)
    drawEdgeText(expandHeaderFooterText(headerFooter.footerRight, pNum, totalPages), 'right', 'bottom', fSize, margin, col, regularFont)
  }

  // 3. Page Numbers
  if (pageNumbers && pageNumbers.enabled && !(pageNumbers.skipFirstPage && pageIndex === 0)) {
    const txt = formatPageNumberText(pageIndex, totalPages, pageNumbers)
    const fSize = Math.max(8, Math.min(28, pageNumbers.fontSize || 11))
    const margin = Math.max(12, pageNumbers.marginPt || 24)
    const vEdge = pageNumbers.position.startsWith('top') ? 'top' : 'bottom'
    const hAlign = pageNumbers.position.endsWith('left')
      ? 'left'
      : pageNumbers.position.endsWith('right')
      ? 'right'
      : 'center'
    drawEdgeText(txt, hAlign, vEdge, fSize, margin, pageNumbers.color || '#334155', boldFont)
  }
}

/**
 * Converts one or more validated raster images into a standalone PDF Uint8Array.
 */
export async function imagesToPdfBytes(
  files: File[],
  options: { pageSize?: 'fit' | 'a4' | 'letter'; marginPt?: number } = {}
): Promise<Uint8Array> {
  if (!files || files.length === 0) {
    throw new Error('Select at least one PNG, JPG, or WebP image.')
  }

  const margin = Math.max(0, options.marginPt ?? 16)
  const doc = await PDFDocument.create()

  for (const file of files) {
    const check = await validateRasterImageFile(file)
    if (!check.valid) {
      throw new Error(`${file.name}: ${check.error}`)
    }

    const bytes = new Uint8Array(await file.arrayBuffer())
    let embedded
    const lower = file.name.toLowerCase()
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || file.type === 'image/jpeg') {
      embedded = await doc.embedJpg(bytes)
    } else if (lower.endsWith('.png') || file.type === 'image/png') {
      embedded = await doc.embedPng(bytes)
    } else {
      // Transcode WebP/GIF safely via offscreen canvas to PNG
      const url = URL.createObjectURL(file)
      try {
        const pngDataUrl = await new Promise<string>((resolve, reject) => {
          const img = new Image()
          img.onload = () => {
            const c = document.createElement('canvas')
            c.width = img.naturalWidth || 800
            c.height = img.naturalHeight || 600
            const ctx = c.getContext('2d')
            if (!ctx) return reject(new Error('Canvas context unavailable'))
            ctx.drawImage(img, 0, 0)
            resolve(c.toDataURL('image/png'))
          }
          img.onerror = () => reject(new Error(`Failed to decode image ${file.name}`))
          img.src = url
        })
        embedded = await doc.embedPng(pngDataUrl)
      } finally {
        URL.revokeObjectURL(url)
      }
    }

    const imgW = embedded.width
    const imgH = embedded.height
    let pageW = imgW + margin * 2
    let pageH = imgH + margin * 2

    if (options.pageSize === 'a4') {
      pageW = imgW > imgH ? 841.89 : 595.28
      pageH = imgW > imgH ? 595.28 : 841.89
    } else if (options.pageSize === 'letter') {
      pageW = imgW > imgH ? 792 : 612
      pageH = imgW > imgH ? 612 : 792
    }

    const page = doc.addPage([pageW, pageH])
    const maxW = Math.max(20, pageW - margin * 2)
    const maxH = Math.max(20, pageH - margin * 2)
    const scale = Math.min(maxW / imgW, maxH / imgH)
    const drawW = imgW * scale
    const drawH = imgH * scale
    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    })
  }

  return await doc.save({ useObjectStreams: true })
}

/**
 * Triggers a clean browser file download and schedules blob URL revocation.
 */
export function triggerBinaryDownload(bytes: Uint8Array | Blob, fileName: string, mimeType: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes as unknown as BlobPart], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

/**
 * Optimizes an exported PDF byte stream using client-side compression.
 * - lossless: preserves vector text/streams using object streams + optional metadata stripping
 * - balanced / strong: renders each page at controlled DPI & JPEG quality via PDF.js and reassembles
 */
export async function optimizePdfBytes(
  exportedPdfBytes: Uint8Array,
  level: CompressionLevel,
  options: {
    stripMetadata?: boolean
    renderPageToImage?: (pageIdx: number, scale: number, quality: number) => Promise<{
      dataUrl: string
      widthPt: number
      heightPt: number
    }>
    totalPages: number
    onProgress?: (percent: number, message: string) => void
  }
): Promise<CompressionPreviewResult> {
  const originalSize = exportedPdfBytes.byteLength
  options.onProgress?.(10, 'Preparing optimization pipeline...')

  if (level === 'lossless' || !options.renderPageToImage) {
    const doc = await PDFDocument.load(exportedPdfBytes, { ignoreEncryption: true })
    if (options.stripMetadata) {
      applyPdfMetadata(doc, null, true)
    }
    options.onProgress?.(70, 'Compacting cross-reference tables and object streams...')
    const compressed = await doc.save({
      useObjectStreams: true,
      addDefaultPage: false,
      objectsPerTick: 100,
    })

    let previewDataUrl = ''
    if (options.renderPageToImage) {
      try {
        const preview = await options.renderPageToImage(0, 1.0, 0.85)
        previewDataUrl = preview.dataUrl
      } catch {
        // Preview optional
      }
    }

    const finalBytes = compressed.byteLength < originalSize || options.stripMetadata ? compressed : exportedPdfBytes
    const reductionPercent =
      originalSize > 0 ? Math.max(-100, Math.round(((originalSize - finalBytes.byteLength) / originalSize) * 1000) / 10) : 0

    options.onProgress?.(100, 'Optimization complete')
    return {
      level,
      originalSize,
      optimizedSize: finalBytes.byteLength,
      reductionPercent,
      bytes: finalBytes,
      previewDataUrl,
      rasterized: false,
    }
  }

  const targetScale = level === 'balanced' ? 1.5 : 1.0
  const jpegQuality = level === 'balanced' ? 0.8 : 0.58
  const outDoc = await PDFDocument.create()
  let previewDataUrl = ''

  for (let i = 0; i < options.totalPages; i++) {
    const pct = 15 + Math.round(((i + 1) / Math.max(1, options.totalPages)) * 75)
    options.onProgress?.(pct, `Optimizing page ${i + 1} of ${options.totalPages}...`)
    const rendered = await options.renderPageToImage(i, targetScale, jpegQuality)
    if (i === 0) {
      previewDataUrl = rendered.dataUrl
    }
    const jpg = await outDoc.embedJpg(rendered.dataUrl)
    const p = outDoc.addPage([rendered.widthPt, rendered.heightPt])
    p.drawImage(jpg, {
      x: 0,
      y: 0,
      width: rendered.widthPt,
      height: rendered.heightPt,
    })
  }

  if (!options.stripMetadata) {
    try {
      const srcMetaDoc = await PDFDocument.load(exportedPdfBytes, { ignoreEncryption: true })
      applyPdfMetadata(outDoc, extractPdfMetadata(srcMetaDoc), false)
    } catch {
      // Ignore metadata copy failure
    }
  }

  options.onProgress?.(95, 'Assembling compressed PDF stream...')
  const optimizedBytes = await outDoc.save({ useObjectStreams: true })
  const reductionPercent =
    originalSize > 0
      ? Math.max(-100, Math.round(((originalSize - optimizedBytes.byteLength) / originalSize) * 1000) / 10)
      : 0

  options.onProgress?.(100, 'Compression complete')
  return {
    level,
    originalSize,
    optimizedSize: optimizedBytes.byteLength,
    reductionPercent,
    bytes: optimizedBytes,
    previewDataUrl,
    rasterized: true,
  }
}

export async function loadImageMapForAnnotations(
  annotations: Annotation[]
): Promise<Map<string, HTMLImageElement>> {
  const imageAnns = annotations.filter((a) => (a.type === 'image' || a.type === 'signature') && a.imageUrl)
  const loadedImages = new Map<string, HTMLImageElement>()
  if (imageAnns.length === 0 || typeof Image === 'undefined') return loadedImages

  await Promise.all(
    imageAnns.map(
      (ann) =>
        new Promise<void>((resolve) => {
          const img = new Image()
          img.crossOrigin = 'anonymous'
          img.onload = () => {
            loadedImages.set(ann.id, img)
            resolve()
          }
          img.onerror = () => resolve()
          img.src = ann.imageUrl!
        })
    )
  )
  return loadedImages
}

export type SourceDocRenderMap = Record<string, SourcePdfDocument>
