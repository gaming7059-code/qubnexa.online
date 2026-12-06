/**
 * Shared PDF.js worker and local asset configuration (cmaps, standard fonts, wasm, iccs).
 */

import * as pdfjsLib from 'pdfjs-dist'

export function ensurePdfJsWorker(): void {
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = getPdfJsAssetUrl('pdfjs/pdf.worker.min.mjs')
  }
}

export function getPdfJsAssetUrl(relativePath: string): string {
  if (typeof window !== 'undefined' && window.location) {
    const base =
      (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/'
    const cleanBase = base.endsWith('/') ? base : `${base}/`
    const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath
    return new URL(`${cleanBase}${cleanPath}`, window.location.origin).href
  }
  return relativePath
}

export function getPdfJsAssetOptions() {
  return {
    cMapUrl: getPdfJsAssetUrl('pdfjs/cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: getPdfJsAssetUrl('pdfjs/standard_fonts/'),
    wasmUrl: getPdfJsAssetUrl('pdfjs/wasm/'),
    iccUrl: getPdfJsAssetUrl('pdfjs/iccs/'),
  }
}
