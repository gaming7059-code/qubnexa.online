import React, { useState, useEffect, useRef, useCallback } from 'react'
import { ModalPortal } from './ModalPortal'
import {
  X,
  LayoutGrid,
  Plus,
  FilePlus,
  Files,
  Split,
  Download,
  RotateCw,
  RotateCcw,
  Copy,
  Trash2,
  CheckSquare,
  Square,
  MoveLeft,
  MoveRight,
  Loader2,
  FileText,
  AlertCircle,
  GripVertical,
  ImagePlus,
} from 'lucide-react'
import type { PDFPageItem, Annotation, SourcePdfDocument } from './types'
import {
  renderPdfPageToCanvas,
  loadPdfData,
  exportSelectedPagesPdf,
  splitPdf,
  PasswordRequiredError,
  type SplitRange,
  type LoadedPdfResult,
} from './pdfEngine'
import { imagesToPdfBytes } from './pdfUtilitiesEngine'
import { destroyPdfDocSafely } from './pdfSecurityAndValidation'

interface PageOrganizerModalProps {
  isOpen: boolean
  onClose: () => void
  pages: PDFPageItem[]
  currentPageIndex: number
  annotations: Annotation[]
  sourceDocs?: Record<string, SourcePdfDocument>
  originalArrayBuffer: ArrayBuffer
  baseFileName: string
  onUpdatePagesAndAnnotations: (newPages: PDFPageItem[], newAnns: Annotation[]) => void
  onSelectPage: (index: number) => void
  onRegisterSourceDoc?: (sourceDoc: SourcePdfDocument) => void
}

type ActiveDialog = 'none' | 'addBlank' | 'insertPdf' | 'mergePdf' | 'splitPdf'

