import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe2,
  Heart,
  Info,
  Layers,
  RotateCcw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import {
  DECORATOR_PRESETS,
  DEFAULT_SAMPLE_TEXT,
  FANCY_FONT_STYLES,
  MAX_STYLING_PREVIEW_CHARS,
  SAMPLE_PRESETS,
  STYLE_CATEGORIES,
  applyCustomStudioStyle,
  checkPlatformLimits,
  getTextMetrics,
  inspectInputScripts,
  type CustomStylePreset,
  type FancyFontCategory,
  type FancyFontStyle,
} from '../../utils/fancyFont'

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document !== 'undefined' && document.createElement && document.execCommand) {
    try {
      const textArea = document.createElement('textarea')
      textArea.value = text
      textArea.style.position = 'fixed'
      textArea.style.left = '-999999px'
      textArea.style.top = '-999999px'
      textArea.setAttribute('readonly', '')
      document.body.appendChild(textArea)
      textArea.focus()
      textArea.select()
      const successful = document.execCommand('copy')
      document.body.removeChild(textArea)
      return successful
    } catch {
      return false
    }
  }
  return false
}

type FilterTab = 'All' | 'Favorites' | 'Recents' | FancyFontCategory

const FAVORITES_STORAGE_KEY = 'xw_fancy_favorites_v1'
const RECENTS_STORAGE_KEY = 'xw_fancy_recents_v1'
const PRESETS_STORAGE_KEY = 'xw_fancy_presets_v1'
const MAX_RECENTS = 12
const MAX_PRESETS = 20

const QUICK_SYMBOLS = ['✨', '★', '♥', '♛', '✿', '꧁', '꧂', '【', '】', '➤', '⚡', '❖']

function readStoredList<T>(key: string, validator: (item: unknown) => item is T): T[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(validator) : []
  } catch {
    return []
  }
}

function writeStoredList<T>(key: string, items: T[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(items))
  } catch {
    // Ignore storage quota or private browsing errors gracefully
  }
}

const isString = (x: unknown): x is string => typeof x === 'string'
const isCustomPreset = (x: unknown): x is CustomStylePreset =>
  typeof x === 'object' &&
  x !== null &&
  typeof (x as CustomStylePreset).id === 'string' &&
  typeof (x as CustomStylePreset).name === 'string' &&
  typeof (x as CustomStylePreset).baseStyleId === 'string' &&
  typeof (x as CustomStylePreset).decoratorId === 'string'

interface StyleCardProps {
  styleItem: FancyFontStyle
  previewSource: string
  isSampleMode: boolean
  isCopied: boolean
  isFavorite: boolean
  isSpotlight?: boolean
  onCopy: (text: string, style: FancyFontStyle) => void
  onToggleFavorite: (id: string) => void
}

