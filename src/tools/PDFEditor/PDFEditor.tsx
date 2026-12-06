import React, { useState, useRef, useEffect, useCallback } from 'react'
import {
  Upload,
  FileText,
  Sparkles,
  ShieldCheck,
  RotateCw,
  Trash2,
  Copy,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Undo2,
  Redo2,
  Download,
  MousePointer,
  Type,
  Square,
  Circle,
  Minus,
  ArrowRight,
  Pencil,
  Highlighter,
  Sliders,
  AlertCircle,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Loader2,
  ScanText,
  Search,
  Replace,
  Image as ImageIcon,
  PenTool,
  RotateCcw,
  LayoutGrid,
  FilePlus,
  Underline as UnderlineIcon,
  Strikethrough as StrikethroughIcon,
  StickyNote,
  Lock,
  Maximize,
  Minimize,
  CheckCircle2,
  Info,
  Check,
  Stamp,
  Hash,
  Gauge,
  FileCheck2,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  GripVertical,
  ImagePlus,
} from 'lucide-react'
import type {
  EditorToolMode,
  Annotation,
  PDFPageItem,
  HistoryState,
  DetectedTextItem,
  SourcePdfDocument,
  PdfSecuritySettings,
  PdfMetadata,
  WatermarkSettings,
  PageNumberSettings,
  HeaderFooterSettings,
  PdfFormValues,
  PageCropMargins,
  StampPreset,
} from './types'
import {
  loadPdfData,
  renderPdfPageToCanvas,
  createSamplePdf,
  exportEditedPdf,
  extractPageTextItems,
  PasswordRequiredError,
  type LoadedPdfResult,
} from './pdfEngine'
import { computeFitZoom } from './pdfCoordinates'
import {
  destroyPdfDocSafely,
  validateRasterImageFile,
} from './pdfSecurityAndValidation'
import {
  STAMP_PRESETS,
  drawDocumentOverlaysToCanvas,
  imagesToPdfBytes,
} from './pdfUtilitiesEngine'
import { AnnotationLayer } from './AnnotationLayer'
import { FindAndReplaceModal } from './FindAndReplaceModal'
import { SignatureModal } from './SignatureModal'
import { PageOrganizerModal } from './PageOrganizerModal'
import { SecurityModal } from './SecurityModal'
import { PasswordPromptModal } from './PasswordPromptModal'
import { PageToolsModal } from './PageToolsModal'
import { OptimizeExportModal } from './OptimizeExportModal'
import { FormsOverlay } from './FormsOverlay'
import { FormsPanel } from './FormsPanel'
import { ModalPortal } from './ModalPortal'

const COLOR_PALETTE = [
  { name: 'Blue', value: '#2563eb' },
  { name: 'Dark', value: '#0f172a' },
  { name: 'Red', value: '#dc2626' },
  { name: 'Green', value: '#16a34a' },
  { name: 'Yellow', value: '#eab308' },
  { name: 'Purple', value: '#7c3aed' },
  { name: 'White', value: '#ffffff' },
]

const FONT_SIZES = [12, 14, 16, 20, 24, 32, 40]
const STROKE_WIDTHS = [1, 2, 3, 5, 8, 12]

const DEFAULT_WATERMARK: WatermarkSettings = {
  enabled: false,
  text: 'CONFIDENTIAL',
  fontSize: 42,
  color: '#64748b',
  opacity: 0.25,
  rotation: -45,
  position: 'diagonal',
  pageScope: 'all',
  customRange: '',
}

const DEFAULT_PAGE_NUMBERS: PageNumberSettings = {
  enabled: false,
  position: 'bottom-center',
  format: 'page-n-of-total',
  startNumber: 1,
  fontSize: 11,
  color: '#334155',
  marginPt: 24,
  skipFirstPage: false,
}

const DEFAULT_HEADER_FOOTER: HeaderFooterSettings = {
  enabled: false,
  headerLeft: '',
  headerCenter: '',
  headerRight: '',
  footerLeft: '',
  footerCenter: '',
  footerRight: '',
  fontSize: 10,
  color: '#475569',
  marginPt: 22,
  skipFirstPage: false,
}

