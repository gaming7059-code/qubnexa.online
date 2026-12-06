import React, { useState, useRef, useEffect } from 'react'
import type * as pdfjsLib from 'pdfjs-dist'
import {
  X,
  Gauge,
  Image as ImageIcon,
  ImagePlus,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react'
import { ModalPortal } from './ModalPortal'
import { destroyPdfDocSafely } from './pdfSecurityAndValidation'
import type {
  Annotation,
  CompressionLevel,
  CompressionPreviewResult,
  HeaderFooterSettings,
  PDFPageItem,
  PageNumberSettings,
  PdfFormValues,
  PdfMetadata,
  WatermarkSettings,
} from './types'
import {
  exportEditedPdf,
  exportPagesAsImages,
  loadTempPdfProxy,
  renderCompositePageToDataUrl,
  renderExportedPageToDataUrl,
  sanitizePdfFileName,
  type LoadedPdfResult,
} from './pdfEngine'
import { parsePageRangeIndices } from './pdfCoordinates'
import {
  imagesToPdfBytes,
  optimizePdfBytes,
  triggerBinaryDownload,
} from './pdfUtilitiesEngine'

type OptimizeTab = 'compress' | 'toImages' | 'fromImages'

interface OptimizeExportModalProps {
  isOpen: boolean
  initialTab?: OptimizeTab
  onClose: () => void
  loadedPdf: LoadedPdfResult
  pages: PDFPageItem[]
  annotations: Annotation[]
  currentPageIndex: number
  formValues: PdfFormValues
  flattenForms: boolean
  metadata: PdfMetadata | null
  stripMetadata: boolean
  watermark: WatermarkSettings | null
  pageNumbers: PageNumberSettings | null
  headerFooter: HeaderFooterSettings | null
  onAppendImagePages: (files: File[], pageSize: 'fit' | 'a4' | 'letter', marginPt: number) => Promise<void>
  onNotify: (type: 'success' | 'error' | 'info', msg: string, sub?: string) => void
}

function formatBytesReadable(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(1)} KB`
  return `${(kb / 1024).toFixed(2)} MB`
}

export const OptimizeExportModal: React.FC<OptimizeExportModalProps> = ({
  isOpen,
  initialTab = 'compress',
  onClose,
  loadedPdf,
  pages,
  annotations,
  currentPageIndex,
  formValues,
  flattenForms,
  metadata,
  stripMetadata,
  watermark,
  pageNumbers,
  headerFooter,
  onAppendImagePages,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<OptimizeTab>(initialTab)
  const [prevInitialTab, setPrevInitialTab] = useState<OptimizeTab>(initialTab)
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab)
    setActiveTab(initialTab)
  }

  // Compression state
  const [compLevel, setCompLevel] = useState<CompressionLevel>('balanced')
  const [compStripMeta, setCompStripMeta] = useState<boolean>(false)
  const [compResult, setCompResult] = useState<CompressionPreviewResult | null>(null)
  const [compWarnings, setCompWarnings] = useState<string[]>([])
  const [progressPct, setProgressPct] = useState<number>(0)
  const [progressMsg, setProgressMsg] = useState<string>('')
  const [isWorking, setIsWorking] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // PDF to Images state
  const [imgFormat, setImgFormat] = useState<'png' | 'jpg'>('png')
  const [imgScale, setImgScale] = useState<number>(2.0)
  const [imgScope, setImgScope] = useState<'current' | 'all' | 'custom'>('current')
  const [imgCustomRange, setImgCustomRange] = useState<string>(`1-${pages.length}`)

  // Images to PDF state
  const imgInputRef = useRef<HTMLInputElement | null>(null)
  const [selectedImageFiles, setSelectedImageFiles] = useState<File[]>([])
  const [imgPdfSize, setImgPdfSize] = useState<'fit' | 'a4' | 'letter'>('a4')
  const [imgPdfMargin, setImgPdfMargin] = useState<number>(16)

  useEffect(() => {
    if (!isOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isWorking) {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen, isWorking, onClose])

  if (!isOpen) return null

  const handleRunCompression = async () => {
    setIsWorking(true)
    setErrorMsg(null)
    setCompResult(null)
    setCompWarnings([])
    setProgressPct(5)
    setProgressMsg('Building current document stream...')

    const isRasterized = compLevel !== 'lossless'
    const collectedWarnings: string[] = []
    if (isRasterized && loadedPdf.documentInfo?.hasXfaForm) {
      collectedWarnings.push(
        'This document contains dynamic XFA form data that cannot be cleanly flattened during compression. Use Lossless mode if dynamic forms must remain intact.'
      )
    }

    let tempPdfDoc: pdfjsLib.PDFDocumentProxy | null = null
    try {
      const hasUnrecoverableSource =
        Boolean(loadedPdf.documentInfo?.hasUnrecoverableEncryption) ||
        pages.some(
          (p) => !p.isBlank && p.sourceDocId && loadedPdf.sourceDocs?.[p.sourceDocId]?.hasUnrecoverableEncryption
        )

      if (hasUnrecoverableSource && !isRasterized) {
        throw new Error(
          'Source PDF encryption prevents lossless vector export. Choose Balanced or Strong compression to rasterize and export a clean decrypted copy.'
        )
      }

      // Lossless and unencrypted sources bake vector edits/AcroForms via exportEditedPdf;
      // unrecoverably encrypted sources skip pdf-lib lossless assembly in Balanced/Strong mode
      // and rasterize directly from PDF.js pages + annotations via renderCompositePageToDataUrl.
      let baseBytes: Uint8Array
      if (hasUnrecoverableSource && isRasterized) {
        baseBytes = new Uint8Array(loadedPdf.arrayBuffer)
        if (Object.values(formValues).some((v) => v !== '' && v !== false)) {
          collectedWarnings.push(
            'Form field values could not be vector-flattened on this encrypted cipher; visible PDF pages, annotations, and stamps were rasterized cleanly.'
          )
        }
      } else {
        baseBytes = await exportEditedPdf(
          loadedPdf.arrayBuffer,
          pages,
          annotations,
          loadedPdf.fileName,
          loadedPdf.sourceDocs,
          false,
          null,
          {
            formValues,
            flattenForms: isRasterized ? true : flattenForms,
            metadata,
            stripMetadata: stripMetadata || compStripMeta,
            watermark,
            pageNumbers,
            headerFooter,
            onFormWarnings: isRasterized ? (w) => collectedWarnings.push(...w) : undefined,
          }
        )

        if (isRasterized) {
          setProgressMsg('Loading temporary flattened document for raster compression...')
          tempPdfDoc = await loadTempPdfProxy(baseBytes)
        }
      }
      const activeTempDoc = tempPdfDoc

      const result = await optimizePdfBytes(baseBytes, compLevel, {
        stripMetadata: stripMetadata || compStripMeta,
        totalPages: pages.length,
        renderPageToImage: async (pageIdx, scale, quality) => {
          if (activeTempDoc) {
            return await renderExportedPageToDataUrl(activeTempDoc, pageIdx, {
              format: 'image/jpeg',
              scale,
              quality,
            })
          }
          const item = pages[pageIdx]
          return await renderCompositePageToDataUrl(
            loadedPdf.pdfDoc,
            item,
            pageIdx,
            pages.length,
            annotations,
            loadedPdf.sourceDocs,
            {
              format: 'image/jpeg',
              scale,
              quality,
              watermark,
              pageNumbers,
              headerFooter,
            }
          )
        },
        onProgress: (pct, msg) => {
          setProgressPct(pct)
          setProgressMsg(msg)
        },
      })

      const uniqueWarnings = [...new Set(collectedWarnings)]
      setCompWarnings(uniqueWarnings)
      setCompResult(result)
      if (uniqueWarnings.length > 0) {
        onNotify('info', 'Form Warning During Compression', uniqueWarnings[0])
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF optimization failed.')
    } finally {
      if (tempPdfDoc) {
        await destroyPdfDocSafely(tempPdfDoc)
      }
      setIsWorking(false)
    }
  }

  const handleDownloadCompressed = () => {
    if (!compResult) return
    const base = loadedPdf.fileName.replace(/\.[^/.]+$/, '') || 'document'
    triggerBinaryDownload(
      compResult.bytes,
      sanitizePdfFileName(`${base}_compressed.pdf`),
      'application/pdf'
    )
    onNotify(
      'success',
      'Compressed PDF Downloaded',
      `${formatBytesReadable(compResult.optimizedSize)} (${compResult.reductionPercent}% change)`
    )
  }

  const handleExportImages = async () => {
    setIsWorking(true)
    setErrorMsg(null)
    setProgressPct(5)
    try {
      const targetIndices =
        imgScope === 'current'
          ? [currentPageIndex]
          : imgScope === 'all'
          ? pages.map((_, i) => i)
          : parsePageRangeIndices(pages.length, 'custom', imgCustomRange)

      if (targetIndices.length === 0) {
        setErrorMsg('Specify at least one valid page index to export.')
        setIsWorking(false)
        return
      }

      const count = await exportPagesAsImages(
        loadedPdf.pdfDoc,
        pages,
        annotations,
        loadedPdf.fileName,
        targetIndices,
        {
          format: imgFormat,
          scale: imgScale,
          sourceDocs: loadedPdf.sourceDocs,
          watermark,
          pageNumbers,
          headerFooter,
          onProgress: (pct, msg) => {
            setProgressPct(pct)
            setProgressMsg(msg)
          },
        }
      )

      onNotify('success', 'Images Exported', `Exported ${count} page image(s) as ${imgFormat.toUpperCase()}`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image export failed.')
    } finally {
      setIsWorking(false)
    }
  }

  const handleImagesToPdfStandalone = async () => {
    if (selectedImageFiles.length === 0) return
    setIsWorking(true)
    setErrorMsg(null)
    setProgressPct(30)
    setProgressMsg('Compiling images into PDF document...')
    try {
      const bytes = await imagesToPdfBytes(selectedImageFiles, {
        pageSize: imgPdfSize,
        marginPt: imgPdfMargin,
      })
      triggerBinaryDownload(bytes, 'images_bundle.pdf', 'application/pdf')
      onNotify('success', 'Images Converted to PDF', `Compiled ${selectedImageFiles.length} image(s)`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image conversion failed.')
    } finally {
      setIsWorking(false)
    }
  }

  const handleImagesAppendCurrent = async () => {
    if (selectedImageFiles.length === 0) return
    setIsWorking(true)
    setErrorMsg(null)
    setProgressPct(40)
    setProgressMsg('Appending image pages into current document...')
    try {
      await onAppendImagePages(selectedImageFiles, imgPdfSize, imgPdfMargin)
      setSelectedImageFiles([])
      onClose()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to append image pages.')
    } finally {
      setIsWorking(false)
    }
  }

  return (
    <ModalPortal>
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#0B1020] rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] overflow-hidden text-xs">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#050814]/60">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Compress & Convert Studio
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Optimize PDF file size with live preview, export pages to PNG/JPG, or compile images to PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isWorking}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1020] overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('compress')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold cursor-pointer ${
              activeTab === 'compress'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#16203B]'
            }`}
          >
            <Gauge className="h-3.5 w-3.5" />
            <span>Compress PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('toImages')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold cursor-pointer ${
              activeTab === 'toImages'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#16203B]'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>PDF → Images</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('fromImages')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold cursor-pointer ${
              activeTab === 'fromImages'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#16203B]'
            }`}
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>Images → PDF</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 font-medium">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isWorking && (
            <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 space-y-2">
              <div className="flex items-center justify-between font-semibold text-blue-900 dark:text-blue-200">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{progressMsg || 'Processing...'}</span>
                </span>
                <span>{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full bg-blue-200 dark:bg-blue-900 rounded-full overflow-hidden">
                <div className="h-full bg-blue-600 transition-all" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          )}

          {activeTab === 'compress' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    id: 'lossless' as CompressionLevel,
                    title: 'Lossless Structure',
                    desc: 'Compacts object streams cleanly while keeping 100% vector text selectable.',
                  },
                  {
                    id: 'balanced' as CompressionLevel,
                    title: 'Balanced (108 DPI)',
                    desc: 'Re-encodes heavy page visuals at high clarity for significant size savings.',
                  },
                  {
                    id: 'strong' as CompressionLevel,
                    title: 'Strong (72 DPI)',
                    desc: 'Maximum size reduction for quick email attachments & uploads.',
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setCompLevel(opt.id)
                      setCompResult(null)
                      setCompWarnings([])
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      compLevel === opt.id
                        ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 ring-1 ring-emerald-500/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold text-slate-900 dark:text-white mb-1">{opt.title}</div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{opt.desc}</p>
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={compStripMeta}
                  onChange={(e) => setCompStripMeta(e.target.checked)}
                  className="h-4 w-4 rounded text-emerald-600"
                />
                <span>Also strip embedded metadata tags for extra savings & privacy</span>
              </label>

              {compWarnings.length > 0 && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 space-y-1"
                >
                  <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <div className="text-[11px] leading-relaxed space-y-1">
                    <div className="font-bold">Form Field Preservation Notice</div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {compWarnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {compResult && (
                <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Optimization Preview Ready</span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full font-bold bg-emerald-600 text-white">
                      {compResult.reductionPercent > 0
                        ? `${compResult.reductionPercent}% Smaller`
                        : !compResult.rasterized
                        ? 'Vector stream preserved (already optimal)'
                        : `${Math.abs(compResult.reductionPercent)}% Larger (use Lossless mode)`}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400 uppercase">Original Export</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {formatBytesReadable(compResult.originalSize)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400 uppercase">Optimized</div>
                      <div className="font-bold text-emerald-600 dark:text-emerald-400">
                        {formatBytesReadable(compResult.optimizedSize)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-400 uppercase">Mode</div>
                      <div className="font-bold text-slate-900 dark:text-white capitalize">
                        {compResult.rasterized ? 'Image Compressed' : 'Vector Lossless'}
                      </div>
                    </div>
                  </div>

                  {compResult.previewDataUrl && (
                    <div className="flex items-center gap-4 pt-1">
                      <img
                        src={compResult.previewDataUrl}
                        alt="Compressed Page 1 Preview"
                        className="h-32 w-auto rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm bg-white"
                      />
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        Page 1 visual quality preview shown at left. Your in-editor original PDF remains untouched until you download this compressed copy.
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleRunCompression}
                  disabled={isWorking}
                  className="px-4 py-2 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {compResult ? 'Re-Analyze Compression' : 'Compress & Preview'}
                </button>
                {compWarnings.length > 0 && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 space-y-1"
                >
                  <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <div className="text-[11px] leading-relaxed space-y-1">
                    <div className="font-bold">Form Field Preservation Notice</div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {compWarnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {compResult && (
                  <button
                    type="button"
                    onClick={handleDownloadCompressed}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download Compressed PDF</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === 'toImages' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Image Format
                  </label>
                  <select
                    value={imgFormat}
                    onChange={(e) => setImgFormat(e.target.value as 'png' | 'jpg')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                  >
                    <option value="png">PNG (Lossless Sharp Graphics)</option>
                    <option value="jpg">JPG (Compact Shareable Image)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Export Resolution
                  </label>
                  <select
                    value={imgScale}
                    onChange={(e) => setImgScale(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                  >
                    <option value={1.0}>1x (72 DPI — Standard Screen)</option>
                    <option value={2.0}>2x (144 DPI — Sharp HD)</option>
                    <option value={3.0}>3x (216 DPI — Print High-Res)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300">
                  Pages to Export
                </label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'current' as const, label: `Current Page (${currentPageIndex + 1})` },
                    { id: 'all' as const, label: `All Pages (${pages.length})` },
                    { id: 'custom' as const, label: 'Custom Range' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setImgScope(s.id)}
                      className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer ${
                        imgScope === s.id
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-[#11182D] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                {imgScope === 'custom' && (
                  <input
                    type="text"
                    value={imgCustomRange}
                    onChange={(e) => setImgCustomRange(e.target.value)}
                    placeholder="e.g. 1-2, 4"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                  />
                )}
              </div>

              <button
                type="button"
                onClick={handleExportImages}
                disabled={isWorking}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                <span>Export Pages as {imgFormat.toUpperCase()}</span>
              </button>
            </div>
          )}

          {activeTab === 'fromImages' && (
            <div className="space-y-4">
              <input
                ref={imgInputRef}
                type="file"
                multiple
                accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => {
                  const files = Array.from(e.target.files || [])
                  if (files.length > 0) setSelectedImageFiles((prev) => [...prev, ...files])
                  e.target.value = ''
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="w-full p-5 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer"
              >
                <ImagePlus className="h-7 w-7 text-indigo-500" />
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Select PNG, JPG, or WebP Images ({selectedImageFiles.length} queued)
                </span>
              </button>

              {selectedImageFiles.length > 0 && (
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {selectedImageFiles.map((f, i) => (
                    <div
                      key={`${f.name}-${i}`}
                      className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#11182D]"
                    >
                      <span className="truncate font-medium">{f.name}</span>
                      <button
                        type="button"
                        onClick={() => setSelectedImageFiles((prev) => prev.filter((_, idx) => idx !== i))}
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Page Sizing</label>
                  <select
                    value={imgPdfSize}
                    onChange={(e) => setImgPdfSize(e.target.value as 'fit' | 'a4' | 'letter')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                  >
                    <option value="a4">A4 Auto-Orient</option>
                    <option value="letter">US Letter Auto-Orient</option>
                    <option value="fit">Exact Image Aspect Fit</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Page Margin ({imgPdfMargin} pt)</label>
                  <input
                    type="number"
                    min={0}
                    max={72}
                    value={imgPdfMargin}
                    onChange={(e) => setImgPdfMargin(Math.max(0, Math.min(72, Number(e.target.value) || 0)))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleImagesAppendCurrent}
                  disabled={selectedImageFiles.length === 0 || isWorking}
                  className="px-4 py-2 rounded-xl font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 cursor-pointer"
                >
                  Append as PDF Pages
                </button>
                <button
                  type="button"
                  onClick={handleImagesToPdfStandalone}
                  disabled={selectedImageFiles.length === 0 || isWorking}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 text-white disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Download Standalone PDF</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
    </ModalPortal>
  )
}
