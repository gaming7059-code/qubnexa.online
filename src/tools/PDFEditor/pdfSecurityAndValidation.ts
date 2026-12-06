import { PDFDocument } from 'pdf-lib'
import { isEncrypted } from '@pdfsmaller/pdf-decrypt'
import type * as pdfjsLib from 'pdfjs-dist'

export const MAX_PDF_FILE_SIZE_BYTES = 100 * 1024 * 1024 // 100 MB hard client-side safeguard
export const MAX_PDF_PAGE_COUNT = 500
export const MAX_RASTER_IMAGE_SIZE_BYTES = 20 * 1024 * 1024 // 20 MB per inserted image

export interface PdfValidationResult {
  valid: boolean
  error?: string
}

/**
 * Validates that an uploaded File has a PDF extension/MIME, non-empty size within browser limits,
 * and begins with a canonical %PDF- header within the first 1024 bytes.
 */
export async function validatePdfFile(file: File): Promise<PdfValidationResult> {
  if (!file) {
    return { valid: false, error: 'No file selected.' }
  }

  const lowerName = file.name.toLowerCase()
  const isPdfExt = lowerName.endsWith('.pdf')
  const isPdfMime = file.type === 'application/pdf' || file.type === ''

  if (!isPdfExt && file.type !== 'application/pdf') {
    return {
      valid: false,
      error: 'Unsupported file type. Please upload a valid PDF document (.pdf).',
    }
  }

  if (!isPdfMime && !isPdfExt) {
    return {
      valid: false,
      error: 'Please upload a standard PDF (.pdf) file.',
    }
  }

  if (file.size === 0) {
    return { valid: false, error: 'The selected PDF file is empty (0 bytes).' }
  }

  if (file.size > MAX_PDF_FILE_SIZE_BYTES) {
    const limitMb = Math.round(MAX_PDF_FILE_SIZE_BYTES / (1024 * 1024))
    return {
      valid: false,
      error: `PDF exceeds the ${limitMb} MB in-browser safety limit to prevent browser memory exhaustion.`,
    }
  }

  try {
    const headerSlice = await file.slice(0, 1024).arrayBuffer()
    const bytes = new Uint8Array(headerSlice)
    const headerText = new TextDecoder('latin1').decode(bytes)
    if (!headerText.includes('%PDF-')) {
      return {
        valid: false,
        error: 'Invalid or corrupted PDF file: missing %PDF- header signature.',
      }
    }
  } catch {
    return { valid: false, error: 'Could not read file header bytes.' }
  }

  return { valid: true }
}

/**
 * Inspects raster image files before insertion into a PDF document.
 * Explicitly blocks SVG/HTML files to prevent script injection or tainted canvas exports.
 */
export async function validateRasterImageFile(file: File): Promise<PdfValidationResult> {
  if (!file) {
    return { valid: false, error: 'No image file selected.' }
  }

  const lowerName = file.name.toLowerCase()
  const lowerMime = (file.type || '').toLowerCase()

  if (
    lowerName.endsWith('.svg') ||
    lowerName.endsWith('.html') ||
    lowerName.endsWith('.htm') ||
    lowerMime.includes('svg') ||
    lowerMime.includes('html')
  ) {
    return {
      valid: false,
      error: 'SVG and HTML files are not permitted for security reasons. Use PNG, JPG, WebP, or GIF.',
    }
  }

  const validMimes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
  const validExts = ['.png', '.jpg', '.jpeg', '.webp', '.gif']
  const hasValidExt = validExts.some((ext) => lowerName.endsWith(ext))
  const hasValidMime = validMimes.includes(lowerMime)

  if (!hasValidExt && !hasValidMime) {
    return {
      valid: false,
      error: 'Unsupported image format. Please upload PNG, JPG, WebP, or GIF.',
    }
  }

  if (file.size === 0) {
    return { valid: false, error: 'The selected image file is empty.' }
  }

  if (file.size > MAX_RASTER_IMAGE_SIZE_BYTES) {
    return { valid: false, error: 'Image file exceeds the 20 MB limit.' }
  }

  try {
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
    const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47
    const isJpg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
    const isGif = head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x38
    const isWebp =
      head[0] === 0x52 &&
      head[1] === 0x49 &&
      head[2] === 0x46 &&
      head[3] === 0x46 &&
      head[8] === 0x57 &&
      head[9] === 0x45 &&
      head[10] === 0x42 &&
      head[11] === 0x50

    if (!isPng && !isJpg && !isGif && !isWebp) {
      return { valid: false, error: 'Image signature mismatch: file is not a valid PNG, JPG, GIF, or WebP.' }
    }
  } catch {
    return { valid: false, error: 'Failed to verify image file signature.' }
  }

  return { valid: true }
}

/**
 * Checks whether raw PDF bytes have an active /Encrypt dictionary and its cipher algorithm.
 */
export async function inspectPdfEncryption(
  pdfBytes: Uint8Array
): Promise<{ encrypted: boolean; indeterminate?: boolean; algorithm?: 'AES-256' | 'RC4'; error?: string }> {
  try {
    const info = await isEncrypted(pdfBytes)
    if (info.encrypted) {
      return {
        encrypted: true,
        algorithm: info.algorithm,
      }
    }

    const pdfDoc = await PDFDocument.load(pdfBytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    })
    if (pdfDoc.isEncrypted || pdfDoc.context.trailerInfo.Encrypt !== undefined) {
      return {
        encrypted: true,
        indeterminate: true,
        error: 'PDF trailer references an unsupported or malformed encryption dictionary.',
      }
    }

    return { encrypted: false }
  } catch (err) {
    // Fail closed so malformed /Encrypt dictionaries never bypass encryption checks into ignoreEncryption exports
    return {
      encrypted: true,
      indeterminate: true,
      error: err instanceof Error ? err.message : 'Unable to verify PDF encryption headers.',
    }
  }
}

/**
 * Safely releases PDF.js worker and document memory when documents are closed or replaced.
 */
export async function destroyPdfDocSafely(
  pdfDoc?: pdfjsLib.PDFDocumentProxy | null,
  sourceDocs?: Record<string, { pdfDoc?: pdfjsLib.PDFDocumentProxy | null }>
): Promise<void> {
  const seen = new Set<pdfjsLib.PDFDocumentProxy>()
  const tasks: Promise<unknown>[] = []

  const pushDoc = (doc?: pdfjsLib.PDFDocumentProxy | null) => {
    if (!doc || seen.has(doc)) return
    seen.add(doc)
    const closable = doc as unknown as { destroy?: () => Promise<void>; cleanup?: () => Promise<void> }
    if (typeof closable.destroy === 'function') {
      tasks.push(closable.destroy().catch(() => undefined))
    } else if (typeof closable.cleanup === 'function') {
      tasks.push(closable.cleanup().catch(() => undefined))
    }
  }

  pushDoc(pdfDoc)
  if (sourceDocs) {
    for (const s of Object.values(sourceDocs)) {
      pushDoc(s?.pdfDoc)
    }
  }

  await Promise.allSettled(tasks)
}