const StyleCard = React.memo<StyleCardProps>(
  ({
    styleItem,
    previewSource,
    isSampleMode,
    isCopied,
    isFavorite,
    isSpotlight = false,
    onCopy,
    onToggleFavorite,
  }) => {
    const sourceText = isSampleMode ? styleItem.samplePreview : previewSource
    const { output, unsupportedChars } = isSampleMode
      ? { output: styleItem.samplePreview, unsupportedChars: [] }
      : styleItem.transform(sourceText)

    return (
      <article
        className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
          isSpotlight
            ? 'border-blue-500 bg-blue-50/40 dark:border-[#00DFFF] dark:bg-cyan-950/20 shadow-sm'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F19] hover:border-emerald-500/50 dark:hover:border-emerald-400/40 shadow-xs'
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-2 mb-2.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                  {styleItem.name}
                </h3>
                {isSpotlight && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white dark:bg-[#00DFFF] dark:text-[#050814]">
                    Random Pick
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-medium">
                  {styleItem.category}
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                    styleItem.scriptSupport === 'universal'
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                      : 'bg-slate-100 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {styleItem.scriptSupport === 'universal' ? 'All Scripts Safe' : 'Latin + Symbols'}
                </span>
                {styleItem.hasScreenReaderWarning && (
                  <span
                    title="Unicode mathematical glyphs may sound different in screen readers or fail on legacy fonts"
                    className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  >
                    Visual Unicode
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onToggleFavorite(styleItem.id)}
              aria-label={isFavorite ? `Remove ${styleItem.name} from favorites` : `Save ${styleItem.name} to favorites`}
              aria-pressed={isFavorite}
              className={`p-1.5 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                isFavorite
                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-500'
                  : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-500' : ''}`} />
            </button>
          </div>

          <div
            dir="auto"
            className="min-h-[54px] py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-[#11182D] border border-slate-100 dark:border-slate-800/80 text-slate-900 dark:text-slate-100 text-base break-words select-all leading-relaxed"
          >
            {output}
          </div>

          {styleItem.compatibilityNote && (
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {styleItem.compatibilityNote}
            </p>
          )}

          {unsupportedChars.length > 0 && !isSampleMode && (
            <div className="mt-1.5 flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
              <AlertCircle className="w-3 h-3 shrink-0" />
              <span>
                Preserved unchanged:{' '}
                <span className="font-mono">{unsupportedChars.slice(0, 6).join(' ')}</span>
              </span>
            </div>
          )}
        </div>

        <div className="pt-3 mt-2.5 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            {isSampleMode ? 'Sample preview' : `${output.length} UTF-16 chars`}
          </span>
          <button
            type="button"
            onClick={() => onCopy(output, styleItem)}
            aria-label={`Copy ${styleItem.name}`}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              isCopied
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-[#11182D] text-slate-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-600 dark:hover:text-emerald-400 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {isCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-white" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </article>
    )
  },
)
StyleCard.displayName = 'StyleCard'

export const FancyFontGenerator: React.FC = () => {
  const inputId = useId()
  const searchId = useId()

  const [inputText, setInputText] = useState<string>(DEFAULT_SAMPLE_TEXT)
  const [activeCategory, setActiveCategory] = useState<FilterTab>('All')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [copiedAll, setCopiedAll] = useState<boolean>(false)
  const [copyToast, setCopyToast] = useState<string | null>(null)

  // Persistent Favorites, Recents & Custom Presets
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    readStoredList(FAVORITES_STORAGE_KEY, isString),
  )
  const [recentIds, setRecentIds] = useState<string[]>(() =>
    readStoredList(RECENTS_STORAGE_KEY, isString),
  )
  const [savedPresets, setSavedPresets] = useState<CustomStylePreset[]>(() =>
    readStoredList(PRESETS_STORAGE_KEY, isCustomPreset),
  )

  // Random Style Spotlight
  const [randomStyleId, setRandomStyleId] = useState<string | null>(null)

  // Unified Custom Studio Composer (Decorator + Prefix/Suffix + Presets)
  const [showStudioComposer, setShowStudioComposer] = useState<boolean>(false)
  const [composerBaseId, setComposerBaseId] = useState<string>('bold-sans')
  const [composerDecoratorId, setComposerDecoratorId] = useState<string>('stars-sparkles')
  const [customPrefix, setCustomPrefix] = useState<string>('')
  const [customSuffix, setCustomSuffix] = useState<string>('')
  const [presetNameDraft, setPresetNameDraft] = useState<string>('')
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copyAllTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
      if (copyAllTimerRef.current) clearTimeout(copyAllTimerRef.current)
    }
  }, [])

  useEffect(() => {
    writeStoredList(FAVORITES_STORAGE_KEY, favoriteIds)
  }, [favoriteIds])

  useEffect(() => {
    writeStoredList(RECENTS_STORAGE_KEY, recentIds)
  }, [recentIds])

  useEffect(() => {
    writeStoredList(PRESETS_STORAGE_KEY, savedPresets)
  }, [savedPresets])

  const recordRecentStyle = useCallback((id: string) => {
    setRecentIds((prev) => [id, ...prev.filter((item) => item !== id)].slice(0, MAX_RECENTS))
  }, [])

  const notifyCopy = useCallback((label: string, id: string) => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setCopiedId(id)
    setCopyToast(`Copied ${label} to clipboard`)
    copyTimerRef.current = setTimeout(() => setCopiedId(null), 1800)
    toastTimerRef.current = setTimeout(() => setCopyToast(null), 2200)
  }, [])

  const handleCopyStyle = useCallback(
    async (text: string, styleItem: FancyFontStyle) => {
      const ok = await copyTextToClipboard(text)
      if (ok) {
        recordRecentStyle(styleItem.id)
        notifyCopy(styleItem.name, styleItem.id)
      }
    },
    [notifyCopy, recordRecentStyle],
  )

  const handleCopyPlain = useCallback(
    async (text: string, id: string, label: string) => {
      if (!text) return
      const ok = await copyTextToClipboard(text)
      if (ok) {
        notifyCopy(label, id)
      }
    },
    [notifyCopy],
  )

  const handleToggleFavorite = useCallback((id: string) => {
    setFavoriteIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev]))
  }, [])

  const metrics = useMemo(() => getTextMetrics(inputText), [inputText])
  const scriptInfo = useMemo(() => inspectInputScripts(inputText), [inputText])
  const isTruncatedForPreview = inputText.length > MAX_STYLING_PREVIEW_CHARS
  const previewSource = useMemo(
    () => (isTruncatedForPreview ? inputText.slice(0, MAX_STYLING_PREVIEW_CHARS) : inputText),
    [inputText, isTruncatedForPreview],
  )
  const isSampleMode = inputText.trim().length === 0

  const customComposed = useMemo(() => {
    if (!showStudioComposer) return { output: previewSource, unsupportedChars: [] }
    return applyCustomStudioStyle(isSampleMode ? DEFAULT_SAMPLE_TEXT : previewSource, {
      baseStyleId: composerBaseId === 'none' ? undefined : composerBaseId,
      decoratorId: composerDecoratorId,
      customPrefix,
      customSuffix,
    })
  }, [showStudioComposer, isSampleMode, previewSource, composerBaseId, composerDecoratorId, customPrefix, customSuffix])

  // Check platform character limits against either custom studio output (if open) or raw input
  const limitTargetText = showStudioComposer && !isSampleMode ? customComposed.output : inputText
  const platformLimits = useMemo(() => checkPlatformLimits(limitTargetText), [limitTargetText])

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds])
  const recentSet = useMemo(() => new Set(recentIds), [recentIds])

  const filteredStyles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matches = FANCY_FONT_STYLES.filter((style) => {
      if (activeCategory === 'Favorites' && !favoriteSet.has(style.id)) return false
      if (activeCategory === 'Recents' && !recentSet.has(style.id)) return false
      if (
        activeCategory !== 'All' &&
        activeCategory !== 'Favorites' &&
        activeCategory !== 'Recents' &&
        style.category !== activeCategory
      ) {
        return false
      }
      if (!q) return true
      return (
        style.name.toLowerCase().includes(q) ||
        style.category.toLowerCase().includes(q) ||
        style.keywords.some((kw) => kw.toLowerCase().includes(q))
      )
    })

    if (activeCategory === 'Recents') {
      const rank = new Map(recentIds.map((id, i) => [id, i]))
      return [...matches].sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999))
    }
    return matches
  }, [activeCategory, searchQuery, favoriteSet, recentSet, recentIds])

  const handleCopyAll = useCallback(async () => {
    if (isSampleMode || filteredStyles.length === 0) return
    const payload = filteredStyles
      .map((style) => `[${style.name}]\n${style.transform(previewSource).output}`)
      .join('\n\n')
    const ok = await copyTextToClipboard(payload)
    if (ok) {
      if (copyAllTimerRef.current) clearTimeout(copyAllTimerRef.current)
      setCopiedAll(true)
      setCopyToast(`Copied ${filteredStyles.length} styled results`)
      copyAllTimerRef.current = setTimeout(() => setCopiedAll(false), 2000)
    }
  }, [isSampleMode, filteredStyles, previewSource])

  const handlePickRandomStyle = useCallback(() => {
    const pool =
      scriptInfo.hasNonLatin && !scriptInfo.hasLatin
        ? FANCY_FONT_STYLES.filter((s) => s.scriptSupport === 'universal')
        : FANCY_FONT_STYLES
    const candidates = pool.length > 1 ? pool.filter((s) => s.id !== randomStyleId) : pool
    const picked = candidates[Math.floor(Math.random() * candidates.length)]
    if (picked) {
      setRandomStyleId(picked.id)
      recordRecentStyle(picked.id)
    }
  }, [scriptInfo.hasNonLatin, scriptInfo.hasLatin, randomStyleId, recordRecentStyle])

  const randomStyle = useMemo(
    () => (randomStyleId ? FANCY_FONT_STYLES.find((s) => s.id === randomStyleId) ?? null : null),
    [randomStyleId],
  )

  const handleSaveCustomPreset = () => {
    const name = presetNameDraft.trim() || `Preset #${savedPresets.length + 1}`
    const next: CustomStylePreset = {
      id: `preset-${Date.now()}`,
      name,
      baseStyleId: composerBaseId,
      decoratorId: composerDecoratorId,
      customPrefix,
      customSuffix,
      createdAt: Date.now(),
    }
    setSavedPresets((prev) => [next, ...prev].slice(0, MAX_PRESETS))
    setPresetNameDraft('')
  }

  const handleApplyPreset = (preset: CustomStylePreset) => {
    setComposerBaseId(preset.baseStyleId)
    setComposerDecoratorId(preset.decoratorId)
    setCustomPrefix(preset.customPrefix)
    setCustomSuffix(preset.customSuffix)
    setShowStudioComposer(true)
  }

  const handleDeletePreset = (id: string) => {
    setSavedPresets((prev) => prev.filter((p) => p.id !== id))
  }

  const handleResetAll = () => {
    setInputText(DEFAULT_SAMPLE_TEXT)
    setActiveCategory('All')
    setSearchQuery('')
    setRandomStyleId(null)
    setComposerBaseId('bold-sans')
    setComposerDecoratorId('stars-sparkles')
    setCustomPrefix('')
    setCustomSuffix('')
  }

  return (
    <div className="w-full space-y-6">
      {/* Screen-reader / visual copy confirmation toast */}
      <div aria-live="polite" className="sr-only">
        {copyToast || ''}
      </div>
      {copyToast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{copyToast}</span>
        </div>
      )}

      {/* 1. Primary Input & Action Studio Card */}
      <section className="xw-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label htmlFor={inputId} className="text-sm font-bold text-slate-900 dark:text-white">
              Input Text
            </label>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700 dark:text-[#00DFFF] font-semibold">
              {FANCY_FONT_STYLES.length} Unicode Styles
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{metrics.characters} graphemes</span>
            <span>•</span>
            <span>{metrics.words} words</span>
            <span>•</span>
            <span>{inputText.length} UTF-16</span>
            <span>•</span>
            <span>{metrics.bytes} B</span>
          </div>
        </div>

        <div className="relative">
          <textarea
            id={inputId}
            dir="auto"
            rows={3}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type English, বাংলা, العربية, हिन्दी, 日本語, 한국어, emoji 🚀, or combining accents..."
            className="w-full px-4 py-3 bg-slate-50 dark:bg-[#11182D] border border-slate-300 dark:border-slate-700/80 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:focus:ring-[#00DFFF] text-base resize-y transition-colors pr-10"
          />
          {inputText && (
            <button
              type="button"
              onClick={() => setInputText('')}
              aria-label="Clear text input"
              className="absolute right-3 top-3 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Script Detection & Multilingual Compatibility Advisory */}
        {inputText.trim() && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#11182D]/60 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
              <Globe2 className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
              <span className="font-medium">
                Detected: {scriptInfo.scripts.length > 0 ? scriptInfo.scripts.join(', ') : 'Punctuation / Symbols'}
              </span>
              {scriptInfo.hasNonLatin && (
                <span className="text-slate-500 dark:text-slate-400">
                  — {scriptInfo.hasRtl ? 'RTL / ' : ''}Non-Latin glyphs are preserved untouched cleanly; try <strong>International</strong> frames for best shaping.
                </span>
              )}
            </div>
            {scriptInfo.hasNonLatin && activeCategory !== 'International' && (
              <button
                type="button"
                onClick={() => setActiveCategory('International')}
                className="text-xs font-semibold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer shrink-0"
              >
                Show International Styles
              </button>
            )}
          </div>
        )}

        {isTruncatedForPreview && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Large input ({inputText.length.toLocaleString()} chars): live style previews are capped to the first{' '}
              {MAX_STYLING_PREVIEW_CHARS.toLocaleString()} characters so the interface remains responsive.
            </span>
          </div>
        )}

        {/* Quick Actions & Samples */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-1.5">
            {SAMPLE_PRESETS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => setInputText(sample.text)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#11182D] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>{sample.label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePickRandomStyle}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-[#00DFFF] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Random Style</span>
            </button>

            <button
              type="button"
              onClick={() => setShowStudioComposer((prev) => !prev)}
              aria-expanded={showStudioComposer}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                showStudioComposer
                  ? 'bg-purple-600 text-white border-purple-600'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#11182D] text-slate-700 dark:text-slate-200 hover:border-purple-400'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Custom Composer</span>
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#11182D] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={() => setInputText('')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#11182D] hover:bg-rose-50 dark:hover:bg-rose-950/30 text-slate-700 dark:text-slate-300 hover:text-rose-600 text-xs font-medium transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>

            <button
              type="button"
              onClick={handleCopyAll}
              disabled={isSampleMode || filteredStyles.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {copiedAll ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied All!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy All ({filteredStyles.length})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* 2. Platform Character Limit Checker + Compatibility Disclosure */}
      <section className="xw-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
            <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              Platform Limit Checker ({showStudioComposer && !isSampleMode ? 'Custom Composer Output' : 'Input Text'})
            </span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Plane-1 Unicode letters count as 2 UTF-16 units on most social counters
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {platformLimits.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border px-3 py-2 text-xs ${
                item.status === 'over'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  : item.status === 'near'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#11182D]/60 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="font-semibold truncate">{item.platform}</div>
              <div className="mt-1 flex items-center justify-between text-[11px] font-mono">
                <span>
                  {item.used}/{item.limit}
                </span>
                <span>{item.status === 'over' ? `-${Math.abs(item.remaining)}` : `${item.remaining} left`}</span>
              </div>
              <div className="mt-1.5 h-1 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    item.status === 'over'
                      ? 'bg-rose-500'
                      : item.status === 'near'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${item.percent}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-blue-500" />
          <span>
            <strong>Accessibility & Unicode Note:</strong> Styled outputs are Unicode character substitutions and combining marks, not installable font files. Screen readers may read mathematical glyphs literally (e.g., “Mathematical Bold Capital A”), so keep passwords, login handles, and accessibility-critical headings in standard plain text.
          </span>
        </div>
      </section>

      {/* 3. Custom Studio Composer (Symbol Decorators, Prefix/Suffix, Custom Presets) */}
      {showStudioComposer && (
        <section
          aria-label="Custom Style Composer"
          className="xw-surface p-5 space-y-4 border-purple-500/30 dark:border-purple-400/30"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Custom Symbol Decorator & Preset Builder
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowStudioComposer(false)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            >
              Hide Composer
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Base Unicode Style
              </label>
              <select
                value={composerBaseId}
                onChange={(e) => setComposerBaseId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D] text-slate-900 dark:text-slate-100"
              >
                <option value="none">Plain (Keep Native Script Unchanged)</option>
                {FANCY_FONT_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.category})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Symbol Frame / Decorator
              </label>
              <select
                value={composerDecoratorId}
                onChange={(e) => setComposerDecoratorId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D] text-slate-900 dark:text-slate-100"
              >
                {DECORATOR_PRESETS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.group}: {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Custom Prefix
              </label>
              <input
                type="text"
                value={customPrefix}
                onChange={(e) => setCustomPrefix(e.target.value)}
                placeholder="e.g. ★ "
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D] text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Custom Suffix
              </label>
              <input
                type="text"
                value={customSuffix}
                onChange={(e) => setCustomSuffix(e.target.value)}
                placeholder="e.g.  ★"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D] text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Quick Symbol Chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500 dark:text-slate-400 mr-1">Add Symbol Pair:</span>
            {QUICK_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => {
                  setCustomPrefix((p) => `${p}${sym} `)
                  setCustomSuffix((s) => ` ${sym}${s}`)
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#11182D] hover:border-purple-400 cursor-pointer"
              >
                {sym}
              </button>
            ))}
          </div>

          {/* Live Custom Result + Save Preset */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#11182D] p-3.5 space-y-3">
            <div dir="auto" className="text-base text-slate-900 dark:text-white break-words select-all">
              {customComposed.output}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={presetNameDraft}
                  onChange={(e) => setPresetNameDraft(e.target.value)}
                  placeholder="Preset name (e.g. Bio Header)"
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F19] text-xs text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomPreset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Save Preset</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleCopyPlain(customComposed.output, 'custom-composer', 'Custom Style')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                {copiedId === 'custom-composer' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === 'custom-composer' ? 'Copied!' : 'Copy Custom Style'}</span>
              </button>
            </div>
          </div>

          {/* Saved Custom Presets */}
          {savedPresets.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Saved Custom Presets ({savedPresets.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {savedPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F19] px-2.5 py-1 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="font-semibold text-slate-800 dark:text-slate-200 hover:text-purple-600 dark:hover:text-purple-400 cursor-pointer"
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePreset(preset.id)}
                      aria-label={`Delete preset ${preset.name}`}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4. Random Spotlight Card */}
      {randomStyle && (
        <section aria-label="Random Style Spotlight" className="space-y-2">
          <StyleCard
            styleItem={randomStyle}
            previewSource={previewSource}
            isSampleMode={isSampleMode}
            isCopied={copiedId === randomStyle.id}
            isFavorite={favoriteSet.has(randomStyle.id)}
            isSpotlight
            onCopy={handleCopyStyle}
            onToggleFavorite={handleToggleFavorite}
          />
        </section>
      )}

      {/* 5. Category Tabs & Search Filter */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div role="tablist" aria-label="Style Categories" className="flex items-center gap-1.5 flex-wrap">
          {STYLE_CATEGORIES.map((cat) => {
            const isSelected = activeCategory === cat
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                  isSelected
                    ? 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500'
                    : 'bg-white dark:bg-[#0B0F19] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                {cat}
              </button>
            )
          })}

          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'Favorites'}
            onClick={() => setActiveCategory('Favorites')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
              activeCategory === 'Favorites'
                ? 'bg-amber-500 text-white border-amber-500'
                : 'bg-white dark:bg-[#0B0F19] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-400'
            }`}
          >
            <Heart className="w-3 h-3" />
            <span>Favorites ({favoriteIds.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'Recents'}
            onClick={() => setActiveCategory('Recents')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
              activeCategory === 'Recents'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white dark:bg-[#0B0F19] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-blue-400'
            }`}
          >
            <Clock className="w-3 h-3" />
            <span>Recents ({recentIds.length})</span>
          </button>
        </div>

        <div className="relative min-w-[230px]">
          <label htmlFor={searchId} className="sr-only">
            Search Unicode styles
          </label>
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            id={searchId}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, category, or script..."
            className="w-full pl-8 pr-8 py-2 bg-white dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search query"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 6. Results Header + Grid / Empty States */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 px-1">
          <span>
            Showing <strong>{filteredStyles.length}</strong> of {FANCY_FONT_STYLES.length} styles
            {isSampleMode ? ' (Sample preview mode — enter text above to customize)' : ''}
          </span>
          <span className="flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            Client-Side Grapheme-Safe Unicode
          </span>
        </div>

        {filteredStyles.length === 0 ? (
          <div className="xw-surface p-8 text-center space-y-3">
            <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {activeCategory === 'Favorites'
                ? 'No Favorite Styles Saved Yet'
                : activeCategory === 'Recents'
                ? 'No Recently Copied Styles Yet'
                : `No Unicode Styles Found Matching "${searchQuery}"`}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {activeCategory === 'Favorites'
                ? 'Click the star icon on any style card to save it here for instant reuse.'
                : activeCategory === 'Recents'
                ? 'Copy any style card below and it will appear automatically in Recents.'
                : 'Try searching by category (Classic, Decorative, Text Effects, Social Media, International) or reset filters.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveCategory('All')
                setSearchQuery('')
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              Show All {FANCY_FONT_STYLES.length} Styles
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredStyles.map((style) => (
              <StyleCard
                key={style.id}
                styleItem={style}
                previewSource={previewSource}
                isSampleMode={isSampleMode}
                isCopied={copiedId === style.id}
                isFavorite={favoriteSet.has(style.id)}
                onCopy={handleCopyStyle}
                onToggleFavorite={handleToggleFavorite}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