export const PageOrganizerModal: React.FC<PageOrganizerModalProps> = ({
  isOpen,
  onClose,
  pages,
  currentPageIndex,
  annotations,
  sourceDocs,
  originalArrayBuffer,
  baseFileName,
  onUpdatePagesAndAnnotations,
  onSelectPage,
  onRegisterSourceDoc,
}) => {
  const [selectedIndices, setSelectedIndices] = useState<number[]>([currentPageIndex])
  const [activeDialog, setActiveDialog] = useState<ActiveDialog>('none')
  const [isProcessing, setIsProcessing] = useState(false)
  const [processingMessage, setProcessingMessage] = useState('')
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null)
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)
  const [confirmDeleteTargets, setConfirmDeleteTargets] = useState<number[] | null>(null)

  // Dialog State: Add Blank Page
  const [blankPagePreset, setBlankPagePreset] = useState<'a4-portrait' | 'a4-landscape' | 'letter-portrait' | 'letter-landscape'>('a4-portrait')
  const [blankInsertPos, setBlankInsertPos] = useState<'after' | 'before' | 'start' | 'end'>('after')

  // Dialog State: Insert PDF
  const insertFileInputRef = useRef<HTMLInputElement | null>(null)
  const imagePagesInputRef = useRef<HTMLInputElement | null>(null)
  const [insertedFile, setInsertedFile] = useState<File | null>(null)
  const [insertedLoadedResult, setInsertedLoadedResult] = useState<LoadedPdfResult | null>(null)
  const insertedLoadedResultRef = useRef<LoadedPdfResult | null>(null)
  const [insertedFilePageCount, setInsertedFilePageCount] = useState<number>(0)
  const [insertPassword, setInsertPassword] = useState<string>('')
  const [insertNeedsPassword, setInsertNeedsPassword] = useState<boolean>(false)
  const [insertPageRange, setInsertPageRange] = useState<string>('all')
  const [insertPdfPos, setInsertPdfPos] = useState<'after' | 'before' | 'start' | 'end'>('after')

  const insertRequestIdRef = useRef(0)
  const isMountedRef = useRef(true)

  const releasePendingInsertDoc = useCallback(() => {
    const pending = insertedLoadedResultRef.current
    insertedLoadedResultRef.current = null
    setInsertedLoadedResult(null)
    if (pending) {
      void destroyPdfDocSafely(pending.pdfDoc, pending.sourceDocs)
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      insertRequestIdRef.current += 1
      if (insertedLoadedResultRef.current) {
        const pending = insertedLoadedResultRef.current
        insertedLoadedResultRef.current = null
        void destroyPdfDocSafely(pending.pdfDoc, pending.sourceDocs)
      }
    }
  }, [])

  // Dialog State: Merge PDFs
  const mergeFileInputRef = useRef<HTMLInputElement | null>(null)
  const [mergeFiles, setMergeFiles] = useState<File[]>([])

  // Dialog State: Split PDF
  const [splitMode, setSplitMode] = useState<'single' | 'atCurrent' | 'custom'>('atCurrent')
  const [customSplitRanges, setCustomSplitRanges] = useState<string>('')

  // Escape key handling
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        if (activeDialog !== 'none') {
          if (activeDialog === 'insertPdf') {
            insertRequestIdRef.current += 1
            releasePendingInsertDoc()
            setInsertedFile(null)
          }
          setActiveDialog('none')
          setDialogError(null)
        } else {
          insertRequestIdRef.current += 1
          releasePendingInsertDoc()
          onClose()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, activeDialog, onClose, releasePendingInsertDoc])

  // Map old indices to new indices during page reordering
  const reorderAnns = useCallback(
    (fromIdx: number, toIdx: number, currentAnns: Annotation[]): Annotation[] => {
      const mapIdx = (oldIdx: number): number => {
        if (oldIdx === fromIdx) return toIdx
        if (fromIdx < toIdx) {
          if (oldIdx > fromIdx && oldIdx <= toIdx) return oldIdx - 1
        } else {
          if (oldIdx >= toIdx && oldIdx < fromIdx) return oldIdx + 1
        }
        return oldIdx
      }
      return currentAnns.map((a) => ({
        ...a,
        pageIndex: mapIdx(a.pageIndex),
      }))
    },
    []
  )

  // Selection toggles
  const toggleSelectPage = (idx: number, e?: React.MouseEvent) => {
    if (e?.shiftKey && selectedIndices.length > 0) {
      const lastSelected = selectedIndices[selectedIndices.length - 1]
      const start = Math.min(lastSelected, idx)
      const end = Math.max(lastSelected, idx)
      const range: number[] = []
      for (let i = start; i <= end; i++) range.push(i)
      setSelectedIndices((prev) => [...new Set([...prev, ...range])])
    } else {
      setSelectedIndices((prev) =>
        prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
      )
    }
  }

  const handleSelectAll = () => setSelectedIndices(pages.map((_, i) => i))
  const handleDeselectAll = () => setSelectedIndices([])
  const handleSelectOdd = () => setSelectedIndices(pages.map((_, i) => i).filter((i) => i % 2 === 0))
  const handleSelectEven = () => setSelectedIndices(pages.map((_, i) => i).filter((i) => i % 2 !== 0))
  const handleInvertSelection = () =>
    setSelectedIndices(pages.map((_, i) => i).filter((i) => !selectedIndices.includes(i)))

  // Rotate single or selected pages
  const handleRotateSelected = (degreesDelta: number) => {
    const targets = selectedIndices.length > 0 ? selectedIndices : [currentPageIndex]
    const newPages = pages.map((p, i) =>
      targets.includes(i)
        ? { ...p, rotation: ((p.rotation + degreesDelta) % 360 + 360) % 360 }
        : p
    )
    onUpdatePagesAndAnnotations(newPages, annotations)
  }

  // Duplicate selected pages
  const handleDuplicateSelected = () => {
    const targets = (selectedIndices.length > 0 ? [...selectedIndices] : [currentPageIndex]).sort((a, b) => a - b)
    let newPages = [...pages]
    let newAnns = [...annotations]

    // Process from end to start so indices remain stable
    for (let t = targets.length - 1; t >= 0; t--) {
      const targetIdx = targets[t]
      const originalPage = newPages[targetIdx]
      const dupPage: PDFPageItem = {
        ...originalPage,
        id: `page-dup-${Date.now()}-${t}-${Math.random().toString(36).slice(2, 6)}`,
      }
      newPages.splice(targetIdx + 1, 0, dupPage)

      // Clone annotations on targetIdx with new IDs and index + 1
      const clonedAnns = newAnns
        .filter((a) => a.pageIndex === targetIdx)
        .map((a) => ({
          ...a,
          id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          pageIndex: targetIdx + 1,
        }))

      // Shift annotations after targetIdx by +1
      newAnns = newAnns.map((a) => (a.pageIndex > targetIdx ? { ...a, pageIndex: a.pageIndex + 1 } : a))
      newAnns = [...newAnns, ...clonedAnns]
    }

    onUpdatePagesAndAnnotations(newPages, newAnns)
    setSelectedIndices(targets.map((idx, i) => idx + 1 + i))
  }

  // Delete selected pages (opens in-app confirmation modal)
  const executeDeleteTargets = (targets: number[]) => {
    if (targets.length === 0 || targets.length >= pages.length) {
      setDialogError('Cannot delete all pages in the document. At least 1 page must remain.')
      setConfirmDeleteTargets(null)
      return
    }

    const sortedTargets = [...targets].sort((a, b) => a - b)
    const newPages = pages.filter((_, i) => !sortedTargets.includes(i))

    const indexMap = new Map<number, number>()
    let currentNewIdx = 0
    pages.forEach((_, oldIdx) => {
      if (!sortedTargets.includes(oldIdx)) {
        indexMap.set(oldIdx, currentNewIdx++)
      }
    })

    const newAnns = annotations
      .filter((a) => !sortedTargets.includes(a.pageIndex))
      .map((a) => ({
        ...a,
        pageIndex: indexMap.get(a.pageIndex) ?? 0,
      }))

    onUpdatePagesAndAnnotations(newPages, newAnns)
    setSelectedIndices([0])
    onSelectPage(0)
    setConfirmDeleteTargets(null)
  }

  const handleDeleteSelected = () => {
    const targets = (selectedIndices.length > 0 ? selectedIndices : [currentPageIndex]).sort((a, b) => a - b)
    if (targets.length >= pages.length) {
      setDialogError('Cannot delete all pages in the document. At least 1 page must remain.')
      return
    }
    setDialogError(null)
    setConfirmDeleteTargets(targets)
  }

  // Drag-and-drop reorder page across grid positions
  const handleDropReorderPage = (fromIdx: number, toIdx: number) => {
    setDragFromIdx(null)
    setDragOverIdx(null)
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= pages.length || toIdx >= pages.length) {
      return
    }
    const newPages = [...pages]
    const [moved] = newPages.splice(fromIdx, 1)
    newPages.splice(toIdx, 0, moved)
    const newAnns = reorderAnns(fromIdx, toIdx, annotations)
    onUpdatePagesAndAnnotations(newPages, newAnns)
    setSelectedIndices([toIdx])
    if (currentPageIndex === fromIdx) {
      onSelectPage(toIdx)
    }
  }

  // Move page left / right in organizer
  const handleMovePage = (fromIdx: number, direction: 'left' | 'right') => {
    const toIdx = direction === 'left' ? fromIdx - 1 : fromIdx + 1
    if (toIdx < 0 || toIdx >= pages.length) return

    const newPages = [...pages]
    const temp = newPages[fromIdx]
    newPages[fromIdx] = newPages[toIdx]
    newPages[toIdx] = temp

    const newAnns = reorderAnns(fromIdx, toIdx, annotations)
    onUpdatePagesAndAnnotations(newPages, newAnns)
    setSelectedIndices([toIdx])
  }

  // 1. ADD BLANK PAGE
  const handleExecuteAddBlankPage = () => {
    let width = 595.28
    let height = 841.89

    if (blankPagePreset === 'a4-landscape') {
      width = 841.89
      height = 595.28
    } else if (blankPagePreset === 'letter-portrait') {
      width = 612
      height = 792
    } else if (blankPagePreset === 'letter-landscape') {
      width = 792
      height = 612
    }

    const newBlankPage: PDFPageItem = {
      id: `page-blank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalIndex: -1,
      rotation: 0,
      width,
      height,
      isBlank: true,
    }

    const anchorIdx = selectedIndices.length > 0 ? selectedIndices[0] : currentPageIndex
    let insertIdx = anchorIdx + 1
    if (blankInsertPos === 'before') insertIdx = anchorIdx
    else if (blankInsertPos === 'start') insertIdx = 0
    else if (blankInsertPos === 'end') insertIdx = pages.length

    const newPages = [...pages]
    newPages.splice(insertIdx, 0, newBlankPage)

    const newAnns = annotations.map((a) =>
      a.pageIndex >= insertIdx ? { ...a, pageIndex: a.pageIndex + 1 } : a
    )

    onUpdatePagesAndAnnotations(newPages, newAnns)
    setSelectedIndices([insertIdx])
    onSelectPage(insertIdx)
    setActiveDialog('none')
  }

  // 2. INSERT PDF PAGES
  const analyzeInsertFile = async (file: File, password?: string) => {
    const requestId = ++insertRequestIdRef.current
    try {
      setIsProcessing(true)
      setProcessingMessage('Analyzing PDF file...')
      setDialogError(null)

      releasePendingInsertDoc()
      const result = await loadPdfData(file, password)
      if (!isMountedRef.current || requestId !== insertRequestIdRef.current) {
        void destroyPdfDocSafely(result.pdfDoc, result.sourceDocs)
        return
      }
      insertedLoadedResultRef.current = result
      setInsertedFile(file)
      setInsertedLoadedResult(result)
      setInsertedFilePageCount(result.pages.length)
      setInsertPageRange(`1-${result.pages.length}`)
      setInsertNeedsPassword(false)
      setInsertPassword('')
    } catch (err) {
      if (!isMountedRef.current || requestId !== insertRequestIdRef.current) return
      if (err instanceof PasswordRequiredError) {
        setInsertedFile(file)
        setInsertedLoadedResult(null)
        setInsertNeedsPassword(true)
        setDialogError(err.message)
      } else {
        setDialogError(err instanceof Error ? err.message : 'Could not load this PDF file.')
      }
    } finally {
      if (isMountedRef.current && requestId === insertRequestIdRef.current) {
        setIsProcessing(false)
      }
    }
  }

  const handleInsertFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    await analyzeInsertFile(file)
  }

  const handleImportImagesAsPages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return

    setIsProcessing(true)
    setProcessingMessage('Converting images into PDF pages...')
    setDialogError(null)
    try {
      const bytes = await imagesToPdfBytes(files, { pageSize: 'fit', marginPt: 12 })
      const pdfFile = new File([bytes as unknown as BlobPart], 'imported_images.pdf', { type: 'application/pdf' })
      const result = await loadPdfData(pdfFile)
      const docId = `doc-imgpages-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      if (onRegisterSourceDoc) {
        onRegisterSourceDoc({
          id: docId,
          name: pdfFile.name,
          pdfDoc: result.pdfDoc,
          arrayBuffer: result.arrayBuffer,
        })
      }
      const added: PDFPageItem[] = result.pages.map((p, idx) => ({
        id: `page-img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        originalIndex: idx,
        rotation: 0,
        width: p.width,
        height: p.height,
        sourceDocId: docId,
      }))
      const newPages = [...pages, ...added]
      onUpdatePagesAndAnnotations(newPages, annotations)
      setSelectedIndices(added.map((_, i) => pages.length + i))
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : 'Failed to convert images to PDF pages.')
    } finally {
      setIsProcessing(false)
    }
  }

  const handleExecuteInsertPdf = async () => {
    if (!insertedFile) return
    const requestId = ++insertRequestIdRef.current
    setIsProcessing(true)
    setProcessingMessage('Inserting pages...')
    setDialogError(null)

    try {
      const result = insertedLoadedResult || (await loadPdfData(insertedFile, insertPassword || undefined))
      if (!isMountedRef.current || requestId !== insertRequestIdRef.current) {
        if (!insertedLoadedResult) {
          void destroyPdfDocSafely(result.pdfDoc, result.sourceDocs)
        }
        return
      }
      if (!insertedLoadedResultRef.current) {
        insertedLoadedResultRef.current = result
        setInsertedLoadedResult(result)
      }
      const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`

      // Parse page range before registering document into parent sourceDocs
      const selectedPageIndices: number[] = []
      if (insertPageRange.trim().toLowerCase() === 'all') {
        for (let i = 0; i < result.pages.length; i++) selectedPageIndices.push(i)
      } else {
        const parts = insertPageRange.split(',')
        for (const part of parts) {
          const trimmed = part.trim()
          if (trimmed.includes('-')) {
            const [sStr, eStr] = trimmed.split('-')
            const s = parseInt(sStr, 10)
            const e = parseInt(eStr, 10)
            if (!isNaN(s) && !isNaN(e)) {
              for (let p = Math.max(1, s); p <= Math.min(result.pages.length, e); p++) {
                selectedPageIndices.push(p - 1)
              }
            }
          } else {
            const p = parseInt(trimmed, 10)
            if (!isNaN(p) && p >= 1 && p <= result.pages.length) {
              selectedPageIndices.push(p - 1)
            }
          }
        }
      }

      const uniqueIndices = [...new Set(selectedPageIndices)].sort((a, b) => a - b)
      if (uniqueIndices.length === 0) {
        setDialogError('Please specify valid pages to insert (e.g. 1-3).')
        return
      }

      if (onRegisterSourceDoc) {
        onRegisterSourceDoc({
          id: docId,
          name: insertedFile.name,
          pdfDoc: result.pdfDoc,
          arrayBuffer: result.arrayBuffer,
          hasUnrecoverableEncryption: result.documentInfo?.hasUnrecoverableEncryption,
        })
      }

      const insertedItems: PDFPageItem[] = uniqueIndices.map((pIdx) => ({
        id: `page-ins-${Date.now()}-${pIdx}-${Math.random().toString(36).slice(2, 6)}`,
        originalIndex: pIdx,
        rotation: result.pages[pIdx]?.rotation || 0,
        width: result.pages[pIdx]?.width || 595.28,
        height: result.pages[pIdx]?.height || 841.89,
        sourceDocId: docId,
      }))

      const anchorIdx = selectedIndices.length > 0 ? selectedIndices[0] : currentPageIndex
      let insertIdx = anchorIdx + 1
      if (insertPdfPos === 'before') insertIdx = anchorIdx
      else if (insertPdfPos === 'start') insertIdx = 0
      else if (insertPdfPos === 'end') insertIdx = pages.length

      const newPages = [...pages]
      newPages.splice(insertIdx, 0, ...insertedItems)

      const shiftCount = insertedItems.length
      const newAnns = annotations.map((a) =>
        a.pageIndex >= insertIdx ? { ...a, pageIndex: a.pageIndex + shiftCount } : a
      )

      onUpdatePagesAndAnnotations(newPages, newAnns)
      setSelectedIndices(insertedItems.map((_, i) => insertIdx + i))
      onSelectPage(insertIdx)
      insertedLoadedResultRef.current = null
      setActiveDialog('none')
      setInsertedFile(null)
      setInsertedLoadedResult(null)
      setInsertNeedsPassword(false)
      setInsertPassword('')
    } catch (err) {
      if (!isMountedRef.current || requestId !== insertRequestIdRef.current) return
      console.error(err)
      if (err instanceof PasswordRequiredError) {
        setInsertNeedsPassword(true)
        setDialogError(err.message)
      } else {
        setDialogError(err instanceof Error ? err.message : 'Failed to insert pages from the PDF document.')
      }
    } finally {
      if (isMountedRef.current && requestId === insertRequestIdRef.current) {
        setIsProcessing(false)
      }
    }
  }

  // 3. MERGE PDFs
  const handleMergeFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) {
      setMergeFiles((prev) => [...prev, ...files])
    }
    e.target.value = ''
  }

  const handleExecuteMergePdfs = async () => {
    if (mergeFiles.length === 0) return
    setIsProcessing(true)
    setProcessingMessage('Merging PDF documents in memory...')
    setDialogError(null)

    const stagedDocs: { docId: string; name: string; result: LoadedPdfResult }[] = []
    try {
      let combinedPages = [...pages]
      let combinedAnns = [...annotations]

      for (let f = 0; f < mergeFiles.length; f++) {
        const file = mergeFiles[f]
        setProcessingMessage(`Merging "${file.name}" (${f + 1} of ${mergeFiles.length})...`)
        const result = await loadPdfData(file)
        const docId = `doc-merge-${Date.now()}-${f}-${Math.random().toString(36).slice(2, 6)}`
        stagedDocs.push({ docId, name: file.name, result })
      }

      for (let f = 0; f < stagedDocs.length; f++) {
        const { docId, name, result } = stagedDocs[f]
        if (onRegisterSourceDoc) {
          onRegisterSourceDoc({
            id: docId,
            name,
            pdfDoc: result.pdfDoc,
            arrayBuffer: result.arrayBuffer,
            hasUnrecoverableEncryption: result.documentInfo?.hasUnrecoverableEncryption,
          })
        }

        const newItems: PDFPageItem[] = result.pages.map((p, pIdx) => ({
          id: `page-mrg-${Date.now()}-${f}-${pIdx}-${Math.random().toString(36).slice(2, 6)}`,
          originalIndex: pIdx,
          rotation: p.rotation || 0,
          width: p.width,
          height: p.height,
          sourceDocId: docId,
        }))

        combinedPages = [...combinedPages, ...newItems]
      }

      onUpdatePagesAndAnnotations(combinedPages, combinedAnns)
      setActiveDialog('none')
      setMergeFiles([])
    } catch (err) {
      for (const staged of stagedDocs) {
        void destroyPdfDocSafely(staged.result.pdfDoc, staged.result.sourceDocs)
      }
      console.error(err)
      setDialogError(
        err instanceof PasswordRequiredError
          ? `One of the selected PDFs is password-protected. Please unlock it first or insert via "Insert PDF".`
          : err instanceof Error
          ? err.message
          : 'Failed to merge PDF documents. Please check file format.'
      )
    } finally {
      setIsProcessing(false)
    }
  }

  // 4. EXTRACT SELECTED PAGES
  const handleExecuteExtractSelected = async () => {
    if (selectedIndices.length === 0) {
      setDialogError('Please select at least 1 page to extract.')
      return
    }

    setIsProcessing(true)
    setProcessingMessage('Extracting selected pages to new PDF...')
    setDialogError(null)

    try {
      const sorted = [...selectedIndices].sort((a, b) => a - b)
      const label = sorted.map((i) => i + 1).join('_')
      const fileName = `${baseFileName.replace(/\.[^/.]+$/, '')}_extracted_p${label}.pdf`

      await exportSelectedPagesPdf(
        originalArrayBuffer,
        pages,
        annotations,
        sorted,
        fileName,
        sourceDocs
      )
    } catch (err) {
      console.error(err)
      setDialogError(err instanceof Error ? err.message : 'Failed to extract selected pages.')
    } finally {
      setIsProcessing(false)
    }
  }

  // 5. SPLIT PDF
  const handleExecuteSplitPdf = async () => {
    setIsProcessing(true)
    setProcessingMessage('Splitting PDF document...')
    setDialogError(null)

    try {
      const ranges: SplitRange[] = []

      if (splitMode === 'single') {
        for (let i = 1; i <= pages.length; i++) {
          ranges.push({ fromPage: i, toPage: i })
        }
      } else if (splitMode === 'atCurrent') {
        const splitPoint = (selectedIndices.length > 0 ? selectedIndices[0] : currentPageIndex) + 1
        ranges.push({ fromPage: 1, toPage: splitPoint, label: `part1_p1-p${splitPoint}` })
        if (splitPoint < pages.length) {
          ranges.push({
            fromPage: splitPoint + 1,
            toPage: pages.length,
            label: `part2_p${splitPoint + 1}-p${pages.length}`,
          })
        }
      } else if (splitMode === 'custom') {
        const parts = customSplitRanges.split(',')
        for (let i = 0; i < parts.length; i++) {
          const part = parts[i].trim()
          if (part.includes('-')) {
            const [sStr, eStr] = part.split('-')
            const s = parseInt(sStr, 10)
            const e = parseInt(eStr, 10)
            if (!isNaN(s) && !isNaN(e)) {
              ranges.push({
                fromPage: Math.max(1, s),
                toPage: Math.min(pages.length, e),
                label: `range${i + 1}_p${s}-p${e}`,
              })
            }
          } else {
            const p = parseInt(part, 10)
            if (!isNaN(p) && p >= 1 && p <= pages.length) {
              ranges.push({ fromPage: p, toPage: p, label: `page_${p}` })
            }
          }
        }

        if (ranges.length === 0) {
          setDialogError('Please provide valid page ranges, e.g. 1-2, 3-5')
          setIsProcessing(false)
          return
        }
      }

      await splitPdf(originalArrayBuffer, pages, annotations, baseFileName, ranges, sourceDocs)
      setActiveDialog('none')
    } catch (err) {
      console.error(err)
      setDialogError(err instanceof Error ? err.message : 'Failed to split PDF. Please check page range inputs.')
    } finally {
      setIsProcessing(false)
    }
  }

  if (!isOpen) return null

  return (
    <ModalPortal>
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative flex flex-col w-full max-w-6xl max-h-[92vh] rounded-3xl bg-white dark:bg-[#0B1020] shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B1020]/80">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400">
              <LayoutGrid className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Page Organizer & Management
                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold">
                  {pages.length} {pages.length === 1 ? 'Page' : 'Pages'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add blank sheets, insert PDFs, merge, split, reorder, rotate, or extract pages directly in memory.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#16203B] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Global Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1020] text-xs">
          {/* Main Action Buttons: Add Blank, Insert, Merge, Split, Extract */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Add Blank Page */}
            <button
              type="button"
              onClick={() => {
                setDialogError(null)
                setActiveDialog('addBlank')
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 cursor-pointer transition-colors"
            >
              <FilePlus className="h-4 w-4" />
              <span>Add Blank</span>
            </button>

            {/* Insert PDF */}
            <button
              type="button"
              onClick={() => {
                setDialogError(null)
                setActiveDialog('insertPdf')
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 cursor-pointer transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Insert PDF</span>
            </button>

            {/* Merge PDFs */}
            <button
              type="button"
              onClick={() => {
                setDialogError(null)
                setActiveDialog('mergePdf')
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 cursor-pointer transition-colors"
            >
              <Files className="h-4 w-4" />
              <span>Merge PDFs</span>
            </button>

            {/* Split PDF */}
            <button
              type="button"
              onClick={() => {
                setDialogError(null)
                setActiveDialog('splitPdf')
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 cursor-pointer transition-colors"
            >
              <Split className="h-4 w-4" />
              <span>Split PDF</span>
            </button>

            {/* Extract Selected */}
            <button
              type="button"
              onClick={handleExecuteExtractSelected}
              disabled={selectedIndices.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 disabled:opacity-40 cursor-pointer transition-colors"
            >
              <Download className="h-4 w-4" />
              <span>Extract Selected ({selectedIndices.length})</span>
            </button>

            {/* Import Images as Pages */}
            <input
              ref={imagePagesInputRef}
              type="file"
              multiple
              accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
              onChange={handleImportImagesAsPages}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => imagePagesInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 cursor-pointer transition-colors"
            >
              <ImagePlus className="h-4 w-4" />
              <span>Images → Pages</span>
            </button>
          </div>

          {/* Quick Selection Helpers */}
          <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Select:</span>
            <button
              type="button"
              onClick={handleSelectAll}
              className="px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-[#16203B] text-blue-600 dark:text-blue-400 font-medium"
            >
              All
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={handleDeselectAll}
              className="px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-[#16203B]"
            >
              None
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={handleSelectOdd}
              className="px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-[#16203B]"
            >
              Odd
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={handleSelectEven}
              className="px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-[#16203B]"
            >
              Even
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={handleInvertSelection}
              className="px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-[#16203B]"
            >
              Invert
            </button>
          </div>
        </div>

        {/* Selected Batch Controls Ribbon */}
        {selectedIndices.length > 0 && (
          <div className="flex items-center justify-between px-5 py-2 bg-blue-50/70 dark:bg-blue-950/40 border-b border-blue-100 dark:border-blue-900/50 text-xs">
            <span className="font-semibold text-blue-900 dark:text-blue-200">
              {selectedIndices.length} {selectedIndices.length === 1 ? 'page' : 'pages'} selected
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleRotateSelected(-90)}
                title="Rotate 90° CCW"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#11182D] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-blue-600 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>-90°</span>
              </button>
              <button
                type="button"
                onClick={() => handleRotateSelected(90)}
                title="Rotate 90° CW"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#11182D] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-blue-600 transition-colors"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>+90°</span>
              </button>
              <button
                type="button"
                onClick={handleDuplicateSelected}
                title="Duplicate Selected"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#11182D] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-blue-600 transition-colors"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Duplicate</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteSelected}
                disabled={pages.length <= 1}
                title="Delete Selected"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#11182D] border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        )}

        {/* Processing Indicator */}
        {isProcessing && (
          <div className="flex items-center justify-center gap-2 p-3 bg-blue-600 text-white text-xs font-semibold">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{processingMessage || 'Processing PDF in memory...'}</span>
          </div>
        )}

        {/* Dialog Alert Banner */}
        {dialogError && activeDialog === 'none' && (
          <div className="flex items-center justify-between gap-2 px-5 py-2 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900/40 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              <span>{dialogError}</span>
            </div>
            <button
              type="button"
              onClick={() => setDialogError(null)}
              className="p-0.5 hover:bg-rose-200/50 rounded cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Main Grid Viewport */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100/60 dark:bg-[#050814]/40">
          <div className="mb-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Tip: Drag and drop any page card to reorder, or Shift+Click to select a range.</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {pages.map((p, idx) => {
              const isSelected = selectedIndices.includes(idx)
              const isCurrent = idx === currentPageIndex
              const isDragTarget = dragOverIdx === idx && dragFromIdx !== idx

              return (
                <div
                  key={p.id}
                  draggable
                  onDragStart={(e) => {
                    setDragFromIdx(idx)
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData('text/plain', String(idx))
                  }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (dragOverIdx !== idx) setDragOverIdx(idx)
                  }}
                  onDragLeave={() => {
                    if (dragOverIdx === idx) setDragOverIdx(null)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    const fromStr = e.dataTransfer.getData('text/plain')
                    const fromIdx = dragFromIdx !== null ? dragFromIdx : parseInt(fromStr, 10)
                    if (!Number.isNaN(fromIdx)) {
                      handleDropReorderPage(fromIdx, idx)
                    } else {
                      setDragFromIdx(null)
                      setDragOverIdx(null)
                    }
                  }}
                  onDragEnd={() => {
                    setDragFromIdx(null)
                    setDragOverIdx(null)
                  }}
                  onClick={(e) => toggleSelectPage(idx, e)}
                  className={`group relative flex flex-col rounded-2xl border-2 transition-all cursor-pointer bg-white dark:bg-[#0B1020] overflow-hidden shadow-xs hover:shadow-md ${
                    isDragTarget
                      ? 'border-cyan-500 ring-2 ring-cyan-500/40 scale-[1.02]'
                      : isSelected
                      ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-md'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {/* Top Bar on Thumbnail Card */}
                  <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1020]/70">
                    <div className="flex items-center gap-1.5">
                      <GripVertical className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600 cursor-grab" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleSelectPage(idx)
                        }}
                        className="text-slate-400 hover:text-blue-600 transition-colors"
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4 text-blue-600 fill-blue-50 dark:fill-blue-950" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {idx + 1}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {isCurrent && (
                        <span className="text-[10px] px-1 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-semibold">
                          Active
                        </span>
                      )}
                      {p.isBlank && (
                        <span className="text-[10px] px-1 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-medium">
                          Blank
                        </span>
                      )}
                      {p.rotation !== 0 && (
                        <span className="text-[10px] font-mono text-slate-400">
                          {p.rotation}°
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Thumbnail Card Preview */}
                  <div className="relative aspect-[3/4] p-3 flex items-center justify-center bg-slate-100/50 dark:bg-[#050814]/50 overflow-hidden">
                    <PageThumbnail
                      page={p}
                      pageIndex={idx}
                      sourceDocs={sourceDocs}
                      originalArrayBuffer={originalArrayBuffer}
                    />

                    {/* Hover Quick Actions */}
                    <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1 transition-opacity">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectPage(idx)
                          onClose()
                        }}
                        className="p-1.5 rounded-lg bg-white/90 text-slate-800 hover:bg-white text-xs font-semibold shadow-sm"
                        title="Jump to Edit Page"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          const newPages = pages.map((page, i) =>
                            i === idx
                              ? { ...page, rotation: ((page.rotation + 90) % 360 + 360) % 360 }
                              : page
                          )
                          onUpdatePagesAndAnnotations(newPages, annotations)
                        }}
                        className="p-1.5 rounded-lg bg-white/90 text-slate-800 hover:bg-white shadow-sm"
                        title="Rotate 90° CW"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Bottom Navigation & Actions */}
                  <div className="flex items-center justify-between px-2 py-1.5 border-t border-slate-100 dark:border-slate-800 text-[11px] bg-white dark:bg-[#0B1020]">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleMovePage(idx, 'left')
                        }}
                        disabled={idx === 0}
                        title="Move Left / Earlier"
                        className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-20"
                      >
                        <MoveLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleMovePage(idx, 'right')
                        }}
                        disabled={idx === pages.length - 1}
                        title="Move Right / Later"
                        className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-20"
                      >
                        <MoveRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          const originalPage = pages[idx]
                          const dupPage: PDFPageItem = {
                            ...originalPage,
                            id: `page-dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          }
                          const newPages = [...pages.slice(0, idx + 1), dupPage, ...pages.slice(idx + 1)]
                          const clonedAnns = annotations
                            .filter((a) => a.pageIndex === idx)
                            .map((a) => ({
                              ...a,
                              id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                              pageIndex: idx + 1,
                            }))
                          const shiftedAnns = annotations.map((a) =>
                            a.pageIndex > idx ? { ...a, pageIndex: a.pageIndex + 1 } : a
                          )
                          onUpdatePagesAndAnnotations(newPages, [...shiftedAnns, ...clonedAnns])
                        }}
                        title="Duplicate this page"
                        className="p-1 rounded text-slate-400 hover:text-blue-600 transition-colors"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (pages.length <= 1) {
                            setDialogError('Cannot delete the only page in the document.')
                            return
                          }
                          setConfirmDeleteTargets([idx])
                        }}
                        disabled={pages.length <= 1}
                        title="Delete this page"
                        className="p-1 rounded text-slate-400 hover:text-red-600 disabled:opacity-20 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* SUB-MODAL 1: ADD BLANK PAGE */}
        {activeDialog === 'addBlank' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
            <div className="w-full max-w-md p-6 rounded-2xl bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <FilePlus className="h-5 w-5 text-emerald-600" />
                  <span>Add Blank Page</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    insertRequestIdRef.current += 1
                    releasePendingInsertDoc()
                    setInsertedFile(null)
                    setActiveDialog('none')
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Preset Format */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Page Dimensions Preset
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setBlankPagePreset('a4-portrait')}
                    className={`p-2.5 rounded-xl border text-left font-medium transition-all ${
                      blankPagePreset === 'a4-portrait'
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-[#16203B]'
                    }`}
                  >
                    <div className="font-bold">A4 Portrait</div>
                    <div className="text-[11px] text-slate-500">595 × 842 pt</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlankPagePreset('a4-landscape')}
                    className={`p-2.5 rounded-xl border text-left font-medium transition-all ${
                      blankPagePreset === 'a4-landscape'
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-[#16203B]'
                    }`}
                  >
                    <div className="font-bold">A4 Landscape</div>
                    <div className="text-[11px] text-slate-500">842 × 595 pt</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlankPagePreset('letter-portrait')}
                    className={`p-2.5 rounded-xl border text-left font-medium transition-all ${
                      blankPagePreset === 'letter-portrait'
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-[#16203B]'
                    }`}
                  >
                    <div className="font-bold">US Letter</div>
                    <div className="text-[11px] text-slate-500">612 × 792 pt</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlankPagePreset('letter-landscape')}
                    className={`p-2.5 rounded-xl border text-left font-medium transition-all ${
                      blankPagePreset === 'letter-landscape'
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-[#16203B]'
                    }`}
                  >
                    <div className="font-bold">Letter Landscape</div>
                    <div className="text-[11px] text-slate-500">792 × 612 pt</div>
                  </button>
                </div>
              </div>

              {/* Insertion Position */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Insert Location
                </label>
                <select
                  value={blankInsertPos}
                  onChange={(e) => setBlankInsertPos(e.target.value as 'after' | 'before' | 'start' | 'end')}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                >
                  <option value="after">After Selected Page (Page {(selectedIndices[0] ?? currentPageIndex) + 1})</option>
                  <option value="before">Before Selected Page (Page {(selectedIndices[0] ?? currentPageIndex) + 1})</option>
                  <option value="start">At Document Beginning (Page 1)</option>
                  <option value="end">At Document End (Page {pages.length + 1})</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveDialog('none')}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteAddBlankPage}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                >
                  Insert Blank Page
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SUB-MODAL 2: INSERT PDF PAGES */}
        {activeDialog === 'insertPdf' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
            <div className="w-full max-w-md p-6 rounded-2xl bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <FilePlus className="h-5 w-5 text-blue-600" />
                  <span>Insert Pages from PDF</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    insertRequestIdRef.current += 1
                    releasePendingInsertDoc()
                    setInsertedFile(null)
                    setActiveDialog('none')
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {dialogError && (
                <div className="flex items-center gap-2 p-3 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl border border-red-200 dark:border-red-900/40">
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  <span>{dialogError}</span>
                </div>
              )}

              {/* Upload Input */}
              <div>
                <input
                  ref={insertFileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handleInsertFileSelected}
                  className="hidden"
                />
                {!insertedFile ? (
                  <button
                    type="button"
                    onClick={() => insertFileInputRef.current?.click()}
                    className="w-full p-6 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <FileText className="h-8 w-8 text-blue-500" />
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Choose PDF file to insert
                    </span>
                    <span className="text-[11px] text-slate-400">PDF documents up to 50MB</span>
                  </button>
                ) : (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="h-5 w-5 text-blue-600 flex-shrink-0" />
                      <div className="min-w-0 text-xs">
                        <div className="font-bold truncate text-slate-900 dark:text-white">
                          {insertedFile.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {insertedFilePageCount} pages detected
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        releasePendingInsertDoc()
                        setInsertedFile(null)
                        setInsertedFilePageCount(0)
                      }}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {insertedFile && insertNeedsPassword && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 space-y-2">
                  <label className="block text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Enter Document Password to Unlock "{insertedFile.name}"
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      value={insertPassword}
                      onChange={(e) => setInsertPassword(e.target.value)}
                      placeholder="Document password"
                      className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#11182D]"
                    />
                    <button
                      type="button"
                      onClick={() => analyzeInsertFile(insertedFile, insertPassword)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
                    >
                      Unlock
                    </button>
                  </div>
                </div>
              )}

              {insertedFile && !insertNeedsPassword && (
                <>
                  {/* Page Range */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Pages to Insert (e.g. "all" or "1-3, 5")
                    </label>
                    <input
                      type="text"
                      value={insertPageRange}
                      onChange={(e) => setInsertPageRange(e.target.value)}
                      placeholder="all or 1-3"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                    />
                  </div>

                  {/* Position */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Insert Location
                    </label>
                    <select
                      value={insertPdfPos}
                      onChange={(e) => setInsertPdfPos(e.target.value as 'after' | 'before' | 'start' | 'end')}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                    >
                      <option value="after">After Selected Page (Page {(selectedIndices[0] ?? currentPageIndex) + 1})</option>
                      <option value="before">Before Selected Page (Page {(selectedIndices[0] ?? currentPageIndex) + 1})</option>
                      <option value="start">At Document Beginning (Page 1)</option>
                      <option value="end">At Document End (Page {pages.length + 1})</option>
                    </select>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    releasePendingInsertDoc()
                    setActiveDialog('none')
                    setInsertedFile(null)
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteInsertPdf}
                  disabled={!insertedFile || isProcessing || (insertNeedsPassword && !insertPassword.trim())}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white shadow-sm"
                >
                  Insert Pages
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SUB-MODAL 3: MERGE PDFs */}
        {activeDialog === 'mergePdf' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
            <div className="w-full max-w-md p-6 rounded-2xl bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <Files className="h-5 w-5 text-indigo-600" />
                  <span>Merge Additional PDFs</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    insertRequestIdRef.current += 1
                    releasePendingInsertDoc()
                    setInsertedFile(null)
                    setActiveDialog('none')
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {dialogError && (
                <div className="flex items-center gap-2 p-3 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl border border-red-200 dark:border-red-900/40">
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  <span>{dialogError}</span>
                </div>
              )}

              <div>
                <input
                  ref={mergeFileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,application/pdf"
                  onChange={handleMergeFilesSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => mergeFileInputRef.current?.click()}
                  className="w-full p-4 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Files className="h-6 w-6 text-indigo-500" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    + Choose PDF files to merge
                  </span>
                </button>
              </div>

              {/* Selected files list */}
              {mergeFiles.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {mergeFiles.map((file, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-[#11182D] text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-indigo-600">{idx + 1}.</span>
                        <span className="truncate">{file.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMergeFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-red-600 p-1"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                All pages from selected files will be seamlessly appended to the end of the current document in your local memory.
              </p>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setActiveDialog('none')
                    setMergeFiles([])
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteMergePdfs}
                  disabled={mergeFiles.length === 0 || isProcessing}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white shadow-sm"
                >
                  Merge All into Document
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SUB-MODAL 4: SPLIT PDF */}
        {activeDialog === 'splitPdf' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
            <div className="w-full max-w-md p-6 rounded-2xl bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <Split className="h-5 w-5 text-purple-600" />
                  <span>Split PDF Document</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    insertRequestIdRef.current += 1
                    releasePendingInsertDoc()
                    setInsertedFile(null)
                    setActiveDialog('none')
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {dialogError && (
                <div className="flex items-center gap-2 p-3 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl border border-red-200 dark:border-red-900/40">
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  <span>{dialogError}</span>
                </div>
              )}

              {/* Split Mode Options */}
              <div className="space-y-2">
                <label
                  onClick={() => setSplitMode('atCurrent')}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                    splitMode === 'atCurrent'
                      ? 'border-purple-600 bg-purple-50/70 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <input
                    type="radio"
                    checked={splitMode === 'atCurrent'}
                    onChange={() => setSplitMode('atCurrent')}
                    className="mt-0.5"
                  />
                  <div className="text-xs">
                    <div className="font-bold">Split into 2 parts at page {(selectedIndices[0] ?? currentPageIndex) + 1}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Part 1: Pages 1 to {(selectedIndices[0] ?? currentPageIndex) + 1} • Part 2: Pages {(selectedIndices[0] ?? currentPageIndex) + 2} to {pages.length}
                    </div>
                  </div>
                </label>

                <label
                  onClick={() => setSplitMode('single')}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                    splitMode === 'single'
                      ? 'border-purple-600 bg-purple-50/70 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <input
                    type="radio"
                    checked={splitMode === 'single'}
                    onChange={() => setSplitMode('single')}
                    className="mt-0.5"
                  />
                  <div className="text-xs">
                    <div className="font-bold">Split into individual single-page PDFs</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Extracts each page as its own standalone PDF file ({pages.length} files)
                    </div>
                  </div>
                </label>

                <label
                  onClick={() => setSplitMode('custom')}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                    splitMode === 'custom'
                      ? 'border-purple-600 bg-purple-50/70 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <input
                    type="radio"
                    checked={splitMode === 'custom'}
                    onChange={() => setSplitMode('custom')}
                    className="mt-0.5"
                  />
                  <div className="text-xs flex-1">
                    <div className="font-bold">Split by custom page ranges</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                      Example: "1-2, 3-5, 6-8"
                    </div>
                    {splitMode === 'custom' && (
                      <input
                        type="text"
                        value={customSplitRanges}
                        onChange={(e) => setCustomSplitRanges(e.target.value)}
                        placeholder="1-2, 3-5"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                      />
                    )}
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveDialog('none')}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteSplitPdf}
                  disabled={isProcessing}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white shadow-sm"
                >
                  Split & Download
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SUB-MODAL 5: DELETE CONFIRMATION */}
        {confirmDeleteTargets && (
          <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
            <div className="w-full max-w-sm p-5 rounded-2xl bg-white dark:bg-[#0B1020] border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
              <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400 font-bold text-sm">
                <Trash2 className="h-5 w-5" />
                <span>
                  Delete {confirmDeleteTargets.length}{' '}
                  {confirmDeleteTargets.length === 1 ? 'Page' : 'Pages'}?
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                This removes the selected {confirmDeleteTargets.length === 1 ? 'page' : 'pages'} and its annotations from your active workspace (you can still undo with Ctrl+Z).
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTargets(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16203B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => executeDeleteTargets(confirmDeleteTargets)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-sm cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B1020]/80 text-xs">
          <div className="text-slate-500 dark:text-slate-400">
            Total Pages: <strong>{pages.length}</strong> • Click any thumbnail to select • Drag or use arrows to reorder
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs"
          >
            Done Organizing
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  )
}

/**
 * Renders an offscreen canvas thumbnail for a PDF page item
 */
const PageThumbnail: React.FC<{
  page: PDFPageItem
  pageIndex: number
  sourceDocs?: Record<string, SourcePdfDocument>
  originalArrayBuffer: ArrayBuffer
}> = ({ page, sourceDocs }) => {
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
      { rootMargin: '220px' }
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
        canvas.width = 120
        canvas.height = 160
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, 120, 160)
        setRendered(true)
      }
      return
    }

    const docToUse =
      (page.sourceDocId && sourceDocs?.[page.sourceDocId]?.pdfDoc) ||
      sourceDocs?.['primary']?.pdfDoc

    if (!docToUse) return

    renderPdfPageToCanvas(
      docToUse,
      page.originalIndex,
      page.rotation,
      0.2, // Small thumbnail scale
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
        console.warn('Thumbnail render warning:', err)
      })

    return () => {
      cancelled = true
    }
  }, [isVisible, page, sourceDocs])

  return (
    <div ref={containerRef} className="relative flex items-center justify-center w-full h-full">
      <canvas
        ref={canvasRef}
        className="max-w-full max-h-full object-contain shadow-xs bg-white rounded-xs"
      />
      {!rendered && !page.isBlank && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 dark:bg-[#11182D]">
          <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
        </div>
      )}
    </div>
  )
}