const EMPTY_METADATA: PdfMetadata = {
  title: '',
  author: '',
  subject: '',
  keywords: '',
  creator: '',
  producer: '',
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`
}

function isTypingInInput(e: KeyboardEvent): boolean {
  const target = e.target as HTMLElement | null
  if (!target) return false
  const tagName = target.tagName?.toLowerCase()
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') return true
  if (target.isContentEditable || target.getAttribute('contenteditable') === 'true') return true
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return true
  return false
}

interface TooltipProps {
  content: string
  shortcut?: string
  children: React.ReactNode
  placement?: 'top' | 'bottom'
}

const Tooltip: React.FC<TooltipProps> = ({ content, shortcut, children, placement = 'bottom' }) => {
  return (
    <div className="group/tooltip relative inline-flex items-center">
      {children}
      <div
        className={`absolute left-1/2 -translate-x-1/2 hidden group-hover/tooltip:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900/95 dark:bg-[#11182D]/95 text-white text-[11px] font-medium whitespace-nowrap shadow-xl border border-slate-700/50 backdrop-blur-xs pointer-events-none z-50 animate-in fade-in duration-150 ${
          placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
        }`}
      >
        <span>{content}</span>
        {shortcut && (
          <kbd className="px-1 py-0.2 rounded bg-slate-800 dark:bg-slate-700 border border-slate-600/50 font-mono text-[9px] text-slate-300">
            {shortcut}
          </kbd>
        )}
      </div>
    </div>
  )
}

const SidebarThumbnail: React.FC<{
  page: PDFPageItem
  pdfDoc: any
  sourceDocs?: Record<string, SourcePdfDocument>
}> = ({ page, pdfDoc, sourceDocs }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [isVisible, setIsVisible] = useState(false)
  const [rendered, setRendered] = useState(false)

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '180px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!isVisible) return
    let cancelled = false
    const canvas = canvasRef.current
    if (!canvas) return

    if (page.isBlank) {
      const ctx = canvas.getContext('2d')
      if (ctx) {
        canvas.width = 64
        canvas.height = 88
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, 64, 88)
        setRendered(true)
      }
      return
    }

    const docToUse =
      (page.sourceDocId && sourceDocs?.[page.sourceDocId]?.pdfDoc) ||
      pdfDoc

    if (!docToUse) return

    renderPdfPageToCanvas(
      docToUse,
      page.originalIndex,
      page.rotation,
      0.15,
      canvas,
      false,
      page.width,
      page.height,
      {
        crop: page.crop,
        marginPt: page.marginPt,
        targetPageSize: page.targetPageSize,
      }
    )
      .then(() => {
        if (!cancelled) setRendered(true)
      })
      .catch((err) => {
        console.warn('Sidebar thumbnail render error:', err)
      })

    return () => {
      cancelled = true
    }
  }, [isVisible, page, pdfDoc, sourceDocs])

  return (
    <div
      ref={containerRef}
      className="relative w-12 sm:w-14 h-16 sm:h-20 flex items-center justify-center bg-white dark:bg-[#11182D] rounded-sm shadow-2xs overflow-hidden flex-shrink-0 border border-slate-200/80 dark:border-slate-700/80"
    >
      <canvas
        ref={canvasRef}
        className="max-w-full max-h-full object-contain"
      />
      {!rendered && !page.isBlank && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100/80 dark:bg-[#11182D]/80 backdrop-blur-xs">
          <Loader2 className="h-3 w-3 animate-spin text-slate-400" />
        </div>
      )}
    </div>
  )
}

interface EditorToast {
  id: string
  type: 'success' | 'error' | 'info'
  message: string
  subMessage?: string
}

export const PDFEditor: React.FC = () => {
  // Document state
  const [loadedPdf, setLoadedPdf] = useState<LoadedPdfResult | null>(null)
  const [pages, setPages] = useState<PDFPageItem[]>([])
  const [currentPageIndex, setCurrentPageIndex] = useState<number>(0)
  const [annotations, setAnnotations] = useState<Annotation[]>([])

  // Toast & Fullscreen UI states
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false)
  const [toasts, setToasts] = useState<EditorToast[]>([])

  // Editor tool state
  const [activeTool, setActiveTool] = useState<EditorToolMode>('select')
  const [selectedColor, setSelectedColor] = useState<string>('#2563eb')
  const [fontSize, setFontSize] = useState<number>(16)
  const [strokeWidth, setStrokeWidth] = useState<number>(3)
  const [zoom, setZoom] = useState<number>(1.0)
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null)
  const [detectedTextItems, setDetectedTextItems] = useState<DetectedTextItem[]>([])
  const [isExtractingText, setIsExtractingText] = useState<boolean>(false)

  // Find & Replace state
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState<boolean>(false)
  const [findReplaceTab, setFindReplaceTab] = useState<'find' | 'replace'>('find')
  const [findReplaceFocusNonce, setFindReplaceFocusNonce] = useState<number>(0)
  const [highlightedMatchId, setHighlightedMatchId] = useState<string | null>(null)

  // Signature state
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState<boolean>(false)

  // Page Organizer state
  const [isPageOrganizerOpen, setIsPageOrganizerOpen] = useState<boolean>(false)

  // Security & Password Protection state
  const [securitySettings, setSecuritySettings] = useState<PdfSecuritySettings | null>(null)
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState<boolean>(false)
  const [securityInitialTab, setSecurityInitialTab] = useState<'security' | 'watermark' | 'metadata'>('security')
  const [isPasswordPromptOpen, setIsPasswordPromptOpen] = useState<boolean>(false)
  const [pendingProtectedFile, setPendingProtectedFile] = useState<File | null>(null)
  const [passwordPromptError, setPasswordPromptError] = useState<string | null>(null)
  const [isUnlocking, setIsUnlocking] = useState<boolean>(false)

  // Suite features: Typography, Stamps, Overlays, Utilities, Forms, Compression
  const [textFontFamily, setTextFontFamily] = useState<string>('Helvetica')
  const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right'>('left')
  const [textIsBold, setTextIsBold] = useState<boolean>(false)
  const [textIsItalic, setTextIsItalic] = useState<boolean>(false)
  const [textIsUnderline, setTextIsUnderline] = useState<boolean>(false)
  const [toolOpacity, setToolOpacity] = useState<number>(1.0)
  const [stampPreset, setStampPreset] = useState<StampPreset | 'CUSTOM'>('APPROVED')
  const [stampText, setStampText] = useState<string>('APPROVED')
  const [stampColor, setStampColor] = useState<string>('#16a34a')
  const [stampIncludeDate, setStampIncludeDate] = useState<boolean>(true)

  const [metadata, setMetadata] = useState<PdfMetadata>(EMPTY_METADATA)
  const [stripMetadata, setStripMetadata] = useState<boolean>(false)
  const [watermark, setWatermark] = useState<WatermarkSettings>(DEFAULT_WATERMARK)
  const [pageNumbers, setPageNumbers] = useState<PageNumberSettings>(DEFAULT_PAGE_NUMBERS)
  const [headerFooter, setHeaderFooter] = useState<HeaderFooterSettings>(DEFAULT_HEADER_FOOTER)
  const [formValues, setFormValues] = useState<PdfFormValues>({})
  const [flattenForms, setFlattenForms] = useState<boolean>(false)
  const [isFormsPanelOpen, setIsFormsPanelOpen] = useState<boolean>(false)

  const [isPageToolsOpen, setIsPageToolsOpen] = useState<boolean>(false)
  const [pageToolsTab, setPageToolsTab] = useState<'numbers' | 'headers' | 'crop'>('numbers')
  const [isOptimizeOpen, setIsOptimizeOpen] = useState<boolean>(false)
  const [optimizeTab, setOptimizeTab] = useState<'compress' | 'toImages' | 'fromImages'>('compress')
  const [exportProgress, setExportProgress] = useState<number>(0)
  const [exportStageText, setExportStageText] = useState<string>('')
  const [confirmDialog, setConfirmDialog] = useState<
    null | { kind: 'closeDoc' } | { kind: 'deletePage'; pageIndex: number }
  >(null)
  const [sidebarDragFromIdx, setSidebarDragFromIdx] = useState<number | null>(null)
  const [sidebarDragOverIdx, setSidebarDragOverIdx] = useState<number | null>(null)

  // History state (undo / redo)
  const [history, setHistory] = useState<HistoryState[]>([])
  const [redoStack, setRedoStack] = useState<HistoryState[]>([])

  // UI state
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [isRendering, setIsRendering] = useState<boolean>(false)
  const [isExporting, setIsExporting] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true)
  const [isDragOver, setIsDragOver] = useState<boolean>(false)

  // Canvas & container refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const docOverlayCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const startImagesInputRef = useRef<HTMLInputElement | null>(null)
  const imageFileInputRef = useRef<HTMLInputElement | null>(null)
  const renderTaskRef = useRef<number>(0)
  const loadedPdfRef = useRef<LoadedPdfResult | null>(null)
  useEffect(() => {
    loadedPdfRef.current = loadedPdf
  }, [loadedPdf])

  useEffect(() => {
    return () => {
      if (loadedPdfRef.current) {
        void destroyPdfDocSafely(loadedPdfRef.current.pdfDoc, loadedPdfRef.current.sourceDocs)
      }
    }
  }, [])

  // Toast notifications helper
  const showToast = useCallback(
    (type: 'success' | 'error' | 'info', message: string, subMessage?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      setToasts((prev) => [...prev.slice(-2), { id, type, message, subMessage }])
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }, 3500)
    },
    []
  )

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => !prev)
  }, [])

  // Helper to push history state
  const pushHistory = useCallback(
    (newPages: PDFPageItem[], newAnns: Annotation[]) => {
      setHistory((prev) => [...prev.slice(-19), { pages, annotations }])
      setRedoStack([])
      setPages(newPages)
      setAnnotations(newAnns)
    },
    [pages, annotations]
  )

  const handleUndo = useCallback(() => {
    if (history.length === 0) return
    const prev = history[history.length - 1]
    setRedoStack((stack) => [...stack, { pages, annotations }])
    setHistory((stack) => stack.slice(0, stack.length - 1))
    setPages(prev.pages)
    setAnnotations(prev.annotations)
    if (currentPageIndex >= prev.pages.length) {
      setCurrentPageIndex(Math.max(0, prev.pages.length - 1))
    }
    setSelectedAnnotationId(null)
  }, [history, pages, annotations, currentPageIndex])

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return
    const next = redoStack[redoStack.length - 1]
    setHistory((stack) => [...stack, { pages, annotations }])
    setRedoStack((stack) => stack.slice(0, stack.length - 1))
    setPages(next.pages)
    setAnnotations(next.annotations)
    if (currentPageIndex >= next.pages.length) {
      setCurrentPageIndex(Math.max(0, next.pages.length - 1))
    }
    setSelectedAnnotationId(null)
  }, [redoStack, pages, annotations, currentPageIndex])

  // Process File Loading (guards against concurrent load races, unmount leaks, and unrecovered encryption)
  const loadRequestIdRef = useRef(0)
  const isMountedRef = useRef(true)
  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const handleLoadFile = async (file: File, password?: string) => {
    const requestId = ++loadRequestIdRef.current
    setIsLoading(true)
    setErrorMessage(null)

    try {
      const previousDoc = loadedPdfRef.current
      const result = await loadPdfData(file, password)
      if (!isMountedRef.current || requestId !== loadRequestIdRef.current) {
        void destroyPdfDocSafely(result.pdfDoc, result.sourceDocs)
        return
      }
      if (previousDoc) {
        void destroyPdfDocSafely(previousDoc.pdfDoc, previousDoc.sourceDocs)
      }
      setLoadedPdf(result)
      setPages(result.pages)
      setCurrentPageIndex(0)
      setAnnotations([])
      setHistory([])
      setRedoStack([])
      setSelectedAnnotationId(null)
      setZoom(1.0)
      setDetectedTextItems([])
      setSecuritySettings(null)
      setMetadata(
        result.metadata || {
          title: '',
          author: '',
          subject: '',
          keywords: '',
          creator: '',
          producer: '',
        }
      )
      setStripMetadata(false)
      setWatermark(DEFAULT_WATERMARK)
      setPageNumbers(DEFAULT_PAGE_NUMBERS)
      setHeaderFooter(DEFAULT_HEADER_FOOTER)
      setFormValues(result.initialFormValues || {})
      setFlattenForms(false)
      setIsFormsPanelOpen(Boolean(result.formFields && result.formFields.length > 0))
      setIsPasswordPromptOpen(false)
      setPendingProtectedFile(null)
      setPasswordPromptError(null)
      showToast(
        result.documentInfo?.hasUnrecoverableEncryption ? 'info' : 'success',
        result.documentInfo?.hasUnrecoverableEncryption
          ? 'Encrypted PDF Opened (View / Rasterize Only)'
          : 'PDF Loaded Successfully',
        result.documentInfo?.hasUnrecoverableEncryption
          ? 'This cipher could not be losslessly decrypted; use Optimize & Export (Balanced/Strong) to save.'
          : `${result.pages.length} ${result.pages.length === 1 ? 'page' : 'pages'} loaded in local memory`
      )
    } catch (err: unknown) {
      if (!isMountedRef.current || requestId !== loadRequestIdRef.current) return
      console.error('[PDF ERROR] Failed to load PDF in handleLoadFile:', err)
      const errName = (err as { name?: string })?.name || ''
      const errMsg = (err as { message?: string })?.message || ''

      if (
        err instanceof PasswordRequiredError ||
        errName === 'PasswordException' ||
        errMsg.toLowerCase().includes('password')
      ) {
        setPendingProtectedFile(file)
        setPasswordPromptError(password ? 'Incorrect password. Please try again.' : null)
        setIsPasswordPromptOpen(true)
        setErrorMessage(null)
      } else if (
        errName === 'InvalidPDFException' ||
        errMsg.toLowerCase().includes('invalid pdf') ||
        errMsg.toLowerCase().includes('corrupted')
      ) {
        setErrorMessage(
          errMsg.includes('%PDF-')
            ? errMsg
            : 'Invalid PDF header (%PDF- signature missing) or corrupted document.'
        )
      } else {
        setErrorMessage(
          errMsg
            ? `Could not open PDF: ${errMsg}`
            : 'Unable to open this PDF document. Please check the file and try again.'
        )
      }
    } finally {
      if (isMountedRef.current && requestId === loadRequestIdRef.current) {
        setIsLoading(false)
      }
    }
  }

  const handleStartFromImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const bytes = await imagesToPdfBytes(files, { pageSize: 'a4', marginPt: 16 })
      const file = new File([bytes as unknown as BlobPart], 'images_document.pdf', { type: 'application/pdf' })
      await handleLoadFile(file)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to convert images to PDF.')
      setIsLoading(false)
    }
  }

  const handleUnlockAndLoad = async (password: string) => {
    if (!pendingProtectedFile) return
    setIsUnlocking(true)
    setPasswordPromptError(null)
    try {
      await handleLoadFile(pendingProtectedFile, password)
    } finally {
      setIsUnlocking(false)
    }
  }

  const handleSampleLoad = async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const { file } = await createSamplePdf()
      await handleLoadFile(file)
    } catch (err) {
      console.error('Failed to generate sample PDF:', err)
      setErrorMessage('Failed to generate sample PDF.')
      setIsLoading(false)
    }
  }

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      handleLoadFile(file)
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      handleLoadFile(file)
    }
  }

  // Render current page to canvas whenever relevant state changes
  useEffect(() => {
    if (!loadedPdf || pages.length === 0 || !canvasRef.current) return

    const currentPage = pages[currentPageIndex]
    if (!currentPage) return

    const currentTaskId = ++renderTaskRef.current
    queueMicrotask(() => {
      if (renderTaskRef.current === currentTaskId) {
        setIsRendering(true)
      }
    })

    const docToRender =
      (currentPage.sourceDocId && loadedPdf.sourceDocs?.[currentPage.sourceDocId]?.pdfDoc) ||
      loadedPdf.pdfDoc

    renderPdfPageToCanvas(
      docToRender,
      currentPage.originalIndex,
      currentPage.rotation,
      zoom,
      canvasRef.current,
      currentPage.isBlank,
      currentPage.width,
      currentPage.height,
      {
        crop: currentPage.crop,
        marginPt: currentPage.marginPt,
        targetPageSize: currentPage.targetPageSize,
      }
    )
      .then(() => {
        if (renderTaskRef.current === currentTaskId) {
          setIsRendering(false)
        }
      })
      .catch((err) => {
        console.error('Error rendering page to canvas:', err)
        if (renderTaskRef.current === currentTaskId) {
          setIsRendering(false)
        }
      })
  }, [loadedPdf, pages, currentPageIndex, zoom])

  // Extract text items from current page whenever document, page, or rotation changes
  useEffect(() => {
    if (!loadedPdf || pages.length === 0) return

    const page = pages[currentPageIndex]
    if (!page) return

    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        setIsExtractingText(true)
      }
    })

    const docToExtract =
      (page.sourceDocId && loadedPdf.sourceDocs?.[page.sourceDocId]?.pdfDoc) ||
      loadedPdf.pdfDoc

    extractPageTextItems(
      docToExtract,
      page.originalIndex,
      page.rotation,
      canvasRef.current,
      page.isBlank
    )
      .then((items) => {
        if (!cancelled) {
          setDetectedTextItems(items)
          setIsExtractingText(false)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to extract page text items:', err)
          setDetectedTextItems([])
          setIsExtractingText(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [loadedPdf, pages, currentPageIndex])

  // Page Operations
  const handleRotatePage = (index: number, degreesDelta: number = 90) => {
    const newPages = pages.map((p, i) =>
      i === index ? { ...p, rotation: ((p.rotation + degreesDelta) % 360 + 360) % 360 } : p
    )
    pushHistory(newPages, annotations)
    showToast('info', 'Page Rotated', `Page ${index + 1} rotated ${degreesDelta > 0 ? '90° CW' : '90° CCW'}`)
  }

  const handleDuplicatePage = (index: number) => {
    const targetPage = pages[index]
    const duplicatedPage: PDFPageItem = {
      ...targetPage,
      id: `page-dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    }
    const newPages = [...pages.slice(0, index + 1), duplicatedPage, ...pages.slice(index + 1)]
    const clonedAnns = annotations
      .filter((a) => a.pageIndex === index)
      .map((a) => ({
        ...a,
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageIndex: index + 1,
      }))
    const shiftedAnns = annotations.map((a) =>
      a.pageIndex > index ? { ...a, pageIndex: a.pageIndex + 1 } : a
    )
    pushHistory(newPages, [...shiftedAnns, ...clonedAnns])
    setCurrentPageIndex(index + 1)
    showToast('success', 'Page Duplicated', `Duplicate of page ${index + 1} created`)
  }

  const handleQuickAddBlankPage = () => {
    const newBlankPage: PDFPageItem = {
      id: `page-blank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalIndex: -1,
      rotation: 0,
      width: 595.28,
      height: 841.89,
      isBlank: true,
    }
    const insertIdx = currentPageIndex + 1
    const newPages = [...pages]
    newPages.splice(insertIdx, 0, newBlankPage)
    const newAnns = annotations.map((a) =>
      a.pageIndex >= insertIdx ? { ...a, pageIndex: a.pageIndex + 1 } : a
    )
    pushHistory(newPages, newAnns)
    setCurrentPageIndex(insertIdx)
    showToast('success', 'Blank Page Inserted', `Added after page ${currentPageIndex + 1}`)
  }

  const handleRegisterSourceDoc = (sourceDoc: SourcePdfDocument) => {
    setLoadedPdf((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        sourceDocs: {
          ...(prev.sourceDocs || {}),
          [sourceDoc.id]: sourceDoc,
        },
      }
    })
  }

  const executeDeletePageConfirmed = (index: number) => {
    if (pages.length <= 1) {
      showToast('error', 'Cannot Delete Page', 'At least 1 page must remain in the document.')
      setConfirmDialog(null)
      return
    }
    const newPages = pages.filter((_, i) => i !== index)
    const newAnns = annotations
      .filter((a) => a.pageIndex !== index)
      .map((a) => (a.pageIndex > index ? { ...a, pageIndex: a.pageIndex - 1 } : a))

    if (currentPageIndex >= newPages.length) {
      setCurrentPageIndex(newPages.length - 1)
    } else if (currentPageIndex === index && index > 0) {
      setCurrentPageIndex(index - 1)
    }

    pushHistory(newPages, newAnns)
    setConfirmDialog(null)
    showToast('info', 'Page Deleted', `Removed page ${index + 1}`)
  }

  const handleDeletePage = (index: number) => {
    if (pages.length <= 1) {
      showToast('error', 'Cannot Delete Page', 'At least 1 page must remain in the document.')
      return
    }
    setConfirmDialog({ kind: 'deletePage', pageIndex: index })
  }

  const handleReorderSidebarPage = (fromIdx: number, toIdx: number) => {
    setSidebarDragFromIdx(null)
    setSidebarDragOverIdx(null)
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= pages.length || toIdx >= pages.length) {
      return
    }
    const newPages = [...pages]
    const [moved] = newPages.splice(fromIdx, 1)
    newPages.splice(toIdx, 0, moved)

    const mapIdx = (oldIdx: number): number => {
      if (oldIdx === fromIdx) return toIdx
      if (fromIdx < toIdx && oldIdx > fromIdx && oldIdx <= toIdx) return oldIdx - 1
      if (fromIdx > toIdx && oldIdx >= toIdx && oldIdx < fromIdx) return oldIdx + 1
      return oldIdx
    }
    const newAnns = annotations.map((a) => ({ ...a, pageIndex: mapIdx(a.pageIndex) }))
    pushHistory(newPages, newAnns)
    if (currentPageIndex === fromIdx) {
      setCurrentPageIndex(toIdx)
    } else {
      setCurrentPageIndex(mapIdx(currentPageIndex))
    }
    showToast('info', 'Page Reordered', `Moved page ${fromIdx + 1} to position ${toIdx + 1}`)
  }

  const handleApplyPageGeometry = (
    scope: 'current' | 'all',
    crop?: PageCropMargins,
    marginPt?: number,
    targetPageSize?: { width: number; height: number; label?: string }
  ) => {
    const newPages = pages.map((p, idx) =>
      scope === 'all' || idx === currentPageIndex
        ? { ...p, crop, marginPt, targetPageSize }
        : p
    )
    pushHistory(newPages, annotations)
    showToast('success', 'Page Geometry Updated', scope === 'all' ? 'Applied to all pages' : `Applied to page ${currentPageIndex + 1}`)
  }

  const handleResetPageGeometry = (scope: 'current' | 'all') => {
    const newPages = pages.map((p, idx) =>
      scope === 'all' || idx === currentPageIndex
        ? { ...p, crop: undefined, marginPt: undefined, targetPageSize: undefined }
        : p
    )
    pushHistory(newPages, annotations)
    showToast('info', 'Geometry Reset', scope === 'all' ? 'Reset all pages' : `Reset page ${currentPageIndex + 1}`)
  }

  const handleAppendImagePages = async (files: File[], pageSize: 'fit' | 'a4' | 'letter', marginPt: number) => {
    const bytes = await imagesToPdfBytes(files, { pageSize, marginPt })
    const pdfFile = new File([bytes as unknown as BlobPart], 'appended_images.pdf', { type: 'application/pdf' })
    const result = await loadPdfData(pdfFile)
    const docId = `doc-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    handleRegisterSourceDoc({
      id: docId,
      name: pdfFile.name,
      pdfDoc: result.pdfDoc,
      arrayBuffer: result.arrayBuffer,
    })
    const added: PDFPageItem[] = result.pages.map((p, idx) => ({
      id: `page-img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      originalIndex: idx,
      rotation: 0,
      width: p.width,
      height: p.height,
      sourceDocId: docId,
    }))
    pushHistory([...pages, ...added], annotations)
    setCurrentPageIndex(pages.length)
    showToast('success', 'Image Pages Added', `Appended ${added.length} page(s) to document`)
  }

  const handleMovePage = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= pages.length) return

    const newPages = [...pages]
    const temp = newPages[index]
    newPages[index] = newPages[targetIndex]
    newPages[targetIndex] = temp

    const newAnns = annotations.map((a) => {
      if (a.pageIndex === index) return { ...a, pageIndex: targetIndex }
      if (a.pageIndex === targetIndex) return { ...a, pageIndex: index }
      return a
    })

    if (currentPageIndex === index) {
      setCurrentPageIndex(targetIndex)
    } else if (currentPageIndex === targetIndex) {
      setCurrentPageIndex(index)
    }

    pushHistory(newPages, newAnns)
    showToast('info', 'Page Reordered', `Moved page ${index + 1} ${direction}`)
  }

  // Annotation handlers
  const handleAddAnnotation = (ann: Annotation) => {
    pushHistory(pages, [...annotations, ann])
    setSelectedAnnotationId(ann.id)
  }

  const handleUpdateAnnotation = (updated: Annotation) => {
    pushHistory(
      pages,
      annotations.map((a) => (a.id === updated.id ? updated : a))
    )
  }

  const handleDeleteAnnotation = useCallback(
    (id: string) => {
      pushHistory(
        pages,
        annotations.filter((a) => a.id !== id)
      )
      if (selectedAnnotationId === id) setSelectedAnnotationId(null)
    },
    [pages, annotations, selectedAnnotationId, pushHistory]
  )

  const handleBatchAddAnnotations = (newAnns: Annotation[]) => {
    if (newAnns.length === 0) return
    pushHistory(pages, [...annotations, ...newAnns])
  }

  // Comprehensive Productivity Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 1. Search (Ctrl+F / Cmd+F)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
        if (loadedPdf) {
          e.preventDefault()
          setFindReplaceTab('find')
          setIsFindReplaceOpen(true)
          setFindReplaceFocusNonce((n) => n + 1)
        }
        return
      }

      // 2. Find & Replace (Ctrl+H / Cmd+H)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'h' || e.key === 'H')) {
        if (loadedPdf) {
          e.preventDefault()
          setFindReplaceTab('replace')
          setIsFindReplaceOpen(true)
          setFindReplaceFocusNonce((n) => n + 1)
        }
        return
      }

      // If user is actively typing in an input, textarea or contenteditable element, do not hijack other keys
      if (isTypingInInput(e)) {
        return
      }

      // 3. Undo (Ctrl+Z / Cmd+Z) & Redo (Ctrl+Y / Ctrl+Shift+Z / Cmd+Shift+Z)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault()
        if (e.shiftKey) {
          handleRedo()
        } else {
          handleUndo()
        }
        return
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault()
        handleRedo()
        return
      }

      // 4. Zoom shortcuts: Ctrl + '+' / '=' (Zoom in), Ctrl + '-' (Zoom out), Ctrl + '0' (Reset zoom)
      if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=')) {
        e.preventDefault()
        setZoom((z) => Math.min(3.0, +(z + 0.1).toFixed(2)))
        return
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === '-' || e.key === '_')) {
        e.preventDefault()
        setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(2)))
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault()
        setZoom(1.0)
        return
      }

      // 5. Escape: Dismiss selection, revert tool, exit fullscreen, or close modals
      if (e.key === 'Escape') {
        if (confirmDialog) {
          setConfirmDialog(null)
          return
        }
        if (isOptimizeOpen) {
          setIsOptimizeOpen(false)
          return
        }
        if (isPageToolsOpen) {
          setIsPageToolsOpen(false)
          return
        }
        if (isFindReplaceOpen) {
          setIsFindReplaceOpen(false)
          setHighlightedMatchId(null)
          return
        }
        if (isSecurityModalOpen) {
          setIsSecurityModalOpen(false)
          return
        }
        if (isSignatureModalOpen) {
          setIsSignatureModalOpen(false)
          return
        }
        if (isPageOrganizerOpen) {
          setIsPageOrganizerOpen(false)
          return
        }
        if (selectedAnnotationId) {
          setSelectedAnnotationId(null)
          return
        }
        if (activeTool !== 'select') {
          setActiveTool('select')
          return
        }
        if (isFullscreen) {
          setIsFullscreen(false)
          return
        }
        return
      }

      if (e.key === 'F11') {
        e.preventDefault()
        toggleFullscreen()
        return
      }

      // 6. Delete / Backspace: Delete selected element (if no modal is open)
      const isAnyModalOpen =
        isFindReplaceOpen ||
        isSignatureModalOpen ||
        isPageOrganizerOpen ||
        isSecurityModalOpen ||
        isPasswordPromptOpen ||
        isPageToolsOpen ||
        isOptimizeOpen ||
        Boolean(confirmDialog)

      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedAnnotationId &&
        !isAnyModalOpen
      ) {
        e.preventDefault()
        handleDeleteAnnotation(selectedAnnotationId)
        return
      }

      // 7. Navigation: Page navigation & single-key tools (when no modal is open & no modifier keys)
      if (!isAnyModalOpen && pages.length > 0 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (e.key === 'PageDown' || e.key === 'ArrowRight') {
          if (currentPageIndex < pages.length - 1) {
            e.preventDefault()
            setCurrentPageIndex((i) => Math.min(pages.length - 1, i + 1))
          }
          return
        }
        if (e.key === 'PageUp' || e.key === 'ArrowLeft') {
          if (currentPageIndex > 0) {
            e.preventDefault()
            setCurrentPageIndex((i) => Math.max(0, i - 1))
          }
          return
        }
        if (e.key === 'Home') {
          e.preventDefault()
          setCurrentPageIndex(0)
          return
        }
        if (e.key === 'End') {
          e.preventDefault()
          setCurrentPageIndex(pages.length - 1)
          return
        }

        // Quick Tool Switchers
        if (e.key === 'v' || e.key === 'V') {
          setActiveTool('select')
          return
        }
        if (e.key === 't' || e.key === 'T') {
          setActiveTool('text')
          return
        }
        if (e.key === 'd' || e.key === 'D') {
          setActiveTool('draw')
          return
        }
        if (e.key === 'e' || e.key === 'E') {
          setActiveTool('editText')
          return
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    loadedPdf,
    pages.length,
    currentPageIndex,
    activeTool,
    selectedAnnotationId,
    isFindReplaceOpen,
    isSecurityModalOpen,
    isSignatureModalOpen,
    isPageOrganizerOpen,
    isPasswordPromptOpen,
    isPageToolsOpen,
    isOptimizeOpen,
    confirmDialog,
    isFullscreen,
    toggleFullscreen,
    handleUndo,
    handleRedo,
    handleDeleteAnnotation,
  ])

  // Export Trigger
  const handleExport = async () => {
    if (!loadedPdf) return
    setIsExporting(true)
    setExportProgress(5)
    setExportStageText('Preparing export...')
    try {
      await exportEditedPdf(
        loadedPdf.arrayBuffer,
        pages,
        annotations,
        loadedPdf.fileName,
        loadedPdf.sourceDocs,
        true,
        securitySettings,
        {
          formValues,
          flattenForms,
          metadata,
          stripMetadata,
          watermark,
          pageNumbers,
          headerFooter,
          onProgress: (pct, msg) => {
            setExportProgress(pct)
            setExportStageText(msg)
          },
        }
      )
      showToast('success', 'PDF Export Complete', 'Downloaded edited document successfully')
    } catch (err) {
      console.error('Export failed:', err)
      const errTxt = err instanceof Error ? err.message : 'Unknown error'
      setErrorMessage(`Failed to export edited PDF: ${errTxt}`)
      showToast('error', 'Export Failed', errTxt)
    } finally {
      setIsExporting(false)
      setExportProgress(0)
      setExportStageText('')
    }
  }

  const executeCloseDocument = () => {
    if (loadedPdfRef.current) {
      void destroyPdfDocSafely(loadedPdfRef.current.pdfDoc, loadedPdfRef.current.sourceDocs)
    }
    showToast('info', 'Document Closed', 'Workspace reset')
    setLoadedPdf(null)
    setPages([])
    setAnnotations([])
    setHistory([])
    setRedoStack([])
    setSelectedAnnotationId(null)
    setDetectedTextItems([])
    setErrorMessage(null)
    setIsFindReplaceOpen(false)
    setHighlightedMatchId(null)
    setIsSignatureModalOpen(false)
    setIsPageOrganizerOpen(false)
    setIsPageToolsOpen(false)
    setIsOptimizeOpen(false)
    setIsFormsPanelOpen(false)
    setSecuritySettings(null)
    setIsSecurityModalOpen(false)
    setIsPasswordPromptOpen(false)
    setPendingProtectedFile(null)
    setPasswordPromptError(null)
    setConfirmDialog(null)
  }

  const handleResetDocument = () => {
    setConfirmDialog({ kind: 'closeDoc' })
  }

  const handleImageFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    const check = await validateRasterImageFile(file)
    if (!check.valid) {
      showToast('error', 'Unsupported Image', check.error)
      return
    }

    const reader = new FileReader()
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string
      if (!dataUrl) return

      const img = new window.Image()
      img.onload = () => {
        const naturalW = img.naturalWidth || 400
        const naturalH = img.naturalHeight || 300
        const aspect = naturalW / naturalH

        // Default width: 35% of page width, calculate height maintaining aspect
        const pageAspect = effectivePageWidth / effectivePageHeight
        const normWidth = 0.35
        const normHeight = Math.max(0.04, Math.min(0.8, (normWidth / aspect) * pageAspect))

        const newAnn: Annotation = {
          id: `ann-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          pageIndex: currentPageIndex,
          type: 'image',
          x: Math.max(0.02, Math.min(1 - normWidth, (1 - normWidth) / 2)),
          y: Math.max(0.02, Math.min(1 - normHeight, (1 - normHeight) / 3)),
          width: normWidth,
          height: normHeight,
          imageUrl: dataUrl,
          originalImageUrl: dataUrl,
          rotation: 0,
        }

        handleAddAnnotation(newAnn)
        setActiveTool('select')
        setSelectedAnnotationId(newAnn.id)
      }
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  }

  const handleInsertSignature = (dataUrl: string, aspectRatio: number) => {
    const pageAspect = effectivePageWidth / effectivePageHeight
    const normWidth = 0.28
    const normHeight = Math.max(0.04, Math.min(0.5, (normWidth / (aspectRatio || 2.5)) * pageAspect))

    const newAnn: Annotation = {
      id: `sig-ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pageIndex: currentPageIndex,
      type: 'signature',
      isSignature: true,
      x: Math.max(0.02, Math.min(1 - normWidth, (1 - normWidth) / 2)),
      y: Math.max(0.02, Math.min(1 - normHeight, 0.72)),
      width: normWidth,
      height: normHeight,
      imageUrl: dataUrl,
      originalImageUrl: dataUrl,
      rotation: 0,
    }

    handleAddAnnotation(newAnn)
    setActiveTool('select')
    setSelectedAnnotationId(newAnn.id)
  }

  const currentPage = pages[currentPageIndex]
  const isRotatedSideways = Boolean(currentPage && currentPage.rotation % 180 !== 0)
  const rawBaseW = currentPage
    ? isRotatedSideways
      ? currentPage.height
      : currentPage.width
    : 595
  const rawBaseH = currentPage
    ? isRotatedSideways
      ? currentPage.width
      : currentPage.height
    : 842

  const cropLeft = currentPage?.crop ? Math.max(0, Math.min(0.45, currentPage.crop.left)) : 0
  const cropRight = currentPage?.crop ? Math.max(0, Math.min(0.45, currentPage.crop.right)) : 0
  const cropTop = currentPage?.crop ? Math.max(0, Math.min(0.45, currentPage.crop.top)) : 0
  const cropBottom = currentPage?.crop ? Math.max(0, Math.min(0.45, currentPage.crop.bottom)) : 0

  const effectivePageWidth = currentPage?.targetPageSize
    ? currentPage.targetPageSize.width
    : rawBaseW * (1 - cropLeft - cropRight) + (currentPage?.marginPt || 0) * 2
  const effectivePageHeight = currentPage?.targetPageSize
    ? currentPage.targetPageSize.height
    : rawBaseH * (1 - cropTop - cropBottom) + (currentPage?.marginPt || 0) * 2

  const handleFitZoom = useCallback(
    (mode: 'width' | 'page') => {
      if (!viewportRef.current) return
      const rect = viewportRef.current.getBoundingClientRect()
      const nextZoom = computeFitZoom(mode, rect.width, rect.height, effectivePageWidth, effectivePageHeight)
      setZoom(nextZoom)
    },
    [effectivePageWidth, effectivePageHeight]
  )

  // Live WYSIWYG overlay canvas for Watermarks, Page Numbers, and Headers/Footers
  useEffect(() => {
    const overlayCanvas = docOverlayCanvasRef.current
    if (!overlayCanvas || !loadedPdf || pages.length === 0) return
    const dpr = window.devicePixelRatio || 1
    const logicalW = effectivePageWidth * zoom
    const logicalH = effectivePageHeight * zoom
    overlayCanvas.width = Math.max(1, Math.floor(logicalW * dpr))
    overlayCanvas.height = Math.max(1, Math.floor(logicalH * dpr))
    overlayCanvas.style.width = `${Math.floor(logicalW)}px`
    overlayCanvas.style.height = `${Math.floor(logicalH)}px`
    const ctx = overlayCanvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0)
    ctx.clearRect(0, 0, effectivePageWidth, effectivePageHeight)
    drawDocumentOverlaysToCanvas(
      ctx,
      effectivePageWidth,
      effectivePageHeight,
      currentPageIndex,
      pages.length,
      watermark,
      pageNumbers,
      headerFooter
    )
  }, [
    loadedPdf,
    pages.length,
    currentPageIndex,
    effectivePageWidth,
    effectivePageHeight,
    zoom,
    watermark,
    pageNumbers,
    headerFooter,
  ])

  // 1. EMPTY / UPLOAD STATE
  if (!loadedPdf) {
    return (
      <div className="relative space-y-6">
        {/* Ambient Decorative Background Glow */}
        <div aria-hidden="true" className="pointer-events-none absolute -top-12 -left-12 -z-10 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl animate-blob-1 dark:bg-blue-600/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-12 -right-12 -z-10 h-72 w-72 rounded-full bg-indigo-500/10 blur-3xl animate-blob-2 dark:bg-indigo-600/10" />

        {/* Privacy Highlight Badge */}
        <div className="flex items-center gap-3 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 shadow-2xs backdrop-blur-xs animate-fade-in-up">
          <ShieldCheck className="h-6 w-6 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div className="text-sm">
            <span className="font-bold">100% Client-Side Privacy: </span>
            Your PDF is processed entirely within your local browser memory. Files are never uploaded to any server or external cloud.
          </div>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-center gap-3 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 animate-fade-in"
          >
            <AlertCircle className="h-5 w-5 flex-shrink-0 text-rose-500" />
            <div className="text-sm font-medium">{errorMessage}</div>
          </div>
        )}

        {/* Upload Drop Zone Card */}
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragOver(true)
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`relative flex flex-col items-center justify-center p-8 sm:p-14 border-2 border-dashed rounded-2xl transition-all duration-300 text-center ${
            isDragOver
              ? 'border-blue-600 bg-blue-50/70 dark:border-[#00DFFF] dark:bg-[#11182D] scale-[1.01] shadow-xl shadow-blue-500/10'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1020] hover:border-blue-500/70 dark:hover:border-[#00DFFF]/60 shadow-sm hover:shadow-md'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleFileInputChange}
            className="hidden"
            id="pdf-upload-input"
          />

          <div className="relative mb-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-xl shadow-blue-500/30 transition-transform duration-300 hover:scale-105">
              {isLoading ? (
                <Loader2 className="h-8 w-8 sm:h-10 sm:w-10 animate-spin" />
              ) : (
                <Upload className="h-8 w-8 sm:h-10 sm:w-10" />
              )}
            </div>
            {/* Subtle Pulsing Ring */}
            <div className="absolute inset-0 rounded-2xl bg-blue-500/20 animate-subtle-pulse -z-10" />
          </div>

          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mb-2">
            Upload PDF Document
          </h2>
          <p className="text-slate-600 dark:text-slate-400 max-w-md text-sm sm:text-base mb-6">
            Drag and drop your PDF here, browse your device, or test immediately with our pre-built sample document.
          </p>

          <input
            ref={startImagesInputRef}
            type="file"
            multiple
            accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
            onChange={handleStartFromImages}
            className="hidden"
          />

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-xs sm:max-w-none justify-center flex-wrap">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-semibold text-sm shadow-md shadow-blue-600/25 transition-all cursor-pointer disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              <span>Browse PDF File</span>
            </button>

            <button
              type="button"
              onClick={() => startImagesInputRef.current?.click()}
              disabled={isLoading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 font-semibold text-sm transition-all cursor-pointer disabled:opacity-50"
            >
              <ImagePlus className="h-4 w-4" />
              <span>Images to PDF</span>
            </button>

            <button
              type="button"
              onClick={handleSampleLoad}
              disabled={isLoading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#11182D] dark:hover:bg-[#1B2748] text-slate-800 dark:text-slate-200 active:scale-95 font-semibold text-sm transition-all cursor-pointer disabled:opacity-50 border border-slate-200 dark:border-slate-700 shadow-2xs"
            >
              <Sparkles className="h-4 w-4 text-amber-500" />
              <span>Try with Sample PDF</span>
            </button>
          </div>

          <div className="mt-6 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Supports standard PDF documents (.pdf) up to 100MB</span>
            <span>•</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">Zero Uploads</span>
          </div>
        </div>

        {/* Feature Highlights Grid (6 Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/70 dark:bg-[#0B1020]/60 shadow-2xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
            <div className="font-semibold text-slate-900 dark:text-white mb-1.5 flex items-center gap-2">
              <ScanText className="h-4 w-4 text-amber-500" />
              <span>Edit PDF Text</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Detect original text snippets and redact or replace existing wording with crisp vector typography.
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/70 dark:bg-[#0B1020]/60 shadow-2xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
            <div className="font-semibold text-slate-900 dark:text-white mb-1.5 flex items-center gap-2">
              <Type className="h-4 w-4 text-blue-500" />
              <span>Markup & Annotations</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Add freehand pen notes, highlighters, underlines, strikethroughs, shapes, sticky notes, and images.
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/70 dark:bg-[#0B1020]/60 shadow-2xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
            <div className="font-semibold text-slate-900 dark:text-white mb-1.5 flex items-center gap-2">
              <PenTool className="h-4 w-4 text-indigo-500" />
              <span>Digital Signatures</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Draw handwritten signatures, type with calligraphy script fonts, or upload signature images for reuse.
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/70 dark:bg-[#0B1020]/60 shadow-2xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
            <div className="font-semibold text-slate-900 dark:text-white mb-1.5 flex items-center gap-2">
              <LayoutGrid className="h-4 w-4 text-purple-500" />
              <span>Page Organizer</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Rotate, reorder, duplicate, split, merge external files, extract pages, and add blank pages in memory.
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/70 dark:bg-[#0B1020]/60 shadow-2xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
            <div className="font-semibold text-slate-900 dark:text-white mb-1.5 flex items-center gap-2">
              <Lock className="h-4 w-4 text-emerald-500" />
              <span>PDF Security & Encryption</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Set AES-256 passwords to protect sensitive documents with printing, copying, and modification permissions.
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/70 dark:bg-[#0B1020]/60 shadow-2xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
            <div className="font-semibold text-slate-900 dark:text-white mb-1.5 flex items-center gap-2">
              <Download className="h-4 w-4 text-blue-500" />
              <span>Lossless Local Export</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Export high-resolution edited PDFs locally directly in your browser without watermarks or penalties.
            </p>
          </div>
        </div>

        {/* Password Prompt Modal for Protected PDFs */}
        {isPasswordPromptOpen && pendingProtectedFile && (
          <PasswordPromptModal
            isOpen={isPasswordPromptOpen}
            fileName={pendingProtectedFile.name}
            errorMessage={passwordPromptError}
            isLoading={isUnlocking}
            onSubmit={handleUnlockAndLoad}
            onCancel={() => {
              setIsPasswordPromptOpen(false)
              setPendingProtectedFile(null)
              setPasswordPromptError(null)
            }}
          />
        )}

        {/* Toast Notification Container */}
        {toasts.length > 0 && (
          <ModalPortal>
          <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl shadow-xl border backdrop-blur-md transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 ${
                  toast.type === 'success'
                    ? 'bg-white/95 dark:bg-[#0B1020]/95 border-emerald-500/30 text-slate-900 dark:text-white ring-1 ring-emerald-500/20'
                    : toast.type === 'error'
                    ? 'bg-white/95 dark:bg-[#0B1020]/95 border-rose-500/30 text-slate-900 dark:text-white ring-1 ring-rose-500/20'
                    : 'bg-white/95 dark:bg-[#0B1020]/95 border-blue-500/30 text-slate-900 dark:text-white ring-1 ring-blue-500/20'
                }`}
              >
                <div className="mt-0.5 flex-shrink-0">
                  {toast.type === 'success' && <CheckCircle2 className="h-5 w-5 text-emerald-500" />}
                  {toast.type === 'error' && <AlertCircle className="h-5 w-5 text-rose-500" />}
                  {toast.type === 'info' && <Info className="h-5 w-5 text-blue-500" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold leading-snug">{toast.message}</div>
                  {toast.subMessage && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {toast.subMessage}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeToast(toast.id)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          </ModalPortal>
        )}
      </div>
    )
  }

  // 2. ACTIVE EDITOR STATE
  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-slate-100 dark:bg-[#050814] text-slate-900 dark:text-white overflow-hidden animate-in fade-in duration-200"
          : "flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1020]/95 shadow-xl overflow-hidden transition-all duration-300"
      }
    >
      {/* Hidden Image File Upload Input */}
      <input
        ref={imageFileInputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
        onChange={handleImageFileInputChange}
        className="hidden"
      />

      {/* Top Application Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#050814]/70 backdrop-blur-md">
        {/* Document Info & Sidebar Toggle */}
        <div className="flex items-center gap-2.5 min-w-0">
          <Tooltip content={isSidebarOpen ? 'Hide Pages Panel' : 'Show Pages Panel'}>
            <button
              type="button"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              className="p-2 rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#16203B] transition-colors cursor-pointer"
            >
              {isSidebarOpen ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}
            </button>
          </Tooltip>

          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex-shrink-0">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-[120px] sm:max-w-xs md:max-w-sm">
                  {loadedPdf.fileName}
                </span>
                {securitySettings?.enabled && (
                  <span
                    title={`Protected with ${securitySettings.algorithm} encryption`}
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                  >
                    <Lock className="h-2.5 w-2.5" />
                    <span>Protected</span>
                  </span>
                )}
                {isFullscreen && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20">
                    Zen Mode
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {formatFileSize(loadedPdf.fileSize)} • {pages.length} {pages.length === 1 ? 'page' : 'pages'}
              </div>
            </div>
          </div>
        </div>

        {/* Global Controls: Undo, Redo, Zoom, Fullscreen, Export, Close */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Undo / Redo Pill */}
          <div className="flex items-center border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0B1020] p-0.5 shadow-2xs">
            <Tooltip content="Undo" shortcut="Ctrl+Z">
              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0}
                className="p-1.5 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <Undo2 className="h-4 w-4" />
              </button>
            </Tooltip>
            <Tooltip content="Redo" shortcut="Ctrl+Y">
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="p-1.5 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <Redo2 className="h-4 w-4" />
              </button>
            </Tooltip>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0B1020] p-0.5 shadow-2xs">
            <Tooltip content="Zoom Out" shortcut="Ctrl+-">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] transition-colors"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
            </Tooltip>
            <span className="text-xs font-semibold px-2 text-slate-700 dark:text-slate-300 min-w-[44px] text-center select-none">
              {Math.round(zoom * 100)}%
            </span>
            <Tooltip content="Zoom In" shortcut="Ctrl++">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] transition-colors"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </Tooltip>
            <Tooltip content="Fit Width">
              <button
                type="button"
                onClick={() => handleFitZoom('width')}
                className="px-1.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] transition-colors border-l border-slate-200 dark:border-slate-800 cursor-pointer"
              >
                Fit W
              </button>
            </Tooltip>
            <Tooltip content="Fit Page">
              <button
                type="button"
                onClick={() => handleFitZoom('page')}
                className="px-1.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] transition-colors border-l border-slate-200 dark:border-slate-800 cursor-pointer"
              >
                Fit Pg
              </button>
            </Tooltip>
            <Tooltip content="Reset to 100%" shortcut="Ctrl+0">
              <button
                type="button"
                onClick={() => setZoom(1.0)}
                className="p-1.5 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] transition-colors border-l border-slate-200 dark:border-slate-800"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          </div>

          {/* Compress & Convert Studio */}
          <Tooltip content="Compress PDF, PDF to Images, Images to PDF">
            <button
              type="button"
              onClick={() => {
                setOptimizeTab('compress')
                setIsOptimizeOpen(true)
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-xs transition-all cursor-pointer"
            >
              <Gauge className="h-4 w-4" />
              <span className="hidden sm:inline">Optimize / Convert</span>
            </button>
          </Tooltip>

          {/* Fullscreen Toggle */}
          <Tooltip content={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen / Zen Mode'} shortcut="F11 / Esc">
            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1020] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] transition-colors shadow-2xs cursor-pointer"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          </Tooltip>

          {/* Download PDF Button */}
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-semibold text-xs sm:text-sm shadow-md shadow-blue-600/25 transition-all cursor-pointer disabled:opacity-50"
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{isExporting ? 'Exporting...' : 'Download PDF'}</span>
          </button>

          {/* Close Document */}
          <Tooltip content="Close PDF">
            <button
              type="button"
              onClick={handleResetDocument}
              className="p-2 rounded-xl text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Primary Editing Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1020] text-xs sm:text-sm">
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 w-full">
          {/* Select Mode */}
          <Tooltip content="Select & Move Tool" shortcut="v">
            <button
              type="button"
              onClick={() => setActiveTool('select')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'select'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <MousePointer className="h-4 w-4" />
              <span className="hidden sm:inline">Select</span>
            </button>
          </Tooltip>

          <div className="h-5 w-px bg-slate-200 dark:bg-[#11182D] mx-0.5" />

          {/* Edit PDF Text */}
          <Tooltip content="Edit Existing PDF Text" shortcut="e">
            <button
              type="button"
              onClick={() => setActiveTool('editText')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                activeTool === 'editText'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-amber-700 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20'
              }`}
            >
              {isExtractingText ? (
                <Loader2 className="h-4 w-4 animate-spin text-amber-600 dark:text-amber-400" />
              ) : (
                <ScanText className="h-4 w-4" />
              )}
              <span className="font-semibold">Edit PDF Text</span>
              {detectedTextItems.length > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    activeTool === 'editText'
                      ? 'bg-amber-700 text-white'
                      : 'bg-amber-200 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  {detectedTextItems.length}
                </span>
              )}
            </button>
          </Tooltip>

          {/* Search Text */}
          <Tooltip content="Search in Document" shortcut="Ctrl+F">
            <button
              type="button"
              onClick={() => {
                setFindReplaceTab('find')
                setIsFindReplaceOpen(true)
                setFindReplaceFocusNonce((n) => n + 1)
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                isFindReplaceOpen && findReplaceTab === 'find'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-purple-700 dark:text-purple-400 bg-purple-500/10 hover:bg-purple-500/20'
              }`}
            >
              <Search className="h-4 w-4" />
              <span className="font-semibold text-xs sm:text-sm">Search</span>
            </button>
          </Tooltip>

          {/* Find & Replace */}
          <Tooltip content="Find & Replace" shortcut="Ctrl+H">
            <button
              type="button"
              onClick={() => {
                setFindReplaceTab('replace')
                setIsFindReplaceOpen(true)
                setFindReplaceFocusNonce((n) => n + 1)
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                isFindReplaceOpen && findReplaceTab === 'replace'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <Replace className="h-4 w-4" />
              <span className="font-semibold text-xs sm:text-sm">Replace</span>
            </button>
          </Tooltip>

          <div className="h-5 w-px bg-slate-200 dark:bg-[#11182D] mx-0.5" />

          {/* Text Tool */}
          <Tooltip content="Add Free Text" shortcut="t">
            <button
              type="button"
              onClick={() => setActiveTool('text')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'text'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <Type className="h-4 w-4" />
              <span className="hidden sm:inline">Text</span>
            </button>
          </Tooltip>

          {/* Text Box */}
          <Tooltip content="Add Boxed Text">
            <button
              type="button"
              onClick={() => setActiveTool('textbox')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'textbox'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <Type className="h-4 w-4 border border-current rounded-xs px-0.5" />
              <span className="hidden sm:inline">Box</span>
            </button>
          </Tooltip>

          {/* Sticky Note */}
          <Tooltip content="Add Sticky Note">
            <button
              type="button"
              onClick={() => setActiveTool('stickyNote')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'stickyNote'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-amber-700 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20'
              }`}
            >
              <StickyNote className="h-4 w-4 text-amber-500" />
              <span className="hidden sm:inline font-semibold">Note</span>
            </button>
          </Tooltip>

          <div className="h-5 w-px bg-slate-200 dark:bg-[#11182D] mx-0.5" />

          {/* Freehand Pen */}
          <Tooltip content="Freehand Pen" shortcut="d">
            <button
              type="button"
              onClick={() => setActiveTool('draw')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'draw'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <Pencil className="h-4 w-4" />
              <span className="hidden sm:inline">Pen</span>
            </button>
          </Tooltip>

          {/* Highlighter */}
          <Tooltip content="Highlighter">
            <button
              type="button"
              onClick={() => setActiveTool('highlight')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'highlight'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <Highlighter className="h-4 w-4" />
              <span className="hidden sm:inline">Highlight</span>
            </button>
          </Tooltip>

          {/* Underline */}
          <Tooltip content="Underline">
            <button
              type="button"
              onClick={() => setActiveTool('underline')}
              className={`p-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'underline'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <UnderlineIcon className="h-4 w-4" />
            </button>
          </Tooltip>

          {/* Strikethrough */}
          <Tooltip content="Strikethrough">
            <button
              type="button"
              onClick={() => setActiveTool('strikethrough')}
              className={`p-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'strikethrough'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <StrikethroughIcon className="h-4 w-4" />
            </button>
          </Tooltip>

          <div className="h-5 w-px bg-slate-200 dark:bg-[#11182D] mx-0.5" />

          {/* Shapes */}
          <Tooltip content="Rectangle">
            <button
              type="button"
              onClick={() => setActiveTool('rectangle')}
              className={`p-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'rectangle'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <Square className="h-4 w-4" />
            </button>
          </Tooltip>

          <Tooltip content="Circle">
            <button
              type="button"
              onClick={() => setActiveTool('circle')}
              className={`p-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'circle'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <Circle className="h-4 w-4" />
            </button>
          </Tooltip>

          <Tooltip content="Straight Line">
            <button
              type="button"
              onClick={() => setActiveTool('line')}
              className={`p-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'line'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <Minus className="h-4 w-4" />
            </button>
          </Tooltip>

          <Tooltip content="Arrow">
            <button
              type="button"
              onClick={() => setActiveTool('arrow')}
              className={`p-1.5 rounded-lg font-medium transition-all ${
                activeTool === 'arrow'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </Tooltip>

          <div className="h-5 w-px bg-slate-200 dark:bg-[#11182D] mx-0.5" />

          {/* Media & Sign */}
          <Tooltip content="Insert Image">
            <button
              type="button"
              onClick={() => imageFileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] cursor-pointer"
            >
              <ImageIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden sm:inline">Image</span>
            </button>
          </Tooltip>

          <Tooltip content="Digital Signature">
            <button
              type="button"
              onClick={() => setIsSignatureModalOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all text-indigo-700 dark:text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 cursor-pointer"
            >
              <PenTool className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span className="font-semibold">Sign</span>
            </button>
          </Tooltip>

          <Tooltip content="Insert Rubber Stamp">
            <button
              type="button"
              onClick={() => setActiveTool('stamp')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                activeTool === 'stamp'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-rose-700 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20'
              }`}
            >
              <Stamp className="h-4 w-4" />
              <span className="hidden sm:inline font-semibold">Stamp</span>
            </button>
          </Tooltip>

          <div className="h-5 w-px bg-slate-200 dark:bg-[#11182D] mx-0.5" />

          {/* Document Tools */}
          <Tooltip content="Page Organizer & Split/Merge">
            <button
              type="button"
              onClick={() => setIsPageOrganizerOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] cursor-pointer"
            >
              <LayoutGrid className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span className="hidden md:inline font-medium">Pages</span>
            </button>
          </Tooltip>

          <Tooltip content="Interactive PDF Form Fields">
            <button
              type="button"
              onClick={() => setIsFormsPanelOpen((prev) => !prev)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                isFormsPanelOpen
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <FileCheck2 className="h-4 w-4" />
              <span className="hidden md:inline font-medium">Forms</span>
              {(loadedPdf.formFields?.length || 0) > 0 && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-blue-500/20">
                  {loadedPdf.formFields?.length}
                </span>
              )}
            </button>
          </Tooltip>

          <Tooltip content="Page Numbers, Headers & Crop">
            <button
              type="button"
              onClick={() => {
                setPageToolsTab('numbers')
                setIsPageToolsOpen(true)
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                pageNumbers.enabled || headerFooter.enabled
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              <Hash className="h-4 w-4" />
              <span className="hidden md:inline font-medium">Utilities</span>
            </button>
          </Tooltip>

          <Tooltip content="Security, Watermark & Metadata">
            <button
              type="button"
              onClick={() => {
                setSecurityInitialTab('security')
                setIsSecurityModalOpen(true)
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                securitySettings?.enabled || watermark.enabled
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]'
              }`}
            >
              {securitySettings?.enabled ? (
                <ShieldCheck className="h-4 w-4 text-white" />
              ) : (
                <Lock className="h-4 w-4 text-slate-600 dark:text-slate-400" />
              )}
              <span className="hidden md:inline font-medium">Protect</span>
              {(securitySettings?.enabled || watermark.enabled) && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-emerald-700 text-white">
                  ON
                </span>
              )}
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Tool Options Context Sub-Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#050814]/40 text-xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Color Palette */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 dark:text-slate-400 text-[11px] font-medium hidden sm:inline">Color:</span>
            <div className="flex items-center gap-1">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => {
                    setSelectedColor(c.value)
                    if (selectedAnnotationId) {
                      const target = annotations.find((a) => a.id === selectedAnnotationId)
                      if (target) {
                        handleUpdateAnnotation({
                          ...target,
                          color: c.value,
                          strokeColor: c.value,
                        })
                      }
                    }
                  }}
                  title={c.name}
                  className={`w-5 h-5 rounded-full border transition-all cursor-pointer ${
                    selectedColor === c.value
                      ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900 scale-110 shadow-xs'
                      : 'border-slate-300 dark:border-slate-700 hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          </div>

          <div className="h-4 w-px bg-slate-200 dark:bg-[#11182D]" />

          {/* Font Family, Size, Styles & Alignment (for text / textbox or selected text) */}
          {(activeTool === 'text' || activeTool === 'textbox') && (
            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              <select
                value={textFontFamily}
                onChange={(e) => {
                  const val = e.target.value
                  setTextFontFamily(val)
                  const isMono = /mono|courier/i.test(val)
                  const isSer = !isMono && /serif|times/i.test(val)
                  if (selectedAnnotationId) {
                    const target = annotations.find((a) => a.id === selectedAnnotationId)
                    if (target) {
                      handleUpdateAnnotation({
                        ...target,
                        fontFamily: val,
                        isMonospace: isMono,
                        isSerif: isSer,
                      })
                    }
                  }
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182D] text-slate-800 dark:text-slate-200 text-xs cursor-pointer"
              >
                <option value="Helvetica">Helvetica (Sans)</option>
                <option value="Serif (Times)">Times Roman (Serif)</option>
                <option value="Monospace (Courier)">Courier (Mono)</option>
              </select>

              <select
                value={fontSize}
                onChange={(e) => {
                  const val = Number(e.target.value)
                  setFontSize(val)
                  if (selectedAnnotationId) {
                    const target = annotations.find((a) => a.id === selectedAnnotationId)
                    if (target) handleUpdateAnnotation({ ...target, fontSize: val })
                  }
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182D] text-slate-800 dark:text-slate-200 focus:outline-hidden text-xs cursor-pointer"
              >
                {FONT_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s}px
                  </option>
                ))}
              </select>

              <button
                type="button"
                title="Bold"
                onClick={() => {
                  const next = !textIsBold
                  setTextIsBold(next)
                  if (selectedAnnotationId) {
                    const target = annotations.find((a) => a.id === selectedAnnotationId)
                    if (target) handleUpdateAnnotation({ ...target, isBold: next })
                  }
                }}
                className={`p-1 rounded border cursor-pointer ${
                  textIsBold
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-[#11182D] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Italic"
                onClick={() => {
                  const next = !textIsItalic
                  setTextIsItalic(next)
                  if (selectedAnnotationId) {
                    const target = annotations.find((a) => a.id === selectedAnnotationId)
                    if (target) handleUpdateAnnotation({ ...target, isItalic: next })
                  }
                }}
                className={`p-1 rounded border cursor-pointer ${
                  textIsItalic
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-[#11182D] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Underline"
                onClick={() => {
                  const next = !textIsUnderline
                  setTextIsUnderline(next)
                  if (selectedAnnotationId) {
                    const target = annotations.find((a) => a.id === selectedAnnotationId)
                    if (target) handleUpdateAnnotation({ ...target, isUnderline: next })
                  }
                }}
                className={`p-1 rounded border cursor-pointer ${
                  textIsUnderline
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-[#11182D] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <UnderlineIcon className="h-3.5 w-3.5" />
              </button>

              {(['left', 'center', 'right'] as const).map((al) => (
                <button
                  key={al}
                  type="button"
                  title={`Align ${al}`}
                  onClick={() => {
                    setTextAlign(al)
                    if (selectedAnnotationId) {
                      const target = annotations.find((a) => a.id === selectedAnnotationId)
                      if (target) handleUpdateAnnotation({ ...target, textAlign: al })
                    }
                  }}
                  className={`p-1 rounded border cursor-pointer ${
                    textAlign === al
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-[#11182D] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {al === 'left' && <AlignLeft className="h-3.5 w-3.5" />}
                  {al === 'center' && <AlignCenter className="h-3.5 w-3.5" />}
                  {al === 'right' && <AlignRight className="h-3.5 w-3.5" />}
                </button>
              ))}
            </div>
          )}

          {/* Stamp Preset Picker */}
          {activeTool === 'stamp' && (
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={stampPreset}
                onChange={(e) => {
                  const val = e.target.value as StampPreset | 'CUSTOM'
                  setStampPreset(val)
                  const found = STAMP_PRESETS.find((s) => s.id === val)
                  if (found) {
                    setStampText(found.label)
                    setStampColor(found.color)
                  }
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182D] text-xs cursor-pointer"
              >
                {STAMP_PRESETS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
                <option value="CUSTOM">CUSTOM STAMP</option>
              </select>
              {stampPreset === 'CUSTOM' && (
                <input
                  type="text"
                  value={stampText}
                  onChange={(e) => setStampText(e.target.value)}
                  placeholder="Custom label"
                  className="w-28 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182D] text-xs"
                />
              )}
              <label className="inline-flex items-center gap-1 cursor-pointer text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={stampIncludeDate}
                  onChange={(e) => setStampIncludeDate(e.target.checked)}
                  className="h-3.5 w-3.5 rounded text-rose-600"
                />
                <span>Include Date</span>
              </label>
            </div>
          )}

          {/* Opacity Selector */}
          {activeTool !== 'select' && activeTool !== 'editText' && (
            <select
              value={Math.round(toolOpacity * 100)}
              onChange={(e) => {
                const nextOp = Number(e.target.value) / 100
                setToolOpacity(nextOp)
                if (selectedAnnotationId) {
                  const target = annotations.find((a) => a.id === selectedAnnotationId)
                  if (target) handleUpdateAnnotation({ ...target, opacity: nextOp })
                }
              }}
              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182D] text-slate-800 dark:text-slate-200 text-xs cursor-pointer"
              title="Element Opacity"
            >
              {[100, 75, 50, 25].map((pct) => (
                <option key={pct} value={pct}>
                  {pct}% Opacity
                </option>
              ))}
            </select>
          )}

          {/* Stroke Width Selector (for pen/shapes) */}
          {activeTool !== 'text' && activeTool !== 'textbox' && activeTool !== 'select' && activeTool !== 'stamp' && (
            <div className="flex items-center gap-1.5 text-xs">
              <Sliders className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <select
                value={strokeWidth}
                onChange={(e) => {
                  const val = Number(e.target.value)
                  setStrokeWidth(val)
                  if (selectedAnnotationId) {
                    const target = annotations.find((a) => a.id === selectedAnnotationId)
                    if (target) handleUpdateAnnotation({ ...target, strokeWidth: val })
                  }
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182D] text-slate-800 dark:text-slate-200 focus:outline-hidden text-xs cursor-pointer"
              >
                {STROKE_WIDTHS.map((w) => (
                  <option key={w} value={w}>
                    {w}px Stroke
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Delete active selected element */}
          {selectedAnnotationId && (
            <button
              type="button"
              onClick={() => handleDeleteAnnotation(selectedAnnotationId)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Element (Del)</span>
            </button>
          )}
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 hidden lg:block">
          {activeTool === 'select' && 'Click any element to select, move or resize'}
          {activeTool === 'editText' && 'Click highlighted text to edit or redact'}
          {activeTool === 'text' && 'Click anywhere on page to place text'}
          {activeTool === 'textbox' && 'Click and drag on page to place text box'}
          {activeTool === 'draw' && 'Draw freely with pen'}
          {activeTool === 'highlight' && 'Draw to highlight text or diagrams'}
          {activeTool === 'stamp' && 'Click anywhere on page to place vector rubber stamp'}
          {(activeTool === 'rectangle' || activeTool === 'circle' || activeTool === 'line' || activeTool === 'arrow') &&
            'Click and drag on canvas to draw shape'}
        </div>
      </div>

      {/* Edit PDF Text Guidance Banner */}
      {activeTool === 'editText' && (
        <div className="flex items-center justify-between px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-900 dark:text-amber-200 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <ScanText className="h-4 w-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
            <span>
              <strong>Edit PDF Text Mode:</strong> Click any detected text snippet (highlighted in blue) or drag a box over any text area to <strong>Edit/Replace</strong> or <strong>Delete</strong> it.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTool('select')}
            className="text-xs px-2.5 py-1 rounded bg-amber-200 dark:bg-amber-800 hover:bg-amber-300 dark:hover:bg-amber-700 text-amber-900 dark:text-amber-100 font-semibold cursor-pointer transition-colors"
          >
            Done Editing
          </button>
        </div>
      )}

      {/* Main Workspace Area: Sidebar + Canvas */}
      <div className="flex flex-1 min-h-[550px] relative overflow-hidden bg-slate-100/70 dark:bg-[#050814]/60">
        {/* Mobile Sidebar Backdrop */}
        {isSidebarOpen && (
          <div
            className="md:hidden fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-xs transition-opacity"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}

        {/* Left Page Management Sidebar */}
        {isSidebarOpen && (
          <aside className="fixed inset-y-0 left-0 z-40 md:static md:z-10 w-64 sm:w-72 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1020] md:bg-white/90 md:dark:bg-[#0B1020]/80 backdrop-blur-md flex flex-col flex-shrink-0 shadow-2xl md:shadow-none transition-all">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 truncate">
                  Pages ({pages.length})
                </span>
              </div>
              <div className="flex items-center gap-1">
                <Tooltip content="Add Blank Page">
                  <button
                    type="button"
                    onClick={handleQuickAddBlankPage}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                  >
                    <FilePlus className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">+ Blank</span>
                  </button>
                </Tooltip>
                <Tooltip content="Organize & Manage Pages">
                  <button
                    type="button"
                    onClick={() => setIsPageOrganizerOpen(true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-blue-700 dark:text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 transition-colors cursor-pointer"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Organize</span>
                  </button>
                </Tooltip>
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(false)}
                  className="md:hidden p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg ml-1 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Thumbnail / Page list */}
            <div className="flex-1 overflow-y-auto p-2.5 sm:p-3 space-y-2.5 scrollbar-thin">
              {pages.map((p, idx) => {
                const isActive = idx === currentPageIndex
                const isDragTarget = sidebarDragOverIdx === idx && sidebarDragFromIdx !== idx
                return (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={(e) => {
                      setSidebarDragFromIdx(idx)
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', String(idx))
                    }}
                    onDragOver={(e) => {
                      e.preventDefault()
                      if (sidebarDragOverIdx !== idx) setSidebarDragOverIdx(idx)
                    }}
                    onDragLeave={() => {
                      if (sidebarDragOverIdx === idx) setSidebarDragOverIdx(null)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      const fromStr = e.dataTransfer.getData('text/plain')
                      const from = sidebarDragFromIdx !== null ? sidebarDragFromIdx : parseInt(fromStr, 10)
                      if (!Number.isNaN(from)) {
                        handleReorderSidebarPage(from, idx)
                      } else {
                        setSidebarDragFromIdx(null)
                        setSidebarDragOverIdx(null)
                      }
                    }}
                    onDragEnd={() => {
                      setSidebarDragFromIdx(null)
                      setSidebarDragOverIdx(null)
                    }}
                    onClick={() => setCurrentPageIndex(idx)}
                    className={`group relative p-2 rounded-xl border transition-all cursor-pointer ${
                      isDragTarget
                        ? 'border-cyan-500 ring-2 ring-cyan-500/40 scale-[1.01]'
                        : isActive
                        ? 'border-blue-500 bg-blue-50/80 dark:border-blue-500 dark:bg-blue-950/40 shadow-xs ring-1 ring-blue-500/30'
                        : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-[#0B1020]/60 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-white dark:hover:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <GripVertical className="h-3.5 w-3.5 mt-1 text-slate-300 dark:text-slate-600 cursor-grab flex-shrink-0" />
                      {/* Real PDF Canvas Miniature Thumbnail */}
                      <SidebarThumbnail
                        page={p}
                        pdfDoc={loadedPdf.pdfDoc}
                        sourceDocs={loadedPdf.sourceDocs}
                      />

                      <div className="flex-1 min-w-0">
                        {/* Page number badge & status */}
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-1">
                            <span
                              className={`text-xs font-bold px-1.5 py-0.5 rounded-md ${
                                isActive
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 dark:bg-[#11182D] text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              Page {idx + 1}
                            </span>
                            {p.isBlank && (
                              <span className="text-[10px] px-1 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold">
                                Blank
                              </span>
                            )}
                          </div>
                          {p.rotation !== 0 && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              {p.rotation}°
                            </span>
                          )}
                        </div>

                        {/* Action buttons with tooltips */}
                        <div className="flex items-center gap-0.5 pt-1">
                          <Tooltip content="Rotate 90° CCW" placement="top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRotatePage(idx, -90)
                              }}
                              className="p-1 rounded-md text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-[#16203B] transition-colors"
                            >
                              <RotateCcw className="h-3 w-3" />
                            </button>
                          </Tooltip>
                          <Tooltip content="Rotate 90° CW" placement="top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRotatePage(idx, 90)
                              }}
                              className="p-1 rounded-md text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-[#16203B] transition-colors"
                            >
                              <RotateCw className="h-3 w-3" />
                            </button>
                          </Tooltip>
                          <Tooltip content="Duplicate Page" placement="top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDuplicatePage(idx)
                              }}
                              className="p-1 rounded-md text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-[#16203B] transition-colors"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </Tooltip>
                          <Tooltip content="Delete Page" placement="top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDeletePage(idx)
                              }}
                              disabled={pages.length <= 1}
                              className="p-1 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </Tooltip>
                        </div>

                        {/* Page reordering up/down */}
                        <div className="flex items-center justify-between pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400">
                          <span>Src: #{p.originalIndex + 1}</span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleMovePage(idx, 'up')
                              }}
                              disabled={idx === 0}
                              title="Move Page Up"
                              className="p-0.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer"
                            >
                              <ChevronUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleMovePage(idx, 'down')
                              }}
                              disabled={idx === pages.length - 1}
                              title="Move Page Down"
                              className="p-0.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-20 cursor-pointer"
                            >
                              <ChevronDown className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </aside>
        )}

        {/* Center Viewport */}
        <div
          ref={viewportRef}
          className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 overflow-auto min-h-[500px]"
        >
          {/* Canvas Wrapper with Box Shadow */}
          <div
            className="relative shadow-2xl rounded-sm transition-all"
            style={{
              width: effectivePageWidth * zoom,
              height: effectivePageHeight * zoom,
            }}
          >
            {/* The rendered PDF Canvas */}
            <canvas
              ref={canvasRef}
              className="absolute top-0 left-0 bg-white"
              style={{
                width: effectivePageWidth * zoom,
                height: effectivePageHeight * zoom,
              }}
            />

            {/* Live WYSIWYG Document Overlay Canvas (Watermark / Headers / Footers / Page Numbers) */}
            <canvas
              ref={docOverlayCanvasRef}
              className="absolute top-0 left-0 pointer-events-none z-10"
              style={{
                width: effectivePageWidth * zoom,
                height: effectivePageHeight * zoom,
              }}
            />

            {/* Interactive AcroForm Overlay */}
            {loadedPdf.formFields && loadedPdf.formFields.length > 0 && (
              <FormsOverlay
                originalPageIndex={currentPage?.originalIndex ?? -1}
                isBlank={currentPage?.isBlank}
                sourceDocId={currentPage?.sourceDocId}
                rotation={currentPage?.rotation ?? 0}
                scale={zoom}
                basePageWidth={rawBaseW}
                basePageHeight={rawBaseH}
                crop={currentPage?.crop}
                marginPt={currentPage?.marginPt}
                targetPageSize={currentPage?.targetPageSize}
                formFields={loadedPdf.formFields}
                formValues={formValues}
                onChangeValue={(name, val) =>
                  setFormValues((prev) => ({ ...prev, [name]: val }))
                }
              />
            )}

            {/* Interactive Annotation Overlay */}
            <AnnotationLayer
              pageIndex={currentPageIndex}
              pageWidth={effectivePageWidth}
              pageHeight={effectivePageHeight}
              scale={zoom}
              activeTool={activeTool}
              selectedColor={selectedColor}
              fontSize={fontSize}
              strokeWidth={strokeWidth}
              annotations={annotations}
              selectedAnnotationId={selectedAnnotationId}
              detectedTextItems={detectedTextItems}
              highlightedMatchId={highlightedMatchId}
              textDefaults={{
                fontFamily: textFontFamily,
                textAlign,
                isBold: textIsBold,
                isItalic: textIsItalic,
                isUnderline: textIsUnderline,
                opacity: toolOpacity,
              }}
              stampDefaults={{
                preset: stampPreset,
                text: stampText,
                color: stampColor,
                includeDate: stampIncludeDate,
              }}
              onSelectAnnotation={setSelectedAnnotationId}
              onAddAnnotation={handleAddAnnotation}
              onUpdateAnnotation={handleUpdateAnnotation}
              onDeleteAnnotation={handleDeleteAnnotation}
              onNotifyError={(msg) => showToast('error', 'Image Validation Error', msg)}
            />

            {/* Rendering Spinner Overlay */}
            {isRendering && (
              <div className="absolute inset-0 bg-white/40 dark:bg-[#0B1020]/40 backdrop-blur-[1px] flex items-center justify-center pointer-events-none z-30">
                <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Right Forms Inspector */}
        <FormsPanel
          isOpen={isFormsPanelOpen}
          onClose={() => setIsFormsPanelOpen(false)}
          documentInfo={loadedPdf.documentInfo}
          formFields={loadedPdf.formFields || []}
          formValues={formValues}
          flattenForms={flattenForms}
          onToggleFlatten={setFlattenForms}
          onChangeValue={(name, val) => setFormValues((prev) => ({ ...prev, [name]: val }))}
          onNavigateToOriginalPage={(origIdx) => {
            const targetIdx = pages.findIndex(
              (p) => !p.isBlank && (p.sourceDocId || 'primary') === 'primary' && p.originalIndex === origIdx
            )
            if (targetIdx >= 0) setCurrentPageIndex(targetIdx)
          }}
        />
      </div>

      {/* Bottom Page Navigation Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#050814]/60 backdrop-blur-sm text-xs sm:text-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCurrentPageIndex((prev) => Math.max(0, prev - 1))}
            disabled={currentPageIndex === 0}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1020] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Previous</span>
          </button>

          <span className="font-semibold text-slate-700 dark:text-slate-300">
            Page {currentPageIndex + 1} of {pages.length}
          </span>

          <button
            type="button"
            onClick={() => setCurrentPageIndex((prev) => Math.min(pages.length - 1, prev + 1))}
            disabled={currentPageIndex === pages.length - 1}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1020] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
          Click and drag to markup • Select elements to move or resize
        </div>
      </div>

      {/* Find & Replace Floating Modal */}
      {isFindReplaceOpen && loadedPdf && (
        <FindAndReplaceModal
          isOpen={isFindReplaceOpen}
          initialTab={findReplaceTab}
          focusNonce={findReplaceFocusNonce}
          onClose={() => {
            setIsFindReplaceOpen(false)
            setHighlightedMatchId(null)
          }}
          pages={pages}
          currentPageIndex={currentPageIndex}
          onNavigateToPage={(pageIdx) => setCurrentPageIndex(pageIdx)}
          detectedTextItems={detectedTextItems}
          pdfDoc={loadedPdf.pdfDoc}
          sourceDocs={loadedPdf.sourceDocs}
          annotations={annotations}
          onAddAnnotation={handleAddAnnotation}
          onBatchAddAnnotations={handleBatchAddAnnotations}
          onHighlightMatch={setHighlightedMatchId}
        />
      )}

      {/* Signature Modal */}
      {isSignatureModalOpen && (
        <SignatureModal
          isOpen={isSignatureModalOpen}
          onClose={() => setIsSignatureModalOpen(false)}
          onInsertSignature={handleInsertSignature}
        />
      )}

      {/* Page Organizer Modal */}
      {isPageOrganizerOpen && loadedPdf && (
        <PageOrganizerModal
          isOpen={isPageOrganizerOpen}
          onClose={() => setIsPageOrganizerOpen(false)}
          pages={pages}
          currentPageIndex={currentPageIndex}
          annotations={annotations}
          sourceDocs={loadedPdf.sourceDocs}
          originalArrayBuffer={loadedPdf.arrayBuffer}
          baseFileName={loadedPdf.fileName}
          onUpdatePagesAndAnnotations={(newPages, newAnns) => pushHistory(newPages, newAnns)}
          onSelectPage={(pageIdx) => setCurrentPageIndex(pageIdx)}
          onRegisterSourceDoc={handleRegisterSourceDoc}
        />
      )}

      {/* PDF Security, Watermark & Metadata Modal */}
      {isSecurityModalOpen && (
        <SecurityModal
          isOpen={isSecurityModalOpen}
          initialTab={securityInitialTab}
          onClose={() => setIsSecurityModalOpen(false)}
          currentSettings={securitySettings}
          onSaveSettings={(settings) => setSecuritySettings(settings)}
          documentInfo={loadedPdf.documentInfo}
          currentPageCount={pages.length}
          watermarkSettings={watermark}
          onSaveWatermark={(nextWm) => setWatermark(nextWm)}
          metadata={metadata}
          stripMetadata={stripMetadata}
          onSaveMetadata={(nextMeta, nextStrip) => {
            setMetadata(nextMeta)
            setStripMetadata(nextStrip)
          }}
        />
      )}

      {/* PDF Utilities Modal (Page Numbers, Headers/Footers, Crop & Margins) */}
      {isPageToolsOpen && (
        <PageToolsModal
          isOpen={isPageToolsOpen}
          initialTab={pageToolsTab}
          onClose={() => setIsPageToolsOpen(false)}
          currentPageIndex={currentPageIndex}
          pages={pages}
          pageNumbers={pageNumbers}
          onSavePageNumbers={setPageNumbers}
          headerFooter={headerFooter}
          onSaveHeaderFooter={setHeaderFooter}
          onApplyPageGeometry={handleApplyPageGeometry}
          onResetPageGeometry={handleResetPageGeometry}
        />
      )}

      {/* Optimize / Compress / Convert Studio Modal */}
      {isOptimizeOpen && (
        <OptimizeExportModal
          isOpen={isOptimizeOpen}
          initialTab={optimizeTab}
          onClose={() => setIsOptimizeOpen(false)}
          loadedPdf={loadedPdf}
          pages={pages}
          annotations={annotations}
          currentPageIndex={currentPageIndex}
          formValues={formValues}
          flattenForms={flattenForms}
          metadata={metadata}
          stripMetadata={stripMetadata}
          watermark={watermark}
          pageNumbers={pageNumbers}
          headerFooter={headerFooter}
          onAppendImagePages={handleAppendImagePages}
          onNotify={(type, msg, sub) => showToast(type, msg, sub)}
        />
      )}

      {/* Destructive Action Confirmation Modal */}
      {confirmDialog && (
        <ModalPortal>
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-sm p-5 rounded-2xl bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400 font-bold text-sm">
              <AlertCircle className="h-5 w-5" />
              <span>
                {confirmDialog.kind === 'closeDoc'
                  ? 'Close Document & Clear Workspace?'
                  : `Delete Page ${confirmDialog.pageIndex + 1}?`}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {confirmDialog.kind === 'closeDoc'
                ? 'Any unexported annotations, filled form entries, or page edits in local memory will be discarded.'
                : 'This removes the selected page and its annotations from your workspace (reversible via Undo Ctrl+Z).'}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmDialog.kind === 'closeDoc') executeCloseDocument()
                  else executeDeletePageConfirmed(confirmDialog.pageIndex)
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-sm cursor-pointer"
              >
                {confirmDialog.kind === 'closeDoc' ? 'Close PDF' : 'Delete Page'}
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Password Prompt Modal for Protected PDFs */}
      {isPasswordPromptOpen && pendingProtectedFile && (
        <PasswordPromptModal
          isOpen={isPasswordPromptOpen}
          fileName={pendingProtectedFile.name}
          errorMessage={passwordPromptError}
          isLoading={isUnlocking}
          onSubmit={handleUnlockAndLoad}
          onCancel={() => {
            setIsPasswordPromptOpen(false)
            setPendingProtectedFile(null)
            setPasswordPromptError(null)
          }}
        />
      )}

      {/* Exporting Loading Overlay */}
      {isExporting && (
        <ModalPortal>
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex flex-col items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-2xl flex flex-col items-center gap-3 w-full max-w-sm text-center">
            <div className="h-12 w-12 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <div className="w-full space-y-2">
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                Exporting Document ({exportProgress}%)
              </h4>
              <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-200"
                  style={{ width: `${Math.max(8, exportProgress)}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {exportStageText || 'Preserving vector fonts, high-definition annotations and layout...'}
              </p>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Floating Toast Notifications */}
      {toasts.length > 0 && (
        <ModalPortal>
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-xs pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-2.5 p-3 rounded-xl shadow-xl border backdrop-blur-md transition-all animate-in slide-in-from-bottom-2 duration-200 ${
                toast.type === 'success'
                  ? 'bg-emerald-950/90 border-emerald-500/30 text-emerald-100'
                  : toast.type === 'error'
                  ? 'bg-rose-950/90 border-rose-500/30 text-rose-100'
                  : 'bg-slate-900/90 border-slate-700/50 text-white'
              }`}
            >
              <div className="pt-0.5">
                {toast.type === 'success' && <Check className="h-4 w-4 text-emerald-400 flex-shrink-0" />}
                {toast.type === 'error' && <AlertCircle className="h-4 w-4 text-rose-400 flex-shrink-0" />}
                {toast.type === 'info' && <Info className="h-4 w-4 text-blue-400 flex-shrink-0" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold leading-tight">{toast.message}</p>
                {toast.subMessage && (
                  <p className="text-[11px] text-slate-300/80 mt-0.5 leading-snug">{toast.subMessage}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
        </ModalPortal>
      )}
    </div>
  )
}
