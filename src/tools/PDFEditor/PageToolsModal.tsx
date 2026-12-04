import React, { useState, useEffect } from 'react'
import { X, Hash, AlignCenter, Crop, Check, RotateCcw } from 'lucide-react'
import type {
  HeaderFooterSettings,
  PDFPageItem,
  PageCropMargins,
  PageNumberSettings,
} from './types'
import { PAGE_SIZE_PRESETS } from './pdfUtilitiesEngine'
import { ModalPortal } from './ModalPortal'

type PageToolsTab = 'numbers' | 'headers' | 'crop'

interface PageToolsModalProps {
  isOpen: boolean
  initialTab?: PageToolsTab
  onClose: () => void
  currentPageIndex: number
  pages: PDFPageItem[]
  pageNumbers: PageNumberSettings
  onSavePageNumbers: (settings: PageNumberSettings) => void
  headerFooter: HeaderFooterSettings
  onSaveHeaderFooter: (settings: HeaderFooterSettings) => void
  onApplyPageGeometry: (
    scope: 'current' | 'all',
    crop?: PageCropMargins,
    marginPt?: number,
    targetPageSize?: { width: number; height: number; label?: string }
  ) => void
  onResetPageGeometry: (scope: 'current' | 'all') => void
}

export const PageToolsModal: React.FC<PageToolsModalProps> = ({
  isOpen,
  initialTab = 'numbers',
  onClose,
  currentPageIndex,
  pages,
  pageNumbers,
  onSavePageNumbers,
  headerFooter,
  onSaveHeaderFooter,
  onApplyPageGeometry,
  onResetPageGeometry,
}) => {
  const [activeTab, setActiveTab] = useState<PageToolsTab>(initialTab)
  const [prevInitialTab, setPrevInitialTab] = useState<PageToolsTab>(initialTab)
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab)
    setActiveTab(initialTab)
  }

  const [pnDraft, setPnDraft] = useState<PageNumberSettings>(() => pageNumbers)
  const [hfDraft, setHfDraft] = useState<HeaderFooterSettings>(() => headerFooter)

  const currentPage = pages[currentPageIndex]
  const [geoScope, setGeoScope] = useState<'current' | 'all'>('current')
  const [cropTop, setCropTop] = useState<number>(() => Math.round((currentPage?.crop?.top || 0) * 100))
  const [cropRight, setCropRight] = useState<number>(() => Math.round((currentPage?.crop?.right || 0) * 100))
  const [cropBottom, setCropBottom] = useState<number>(() => Math.round((currentPage?.crop?.bottom || 0) * 100))
  const [cropLeft, setCropLeft] = useState<number>(() => Math.round((currentPage?.crop?.left || 0) * 100))
  const [marginPt, setMarginPt] = useState<number>(() => currentPage?.marginPt || 0)
  const [selectedSizeId, setSelectedSizeId] = useState<string>('keep')

  useEffect(() => {
    if (!isOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleApplyAll = () => {
    onSavePageNumbers(pnDraft)
    onSaveHeaderFooter(hfDraft)
    if (activeTab === 'crop') {
      const hasCrop = cropTop > 0 || cropRight > 0 || cropBottom > 0 || cropLeft > 0
      const crop: PageCropMargins | undefined = hasCrop
        ? {
            top: Math.min(0.45, cropTop / 100),
            right: Math.min(0.45, cropRight / 100),
            bottom: Math.min(0.45, cropBottom / 100),
            left: Math.min(0.45, cropLeft / 100),
          }
        : undefined
      const preset = PAGE_SIZE_PRESETS.find((p) => p.id === selectedSizeId)
      const targetSize = preset
        ? { width: preset.width, height: preset.height, label: preset.label }
        : undefined
      onApplyPageGeometry(geoScope, crop, marginPt > 0 ? marginPt : undefined, targetSize)
    }
    onClose()
  }

  return (
    <ModalPortal>
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#0B1020] rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] overflow-hidden text-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#050814]/60">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              PDF Utilities: Page Numbers, Headers & Crop
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add dynamic page numbers, headers/footers, crop margins, or resize pages locally.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1020] overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('numbers')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold cursor-pointer ${
              activeTab === 'numbers'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#16203B]'
            }`}
          >
            <Hash className="h-3.5 w-3.5" />
            <span>Page Numbers{pnDraft.enabled ? ' (ON)' : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('headers')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold cursor-pointer ${
              activeTab === 'headers'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#16203B]'
            }`}
          >
            <AlignCenter className="h-3.5 w-3.5" />
            <span>Headers & Footers{hfDraft.enabled ? ' (ON)' : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('crop')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold cursor-pointer ${
              activeTab === 'crop'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#16203B]'
            }`}
          >
            <Crop className="h-3.5 w-3.5" />
            <span>Crop, Margins & Size</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {activeTab === 'numbers' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#11182D]/40">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Enable Page Numbers
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Automatically stamps page numbers across the document with live canvas preview.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={pnDraft.enabled}
                  onChange={(e) => setPnDraft((p) => ({ ...p, enabled: e.target.checked }))}
                  className="h-4 w-4 text-blue-600 rounded cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Position
                  </label>
                  <select
                    value={pnDraft.position}
                    onChange={(e) =>
                      setPnDraft((p) => ({
                        ...p,
                        position: e.target.value as PageNumberSettings['position'],
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                  >
                    <option value="bottom-center">Bottom Center</option>
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-center">Top Center</option>
                    <option value="top-right">Top Right</option>
                    <option value="top-left">Top Left</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Number Format
                  </label>
                  <select
                    value={pnDraft.format}
                    onChange={(e) =>
                      setPnDraft((p) => ({
                        ...p,
                        format: e.target.value as PageNumberSettings['format'],
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                  >
                    <option value="page-n-of-total">Page 1 of {pages.length}</option>
                    <option value="n-of-total">1 / {pages.length}</option>
                    <option value="page-n">Page 1</option>
                    <option value="number">1</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Start Number
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    value={pnDraft.startNumber}
                    onChange={(e) =>
                      setPnDraft((p) => ({ ...p, startNumber: Math.max(1, Number(e.target.value) || 1) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Font Size ({pnDraft.fontSize}px) & Margin ({pnDraft.marginPt}pt)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={8}
                      max={28}
                      value={pnDraft.fontSize}
                      onChange={(e) =>
                        setPnDraft((p) => ({ ...p, fontSize: Math.max(8, Math.min(28, Number(e.target.value) || 11)) }))
                      }
                      className="w-1/2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                    />
                    <input
                      type="number"
                      min={10}
                      max={96}
                      value={pnDraft.marginPt}
                      onChange={(e) =>
                        setPnDraft((p) => ({ ...p, marginPt: Math.max(10, Math.min(96, Number(e.target.value) || 24)) }))
                      }
                      className="w-1/2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                    />
                  </div>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 font-medium">
                <input
                  type="checkbox"
                  checked={pnDraft.skipFirstPage}
                  onChange={(e) => setPnDraft((p) => ({ ...p, skipFirstPage: e.target.checked }))}
                  className="h-4 w-4 rounded text-blue-600"
                />
                <span>Skip Page 1 (cover page)</span>
              </label>
            </div>
          )}

          {activeTab === 'headers' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#11182D]/40">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Enable Headers & Footers
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Supports tokens <code className="font-mono">{'{page}'}</code>,{' '}
                    <code className="font-mono">{'{total}'}</code>, and{' '}
                    <code className="font-mono">{'{date}'}</code>.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={hfDraft.enabled}
                  onChange={(e) => setHfDraft((p) => ({ ...p, enabled: e.target.checked }))}
                  className="h-4 w-4 text-indigo-600 rounded cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Header Left"
                  value={hfDraft.headerLeft}
                  onChange={(e) => setHfDraft((p) => ({ ...p, headerLeft: e.target.value }))}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                />
                <input
                  type="text"
                  placeholder="Header Center"
                  value={hfDraft.headerCenter}
                  onChange={(e) => setHfDraft((p) => ({ ...p, headerCenter: e.target.value }))}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                />
                <input
                  type="text"
                  placeholder="Header Right (e.g. {date})"
                  value={hfDraft.headerRight}
                  onChange={(e) => setHfDraft((p) => ({ ...p, headerRight: e.target.value }))}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Footer Left (e.g. Confidential)"
                  value={hfDraft.footerLeft}
                  onChange={(e) => setHfDraft((p) => ({ ...p, footerLeft: e.target.value }))}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                />
                <input
                  type="text"
                  placeholder="Footer Center"
                  value={hfDraft.footerCenter}
                  onChange={(e) => setHfDraft((p) => ({ ...p, footerCenter: e.target.value }))}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                />
                <input
                  type="text"
                  placeholder="Footer Right ({page}/{total})"
                  value={hfDraft.footerRight}
                  onChange={(e) => setHfDraft((p) => ({ ...p, footerRight: e.target.value }))}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 font-medium">
                <input
                  type="checkbox"
                  checked={hfDraft.skipFirstPage}
                  onChange={(e) => setHfDraft((p) => ({ ...p, skipFirstPage: e.target.checked }))}
                  className="h-4 w-4 rounded text-indigo-600"
                />
                <span>Skip Page 1</span>
              </label>
            </div>
          )}

          {activeTab === 'crop' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#11182D]/40">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Apply Geometry To:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setGeoScope('current')}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                      geoScope === 'current'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-[#0B1020] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    Current Page ({currentPageIndex + 1})
                  </button>
                  <button
                    type="button"
                    onClick={() => setGeoScope('all')}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                      geoScope === 'all'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-[#0B1020] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    All Pages ({pages.length})
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Crop Top ({cropTop}%)</label>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={cropTop}
                    onChange={(e) => setCropTop(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Crop Bottom ({cropBottom}%)</label>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={cropBottom}
                    onChange={(e) => setCropBottom(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Crop Left ({cropLeft}%)</label>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={cropLeft}
                    onChange={(e) => setCropLeft(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Crop Right ({cropRight}%)</label>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={cropRight}
                    onChange={(e) => setCropRight(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Add White Margins ({marginPt} pt)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={72}
                    step={4}
                    value={marginPt}
                    onChange={(e) => setMarginPt(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Normalize Page Size
                  </label>
                  <select
                    value={selectedSizeId}
                    onChange={(e) => setSelectedSizeId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                  >
                    <option value="keep">Keep Original Page Dimensions</option>
                    {PAGE_SIZE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setCropTop(0)
                    setCropRight(0)
                    setCropBottom(0)
                    setCropLeft(0)
                    setMarginPt(0)
                    setSelectedSizeId('keep')
                    onResetPageGeometry(geoScope)
                  }}
                  className="inline-flex items-center gap-1.5 text-slate-500 hover:text-rose-600 font-semibold cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Page Geometry</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#050814]/60">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#16203B] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApplyAll}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-md cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>Apply Changes</span>
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  )
}
