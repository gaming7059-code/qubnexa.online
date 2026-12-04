import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import {
  Upload,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Download,
  Sparkles,
  Smartphone,
  AlertCircle,
  CheckCircle2,
  Info,
  ShieldCheck,
  FileVideo,
  Image as ImageIcon,
  X,
  Grid,
  Crosshair,
  Ruler,
  Tag,
  SlidersHorizontal,
  Layers,
  Maximize2,
  Minimize2,
  Plus,
  Trash2,
  RefreshCw,
  RotateCcw,
  Move,
  Eye,
  EyeOff,
} from 'lucide-react'
import type {
  SocialPlatformId,
  PlatformCategory,
  AspectRatioType,
  OverlayMode,
  VideoFitMode,
  MediaType,
  MediaTransform,
  StageBackgroundMode,
  ExportFileFormat,
  ExportMode,
  ObstructionZone,
  ObstructionAnchor,
  GuideToggles,
  ZoneSeverity,
} from './types'
import { PLATFORMS_DATA, PLATFORM_CATEGORIES } from './platformsData'
import { PlatformUiOverlay } from './PlatformUiOverlay'
import {
  MIN_CANVAS_DIM,
  MAX_CANVAS_DIM,
  clampCanvasDimension,
  downloadSafeZoneExport,
} from './safeZoneCanvas'

const DEFAULT_MEDIA_TRANSFORM: MediaTransform = { scale: 1, offsetX: 0, offsetY: 0 }

const ASPECT_RATIO_PRESETS: Array<{ id: AspectRatioType | 'preset'; label: string; w?: number; h?: number }> = [
  { id: 'preset', label: 'Preset Default' },
  { id: '9:16', label: '9:16 Vertical (1080×1920)', w: 1080, h: 1920 },
  { id: '16:9', label: '16:9 Landscape (1920×1080)', w: 1920, h: 1080 },
  { id: '4:5', label: '4:5 Portrait (1080×1350)', w: 1080, h: 1350 },
  { id: '1:1', label: '1:1 Square (1080×1080)', w: 1080, h: 1080 },
  { id: '3:4', label: '3:4 Portrait (900×1200)', w: 900, h: 1200 },
  { id: '2:3', label: '2:3 Pin (1000×1500)', w: 1000, h: 1500 },
  { id: '3:1', label: '3:1 Header (1500×500)', w: 1500, h: 500 },
  { id: '4:1', label: '4:1 Banner (1584×396)', w: 1584, h: 396 },
  { id: 'custom', label: 'Custom Ratio' },
]

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundColor: '#11182D',
  backgroundImage:
    'linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)',
  backgroundSize: '20px 20px',
  backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
}

export const SocialVideoSafeZonePreview: React.FC = () => {
  // Navigation & Hierarchy State
  const [activeCategory, setActiveCategory] = useState<PlatformCategory>('all')
  const [selectedPlatformId, setSelectedPlatformId] = useState<SocialPlatformId>('tiktok')
  const [selectedFormatId, setSelectedFormatId] = useState<string>('tiktok-video')

  const currentPlatform = PLATFORMS_DATA[selectedPlatformId] || PLATFORMS_DATA.tiktok
  const currentFormat = useMemo(() => {
    return (
      currentPlatform.formats.find((f) => f.id === selectedFormatId) ||
      currentPlatform.formats[0]
    )
  }, [currentPlatform, selectedFormatId])

  // Canvas Dimensions & Aspect Ratio State
  const [customWidth, setCustomWidth] = useState<number>(1080)
  const [customHeight, setCustomHeight] = useState<number>(1920)
  const [widthDraft, setWidthDraft] = useState<string>('1080')
  const [heightDraft, setHeightDraft] = useState<string>('1920')
  const [selectedRatioPreset, setSelectedRatioPreset] = useState<AspectRatioType | 'preset'>('preset')
  const [customPlatformName, setCustomPlatformName] = useState<string>('Custom Project')

  // Live Editable Safe Margins & Obstruction Zones
  const [safeMargins, setSafeMargins] = useState(() => ({ ...PLATFORMS_DATA.tiktok.formats[0].safeArea }))
  const [cautionBuffer, setCautionBuffer] = useState<number>(PLATFORMS_DATA.tiktok.formats[0].cautionBufferPercent)
  const [zones, setZones] = useState<ObstructionZone[]>(() =>
    PLATFORMS_DATA.tiktok.formats[0].obstructionZones.map((z) => ({ ...z }))
  )

  // View, Guides & Stage Background Settings
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('both')
  const [fitMode, setFitMode] = useState<VideoFitMode>('cover')
  const [overlayOpacity, setOverlayOpacity] = useState<number>(85)
  const [backgroundMode, setBackgroundMode] = useState<StageBackgroundMode>('dark')
  const [customBgColor, setCustomBgColor] = useState<string>('#0F172A')
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false)
  const [guides, setGuides] = useState<GuideToggles>({
    ruleOfThirds: false,
    centerCrosshair: true,
    marginLines: false,
    labels: true,
  })

  // Export Settings & Status
  const [downloadTransparent, setDownloadTransparent] = useState<boolean>(true)
  const [exportFileFormat, setExportFileFormat] = useState<ExportFileFormat>('png')
  const [exportMode, setExportMode] = useState<ExportMode>('template')
  const [isExporting, setIsExporting] = useState<boolean>(false)
  const [exportStatus, setExportStatus] = useState<string | null>(null)

  // Media (Image or Video) State
  const [mediaFile, setMediaFile] = useState<File | null>(null)
  const [mediaType, setMediaType] = useState<MediaType | null>(null)
  const [mediaUrl, setMediaUrl] = useState<string | null>(null)
  const [mediaDimensions, setMediaDimensions] = useState<{ width: number; height: number } | null>(null)
  const [mediaTransform, setMediaTransform] = useState<MediaTransform>(DEFAULT_MEDIA_TRANSFORM)

  // Video Playback State
  const [isPlaying, setIsPlaying] = useState<boolean>(false)
  const [currentTime, setCurrentTime] = useState<number>(0)
  const [duration, setDuration] = useState<number>(0)
  const [isMuted, setIsMuted] = useState<boolean>(true)
  const [volume, setVolume] = useState<number>(0.8)
  const [isLooping, setIsLooping] = useState<boolean>(true)

  // UI Interaction State
  const [isDragOver, setIsDragOver] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'editor' | 'media' | 'export' | 'tips'>('editor')

  // New Custom Zone Form State
  const [newZoneLabel, setNewZoneLabel] = useState<string>('Custom Banner')
  const [newZoneAnchor, setNewZoneAnchor] = useState<ObstructionAnchor>('full-width')
  const [newZoneX, setNewZoneX] = useState<number>(0)
  const [newZoneY, setNewZoneY] = useState<number>(45)
  const [newZoneW, setNewZoneW] = useState<number>(100)
  const [newZoneH, setNewZoneH] = useState<number>(15)
  const [newZoneSeverity, setNewZoneSeverity] = useState<ZoneSeverity>('danger')
  const [isAddingZone, setIsAddingZone] = useState<boolean>(false)

  // Refs for DOM elements, drag-to-pan, and ObjectURL leak prevention
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const activeObjectUrlRef = useRef<string | null>(null)
  const panDragRef = useRef<{
    active: boolean
    moved: boolean
    startX: number
    startY: number
    origOffsetX: number
    origOffsetY: number
    stageW: number
    stageH: number
  } | null>(null)

  const syncResolution = useCallback((w: number, h: number) => {
    const safeW = clampCanvasDimension(w, 1080)
    const safeH = clampCanvasDimension(h, 1920)
    setCustomWidth(safeW)
    setCustomHeight(safeH)
    setWidthDraft(String(safeW))
    setHeightDraft(String(safeH))
  }, [])

  const effectiveResolution = useMemo(() => {
    return {
      width: clampCanvasDimension(customWidth, 1080),
      height: clampCanvasDimension(customHeight, 1920),
    }
  }, [customWidth, customHeight])

  const calculatedAspectRatio = useMemo(() => {
    const { width, height } = effectiveResolution
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
    const divisor = gcd(width, height)
    const ratioW = Math.round(width / divisor)
    const ratioH = Math.round(height / divisor)
    if (ratioW <= 32 && ratioH <= 32) {
      return `${ratioW}:${ratioH}`
    }
    return `${(width / height).toFixed(2)}:1`
  }, [effectiveResolution])

  const filteredPlatforms = useMemo(() => {
    const list = Object.values(PLATFORMS_DATA)
    if (activeCategory === 'all') return list
    return list.filter((p) => p.category === activeCategory)
  }, [activeCategory])

  // Escape exits fullscreen cleanly
  useEffect(() => {
    if (!isFullscreen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isFullscreen])

  // Revoke any active ObjectURL on unmount
  useEffect(() => {
    return () => {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current)
        activeObjectUrlRef.current = null
      }
    }
  }, [])

  // Validate and load local Image or Video file
  const handleFileSelect = useCallback((file: File) => {
    setExportStatus(null)
    const ext = file.name.split('.').pop()?.toLowerCase() || ''
    const mime = file.type.toLowerCase()

    // Reject SVG and script-capable files explicitly for security
    if (mime.includes('svg') || ext === 'svg' || mime.includes('html')) {
      setErrorMessage('SVG and HTML files are not supported. Please upload a raster image (JPG, PNG, WebP, GIF) or video (MP4, WebM, MOV).')
      return
    }

    const validImageMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    const validImageExts = ['jpg', 'jpeg', 'png', 'webp', 'gif']
    const validVideoMimes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg', 'video/x-m4v']
    const validVideoExts = ['mp4', 'webm', 'mov', 'm4v', 'ogv', 'ogg']

    const isImage = validImageMimes.includes(mime) || (!mime && validImageExts.includes(ext)) || (mime.startsWith('image/') && validImageExts.includes(ext))
    const isVideo = validVideoMimes.includes(mime) || mime.startsWith('video/') || validVideoExts.includes(ext)

    if (!isImage && !isVideo) {
      setErrorMessage('Unsupported file type. Please upload an image (JPG, PNG, WebP, GIF) or video (MP4, WebM, MOV).')
      return
    }

    if (isImage && file.size > 50 * 1024 * 1024) {
      setErrorMessage('Image exceeds the 50 MB in-browser safety limit. Please choose a smaller image.')
      return
    }

    if (isVideo && file.size > 200 * 1024 * 1024) {
      setErrorMessage('Video exceeds the 200 MB in-browser memory safety limit. Please choose a clip under 200 MB.')
      return
    }

    setErrorMessage(null)

    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current)
      activeObjectUrlRef.current = null
    }

    const newUrl = URL.createObjectURL(file)
    activeObjectUrlRef.current = newUrl

    setMediaFile(file)
    setMediaType(isImage ? 'image' : 'video')
    setMediaUrl(newUrl)
    setMediaDimensions(null)
    setMediaTransform(DEFAULT_MEDIA_TRANSFORM)
    setIsPlaying(false)
    setCurrentTime(0)
    setDuration(0)
    if (exportMode === 'template') {
      setExportMode('clean-media')
    }
  }, [exportMode])

  const handleClearMedia = useCallback(() => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current)
      activeObjectUrlRef.current = null
    }
    setMediaFile(null)
    setMediaType(null)
    setMediaUrl(null)
    setMediaDimensions(null)
    setMediaTransform(DEFAULT_MEDIA_TRANSFORM)
    setIsPlaying(false)
    setCurrentTime(0)
    setDuration(0)
    setExportMode('template')
    setExportStatus(null)
    setErrorMessage(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [])

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      const v = videoRef.current
      setDuration(v.duration || 0)
      setMediaDimensions({ width: v.videoWidth, height: v.videoHeight })
    }
  }

  const handleImageLoad = () => {
    if (imageRef.current) {
      const img = imageRef.current
      if (!img.naturalWidth || !img.naturalHeight) {
        setErrorMessage('Loaded image has invalid dimensions and could not be rendered.')
        return
      }
      setMediaDimensions({ width: img.naturalWidth, height: img.naturalHeight })
    }
  }

  // Playback Controls
  const togglePlay = () => {
    if (!videoRef.current || mediaType !== 'video') return
    if (isPlaying) {
      videoRef.current.pause()
      setIsPlaying(false)
    } else {
      videoRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false))
    }
  }

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime)
    }
  }

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value)
    setCurrentTime(time)
    if (videoRef.current) {
      videoRef.current.currentTime = time
    }
  }

  const toggleMute = () => {
    if (!videoRef.current) return
    const next = !isMuted
    videoRef.current.muted = next
    setIsMuted(next)
  }

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value)
    setVolume(val)
    if (videoRef.current) {
      videoRef.current.volume = val
      if (val === 0) {
        videoRef.current.muted = true
        setIsMuted(true)
      } else if (isMuted) {
        videoRef.current.muted = false
        setIsMuted(false)
      }
    }
  }

  const formatTime = (seconds: number) => {
    if (isNaN(seconds)) return '0:00'
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`
  }

  // Apply preset format geometry to live state
  const applyPresetFormat = useCallback(
    (fmt: (typeof currentPlatform.formats)[0], keepCustomDimensions = false) => {
      setSafeMargins({ ...fmt.safeArea })
      setCautionBuffer(fmt.cautionBufferPercent)
      setZones(fmt.obstructionZones.map((z) => ({ ...z })))
      setSelectedRatioPreset('preset')
      if (!keepCustomDimensions) {
        syncResolution(fmt.defaultWidth, fmt.defaultHeight)
      }
    },
    [syncResolution]
  )

  const handleCategoryChange = (catId: PlatformCategory) => {
    setActiveCategory(catId)
    const nextPlatforms =
      catId === 'all'
        ? Object.values(PLATFORMS_DATA)
        : Object.values(PLATFORMS_DATA).filter((p) => p.category === catId)

    if (nextPlatforms.length > 0 && !nextPlatforms.some((p) => p.id === selectedPlatformId)) {
      const first = nextPlatforms[0]
      setSelectedPlatformId(first.id)
      const fmt = first.formats[0]
      setSelectedFormatId(fmt.id)
      applyPresetFormat(fmt, first.id === 'custom')
    }
  }

  const handlePlatformChange = (pId: SocialPlatformId) => {
    setSelectedPlatformId(pId)
    const p = PLATFORMS_DATA[pId]
    if (p && p.formats.length > 0) {
      const fmt = p.formats[0]
      setSelectedFormatId(fmt.id)
      applyPresetFormat(fmt, pId === 'custom')
    }
  }

  const handleFormatChange = (fId: string) => {
    setSelectedFormatId(fId)
    const fmt = currentPlatform.formats.find((f) => f.id === fId)
    if (fmt) {
      applyPresetFormat(fmt, selectedPlatformId === 'custom')
    }
  }

  const handleAspectRatioPresetChange = (ratioId: string) => {
    const chosen = ASPECT_RATIO_PRESETS.find((r) => r.id === ratioId)
    if (!chosen) return
    setSelectedRatioPreset(chosen.id)
    if (chosen.id === 'preset') {
      syncResolution(currentFormat.defaultWidth, currentFormat.defaultHeight)
    } else if (chosen.w && chosen.h) {
      syncResolution(chosen.w, chosen.h)
    }
  }

  const handleDimensionDraftChange = (axis: 'w' | 'h', raw: string) => {
    if (axis === 'w') setWidthDraft(raw)
    else setHeightDraft(raw)

    const parsed = parseInt(raw, 10)
    if (!Number.isNaN(parsed) && parsed >= MIN_CANVAS_DIM && parsed <= MAX_CANVAS_DIM) {
      if (axis === 'w') setCustomWidth(parsed)
      else setCustomHeight(parsed)
      setSelectedRatioPreset('custom')
    }
  }

  const handleDimensionBlur = (axis: 'w' | 'h') => {
    const raw = axis === 'w' ? widthDraft : heightDraft
    const parsed = parseInt(raw, 10)
    const fallback = axis === 'w' ? currentFormat.defaultWidth : currentFormat.defaultHeight
    const clamped = clampCanvasDimension(parsed, fallback)
    if (axis === 'w') {
      setCustomWidth(clamped)
      setWidthDraft(String(clamped))
    } else {
      setCustomHeight(clamped)
      setHeightDraft(String(clamped))
    }
  }

  const handleResetToPreset = () => {
    if (currentFormat) {
      applyPresetFormat(currentFormat, false)
    }
    setExportStatus(null)
  }

  const handleResetAll = () => {
    handleClearMedia()
    setActiveCategory('all')
    setSelectedPlatformId('tiktok')
    const defaultFmt = PLATFORMS_DATA.tiktok.formats[0]
    setSelectedFormatId(defaultFmt.id)
    applyPresetFormat(defaultFmt, false)
    setOverlayMode('both')
    setFitMode('cover')
    setOverlayOpacity(85)
    setBackgroundMode('dark')
    setCustomBgColor('#0F172A')
    setGuides({ ruleOfThirds: false, centerCrosshair: true, marginLines: false, labels: true })
    setDownloadTransparent(true)
    setExportFileFormat('png')
    setExportMode('template')
    setIsAddingZone(false)
    setExportStatus(null)
    setErrorMessage(null)
  }

  const handleAnchorChange = (anchor: ObstructionAnchor) => {
    setNewZoneAnchor(anchor)
    switch (anchor) {
      case 'full-width':
        setNewZoneX(0)
        setNewZoneW(100)
        setNewZoneY(45)
        setNewZoneH(15)
        break
      case 'top-left':
        setNewZoneX(4)
        setNewZoneY(4)
        setNewZoneW(24)
        setNewZoneH(12)
        break
      case 'top-right':
        setNewZoneX(72)
        setNewZoneY(4)
        setNewZoneW(24)
        setNewZoneH(12)
        break
      case 'bottom-left':
        setNewZoneX(4)
        setNewZoneY(82)
        setNewZoneW(26)
        setNewZoneH(14)
        break
      case 'bottom-right':
        setNewZoneX(70)
        setNewZoneY(80)
        setNewZoneW(26)
        setNewZoneH(16)
        break
      case 'center':
        setNewZoneX(25)
        setNewZoneY(40)
        setNewZoneW(50)
        setNewZoneH(20)
        break
      default:
        break
    }
  }

  const handleAddCustomZone = (e: React.FormEvent) => {
    e.preventDefault()
    const sanitizedLabel = newZoneLabel.trim().slice(0, 40) || 'Custom Zone'
    const x = Math.max(0, Math.min(95, Number(newZoneX) || 0))
    const y = Math.max(0, Math.min(95, Number(newZoneY) || 0))
    const w = Math.max(2, Math.min(100 - x, Number(newZoneW) || 20))
    const h = Math.max(2, Math.min(100 - y, Number(newZoneH) || 15))

    const newZone: ObstructionZone = {
      id: `custom-zone-${Date.now()}`,
      label: sanitizedLabel,
      xPercent: x,
      yPercent: y,
      widthPercent: w,
      heightPercent: h,
      severity: newZoneSeverity,
      enabled: true,
      isCustom: true,
      anchor: newZoneAnchor,
    }
    setZones((prev) => [...prev, newZone])
    setIsAddingZone(false)
    setNewZoneLabel('Custom Banner')
  }

  const handleToggleZone = (id: string) => {
    setZones((prev) => prev.map((z) => (z.id === id ? { ...z, enabled: !z.enabled } : z)))
  }

  const handleDeleteZone = (id: string) => {
    setZones((prev) => prev.filter((z) => z.id !== id))
  }

  // Pointer drag-to-pan on preview stage when media is loaded
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!mediaUrl) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    e.currentTarget.setPointerCapture(e.pointerId)
    panDragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: mediaTransform.offsetX,
      origOffsetY: mediaTransform.offsetY,
      stageW: rect.width,
      stageH: rect.height,
    }
  }

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current
    if (!drag || !drag.active) return
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      drag.moved = true
    }
    const nextX = Math.max(-100, Math.min(100, Math.round((drag.origOffsetX + (dx / drag.stageW) * 100) * 10) / 10))
    const nextY = Math.max(-100, Math.min(100, Math.round((drag.origOffsetY + (dy / drag.stageH) * 100) * 10) / 10))
    setMediaTransform((prev) => ({ ...prev, offsetX: nextX, offsetY: nextY }))
  }

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current
    if (!drag) return
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    const wasClick = !drag.moved
    panDragRef.current = null
    if (wasClick && mediaType === 'video') {
      togglePlay()
    }
  }

  // Export PNG or JPG cleanly using safeZoneCanvas
  const handleDownloadExport = async () => {
    setErrorMessage(null)
    setExportStatus(null)

    const effectiveExportMode: ExportMode =
      exportMode !== 'template' && !mediaUrl ? 'template' : exportMode

    let activeMediaEl: HTMLImageElement | HTMLVideoElement | null = null
    if (effectiveExportMode !== 'template') {
      if (mediaType === 'image') {
        if (!imageRef.current || !imageRef.current.complete || !imageRef.current.naturalWidth) {
          setErrorMessage('Image is still loading or invalid. Please wait a moment before exporting.')
          return
        }
        activeMediaEl = imageRef.current
      } else if (mediaType === 'video') {
        if (!videoRef.current || videoRef.current.readyState < 2) {
          setErrorMessage('Video frame is not ready yet. Play or seek the video first before exporting a frame.')
          return
        }
        activeMediaEl = videoRef.current
      }
    }

    setIsExporting(true)
    try {
      const result = await downloadSafeZoneExport({
        platformName: selectedPlatformId === 'custom' ? customPlatformName : currentPlatform.name,
        format: currentFormat,
        width: effectiveResolution.width,
        height: effectiveResolution.height,
        safeArea: safeMargins,
        obstructionZones: zones,
        cautionBufferPercent: cautionBuffer,
        guides,
        overlayMode,
        transparentBackground: downloadTransparent,
        backgroundMode,
        customBackgroundColor: customBgColor,
        mediaElement: activeMediaEl,
        fitMode,
        mediaTransform,
        exportMode: effectiveExportMode,
        fileFormat: exportFileFormat,
      })
      setExportStatus(
        `Exported ${result.filename} (${result.width}×${result.height} ${result.format.toUpperCase()}).`
      )
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to export image.')
    } finally {
      setIsExporting(false)
    }
  }

  // True aspect-ratio stage sizing that never stretches or clips on desktop or mobile
  const stageContainerStyle = useMemo<React.CSSProperties>(() => {
    const { width, height } = effectiveResolution
    const maxH = isFullscreen ? '78vh' : '580px'
    return {
      aspectRatio: `${width} / ${height}`,
      width: `min(100%, calc(${maxH} * ${width} / ${height}))`,
      maxWidth: '100%',
    }
  }, [effectiveResolution, isFullscreen])

  const stageBackgroundStyle = useMemo<React.CSSProperties>(() => {
    switch (backgroundMode) {
      case 'checkerboard':
        return CHECKERBOARD_STYLE
      case 'black':
        return { backgroundColor: '#000000' }
      case 'white':
        return { backgroundColor: '#FFFFFF' }
      case 'custom':
        return { backgroundColor: customBgColor }
      case 'dark':
      default:
        return { backgroundColor: '#0B1020' }
    }
  }, [backgroundMode, customBgColor])

  const isCompactStage =
    effectiveResolution.width / effectiveResolution.height > 1.35 ||
    effectiveResolution.height < 420

  const safeAreaPixels = useMemo(() => {
    const safeW = Math.max(
      0,
      Math.round(effectiveResolution.width * (1 - (safeMargins.leftPercent + safeMargins.rightPercent) / 100))
    )
    const safeH = Math.max(
      0,
      Math.round(effectiveResolution.height * (1 - (safeMargins.topPercent + safeMargins.bottomPercent) / 100))
    )
    return { width: safeW, height: safeH }
  }, [effectiveResolution, safeMargins])

  return (
    <div className={`space-y-6 ${isFullscreen ? 'fixed inset-0 z-50 bg-[#050814] overflow-y-auto p-4 sm:p-8' : ''}`}>
      {/* 1. HIERARCHICAL PLATFORM & FORMAT SELECTOR */}
      <div className="xw-panel space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-[#00DFFF]">
                Universal Safe Zone Studio
              </span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-50 dark:bg-[#11182D] text-cyan-700 dark:text-[#00DFFF] border border-cyan-200 dark:border-cyan-500/30">
                15+ Platforms
              </span>
              {currentFormat.specificationType === 'official' ? (
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800"
                  title={currentFormat.specSource}
                >
                  Official Spec
                </span>
              ) : (
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-800"
                  title={currentFormat.specSource}
                >
                  Approximate Guide
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {selectedPlatformId === 'custom' ? customPlatformName : currentPlatform.name} — {currentFormat.name}
            </h2>
            {currentFormat.specSource && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {currentFormat.specSource}
              </p>
            )}
          </div>

          {/* Category Filter Pills (wrapped cleanly on all screen sizes) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {PLATFORM_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryChange(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  activeCategory === cat.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-[#11182D] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Platform Selector Grid (wrapped cleanly, never clips pills) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Select Social Media Platform
            </label>
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset All</span>
            </button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {filteredPlatforms.map((p) => {
              const isSelected = p.id === selectedPlatformId
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePlatformChange(p.id)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-[#11182D] text-blue-700 dark:text-[#00DFFF] border-blue-300 dark:border-[#00DFFF]/50 shadow-xs ring-1 ring-blue-500/20'
                      : 'bg-white dark:bg-[#050814] text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/15"
                    style={{ backgroundColor: p.brandColor }}
                  />
                  <span>{p.name}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Content Format, Aspect Ratio, Overlay Mode & Opacity */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-1">
          <div className="space-y-1.5">
            <label htmlFor="format-select" className="font-semibold text-slate-700 dark:text-slate-300">
              Content Format / Preset
            </label>
            <select
              id="format-select"
              value={selectedFormatId}
              onChange={(e) => handleFormatChange(e.target.value)}
              className="xw-input py-2 text-xs font-medium"
              aria-label="Content Format Preset"
            >
              {currentPlatform.formats.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="aspect-ratio-select" className="font-semibold text-slate-700 dark:text-slate-300">
              Aspect Ratio
            </label>
            <select
              id="aspect-ratio-select"
              value={selectedRatioPreset}
              onChange={(e) => handleAspectRatioPresetChange(e.target.value)}
              className="xw-input py-2 text-xs font-medium"
              aria-label="Aspect Ratio"
            >
              {ASPECT_RATIO_PRESETS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="overlay-mode-select" className="font-semibold text-slate-700 dark:text-slate-300">
              Overlay View Mode
            </label>
            <select
              id="overlay-mode-select"
              value={overlayMode}
              onChange={(e) => setOverlayMode(e.target.value as OverlayMode)}
              className="xw-input py-2 text-xs font-medium"
              aria-label="Overlay View Mode"
            >
              <option value="both">Both (Safe Zones + UI)</option>
              <option value="safe-zone">Safe Zone Boundaries Only</option>
              <option value="ui-only">Platform UI Simulation Only</option>
              <option value="text-placement">Text Placement Guides</option>
              <option value="clean">Clean Preview (No Overlays)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="opacity-slider" className="font-semibold text-slate-700 dark:text-slate-300">
                Overlay Opacity
              </label>
              <span className="font-mono text-cyan-600 dark:text-[#00DFFF] font-bold">
                {overlayOpacity}%
              </span>
            </div>
            <input
              id="opacity-slider"
              type="range"
              min="10"
              max="100"
              value={overlayOpacity}
              onChange={(e) => setOverlayOpacity(parseInt(e.target.value, 10))}
              className="w-full accent-blue-600 dark:accent-[#00DFFF] cursor-pointer mt-1"
              aria-label="Overlay Opacity Percentage"
            />
          </div>
        </div>

        {/* Guides Toolbar & Canvas Dimensions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-slate-500 font-medium mr-1">Guides:</span>
            <button
              type="button"
              onClick={() => setGuides((g) => ({ ...g, ruleOfThirds: !g.ruleOfThirds }))}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                guides.ruleOfThirds
                  ? 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border-cyan-300 dark:border-cyan-800'
                  : 'bg-white dark:bg-[#050814] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Grid className="h-3 w-3" />
              <span>Thirds Grid</span>
            </button>

            <button
              type="button"
              onClick={() => setGuides((g) => ({ ...g, centerCrosshair: !g.centerCrosshair }))}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                guides.centerCrosshair
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : 'bg-white dark:bg-[#050814] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Crosshair className="h-3 w-3" />
              <span>Center Cross</span>
            </button>

            <button
              type="button"
              onClick={() => setGuides((g) => ({ ...g, marginLines: !g.marginLines }))}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                guides.marginLines
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-300 dark:border-teal-800'
                  : 'bg-white dark:bg-[#050814] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Ruler className="h-3 w-3" />
              <span>Margin Lines</span>
            </button>

            <button
              type="button"
              onClick={() => setGuides((g) => ({ ...g, labels: !g.labels }))}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                guides.labels
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800'
                  : 'bg-white dark:bg-[#050814] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Tag className="h-3 w-3" />
              <span>Labels</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {selectedPlatformId === 'custom' && (
              <div className="flex items-center gap-1.5 mr-1">
                <span className="text-slate-500 font-medium">Project:</span>
                <input
                  type="text"
                  value={customPlatformName}
                  onChange={(e) => setCustomPlatformName(e.target.value)}
                  className="w-28 xw-input py-1 text-xs"
                  placeholder="Project name"
                  aria-label="Custom Project Name"
                />
              </div>
            )}
            <span className="text-slate-500 font-medium">Canvas:</span>
            <input
              type="number"
              min={MIN_CANVAS_DIM}
              max={MAX_CANVAS_DIM}
              value={widthDraft}
              onChange={(e) => handleDimensionDraftChange('w', e.target.value)}
              onBlur={() => handleDimensionBlur('w')}
              className="w-20 xw-input py-1 text-xs font-mono text-center"
              aria-label="Canvas Width in pixels"
            />
            <span className="text-slate-400">×</span>
            <input
              type="number"
              min={MIN_CANVAS_DIM}
              max={MAX_CANVAS_DIM}
              value={heightDraft}
              onChange={(e) => handleDimensionDraftChange('h', e.target.value)}
              onBlur={() => handleDimensionBlur('h')}
              className="w-20 xw-input py-1 text-xs font-mono text-center"
              aria-label="Canvas Height in pixels"
            />
            <span className="font-mono text-slate-500 font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
              {calculatedAspectRatio}
            </span>

            <button
              type="button"
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Fullscreen Stage'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Stage'}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-4 w-4" />
                  <span className="text-[11px] font-semibold">Exit</span>
                </>
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Global Media / Export Status Alerts */}
      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/80 text-xs text-rose-700 dark:text-rose-300 flex items-start justify-between gap-2"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-500 hover:text-rose-700 p-0.5"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {exportStatus && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{exportStatus}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportStatus(null)}
            className="text-emerald-600 hover:text-emerald-800 p-0.5"
            aria-label="Dismiss status"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Hidden Shared File Input (Supports Images & Videos from Stage or Media Tab) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) {
            handleFileSelect(e.target.files[0])
          }
        }}
        className="hidden"
        aria-label="Upload image or video file"
      />

      {/* 2. DYNAMIC PREVIEW CANVAS & STUDIO WORKBENCH */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: UNIVERSAL PREVIEW STAGE */}
        <div className="lg:col-span-7 flex flex-col items-center">
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragOver(true)
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setIsDragOver(false)
              if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                handleFileSelect(e.dataTransfer.files[0])
              }
            }}
            className={`w-full flex justify-center items-center rounded-3xl p-2 sm:p-4 border-2 bg-[#050814] shadow-2xl relative select-none transition-colors ${
              isDragOver
                ? 'border-cyan-400 bg-cyan-950/20'
                : 'border-slate-800 dark:border-cyan-500/30'
            }`}
          >
            {/* Aspect-Ratio Locked Stage Container */}
            <div
              data-testid="safezone-stage"
              style={{ ...stageContainerStyle, ...stageBackgroundStyle }}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerUp}
              className={`relative rounded-xl overflow-hidden flex items-center justify-center shadow-lg ${
                mediaUrl ? 'cursor-grab active:cursor-grabbing touch-none' : ''
              }`}
            >
              {mediaUrl && mediaType === 'video' ? (
                <video
                  ref={videoRef}
                  src={mediaUrl}
                  playsInline
                  loop={isLooping}
                  muted={isMuted}
                  onLoadedMetadata={handleLoadedMetadata}
                  onTimeUpdate={handleTimeUpdate}
                  onEnded={() => setIsPlaying(false)}
                  onError={() => {
                    setErrorMessage(
                      'Unable to decode video. The container or codec is not natively supported by this browser. Try an H.264 MP4 or WebM clip.'
                    )
                    setIsPlaying(false)
                  }}
                  style={{
                    objectFit: fitMode,
                    transform: `translate(${mediaTransform.offsetX}%, ${mediaTransform.offsetY}%) scale(${mediaTransform.scale})`,
                    transformOrigin: 'center center',
                  }}
                  className="w-full h-full pointer-events-none"
                />
              ) : mediaUrl && mediaType === 'image' ? (
                <img
                  ref={imageRef}
                  src={mediaUrl}
                  alt="Uploaded safe zone preview"
                  onLoad={handleImageLoad}
                  onError={() => {
                    setErrorMessage('Could not decode this image file. Please try another JPG, PNG, or WebP image.')
                  }}
                  draggable={false}
                  style={{
                    objectFit: fitMode,
                    transform: `translate(${mediaTransform.offsetX}%, ${mediaTransform.offsetY}%) scale(${mediaTransform.scale})`,
                    transformOrigin: 'center center',
                  }}
                  className="w-full h-full pointer-events-none"
                />
              ) : isCompactStage ? (
                /* Compact Placeholder for Wide Banners & Short Landscape Mobile Stages */
                <div className="w-full h-full flex items-center justify-center px-3 py-1.5 text-slate-200 relative z-10">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span className="text-[11px] font-mono text-cyan-300 bg-slate-900/80 px-2 py-0.5 rounded-md border border-cyan-500/30">
                      {effectiveResolution.width}×{effectiveResolution.height} ({calculatedAspectRatio})
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        fileInputRef.current?.click()
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white px-2.5 py-1 text-[11px] font-semibold shadow-sm transition-colors"
                    >
                      <Upload className="h-3 w-3" />
                      <span>Upload Image / Video</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Full Interactive Sample Stage (Centered inside Safe Content Area) */
                <div className="w-full h-full flex flex-col items-center justify-center p-4 pb-16 text-center text-slate-300 relative">
                  <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f293d_1px,transparent_1px),linear-gradient(to_bottom,#1f293d_1px,transparent_1px)] bg-[size:32px_32px] opacity-20 pointer-events-none" />

                  <div className="relative z-10 flex flex-col items-center gap-2.5 max-w-[230px]">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/30 text-cyan-400 text-[11px] font-semibold">
                      <Sparkles className="h-3 w-3" />
                      <span>{currentPlatform.name}</span>
                    </div>
                    <div className="w-11 h-11 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                      <Smartphone className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white leading-tight">
                        Drop Image or Video
                      </h3>
                      <span className="block text-[11px] text-slate-400 mt-0.5 font-mono">
                        {effectiveResolution.width} × {effectiveResolution.height} ({calculatedAspectRatio})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        fileInputRef.current?.click()
                      }}
                      className="xw-btn-primary px-3.5 py-1.5 min-h-[36px] text-xs rounded-xl"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Image / Video</span>
                    </button>
                  </div>
                </div>
              )}

              {/* OVERLAY: SAFE ZONE BOUNDARIES & OBSTRUCTIONS */}
              {(overlayMode === 'both' || overlayMode === 'safe-zone' || overlayMode === 'text-placement') && (
                <div
                  className="absolute inset-0 pointer-events-none transition-opacity duration-200"
                  style={{ opacity: overlayOpacity / 100 }}
                >
                  {/* Caution Buffer Zone (Amber) */}
                  {cautionBuffer > 0 && (
                    <div
                      className="absolute bg-amber-500/10 border border-dashed border-amber-500/50 pointer-events-none"
                      style={{
                        top: `${Math.max(0, safeMargins.topPercent - cautionBuffer)}%`,
                        bottom: `${Math.max(0, safeMargins.bottomPercent - cautionBuffer)}%`,
                        left: `${Math.max(0, safeMargins.leftPercent - cautionBuffer)}%`,
                        right: `${Math.max(0, safeMargins.rightPercent - cautionBuffer)}%`,
                      }}
                    />
                  )}

                  {/* Obstruction Zones */}
                  {zones
                    .filter((z) => z.enabled)
                    .map((zone) => {
                      const bgClass =
                        zone.severity === 'danger'
                          ? 'bg-red-600/25 border-red-500/80 text-red-100'
                          : zone.severity === 'caution'
                          ? 'bg-amber-600/20 border-amber-500/80 text-amber-100'
                          : 'bg-blue-600/20 border-blue-500/80 text-blue-100'

                      return (
                        <div
                          key={zone.id}
                          className={`absolute border flex items-center justify-center p-1 text-[9px] font-bold text-center overflow-hidden transition-all ${bgClass}`}
                          style={{
                            left: `${zone.xPercent}%`,
                            top: `${zone.yPercent}%`,
                            width: `${zone.widthPercent}%`,
                            height: `${zone.heightPercent}%`,
                          }}
                        >
                          {guides.labels &&
                            (zone.isCustom || (overlayMode === 'safe-zone' && !isCompactStage)) && (
                              <span className="drop-shadow truncate px-1">{zone.label}</span>
                            )}
                        </div>
                      )
                    })}

                  {/* Recommended Safe Content Zone (Emerald Green Box) */}
                  <div
                    data-testid="safe-zone-box"
                    className="absolute border-2 border-dashed border-emerald-400 bg-emerald-500/10 shadow-[0_0_12px_rgba(16,185,129,0.15)] flex flex-col items-center justify-center"
                    style={{
                      top: `${safeMargins.topPercent}%`,
                      bottom: `${safeMargins.bottomPercent}%`,
                      left: `${safeMargins.leftPercent}%`,
                      right: `${safeMargins.rightPercent}%`,
                    }}
                  >
                    {overlayMode === 'text-placement' && (
                      <div className="absolute bottom-4 inset-x-3 border-b-2 border-dashed border-cyan-400 text-cyan-300 text-[10px] font-mono text-center pb-1">
                        Recommended Subtitle Baseline
                      </div>
                    )}
                  </div>

                  {/* Margin Dimension Readouts */}
                  {guides.marginLines && (
                    <div className="absolute inset-0 pointer-events-none font-mono text-[9px] font-bold text-emerald-300">
                      {safeMargins.topPercent > 0 && (
                        <span className="absolute top-1 left-1/2 -translate-x-1/2 bg-black/70 px-1.5 py-0.5 rounded">
                          T {safeMargins.topPercent}%
                        </span>
                      )}
                      {safeMargins.bottomPercent > 0 && (
                        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 bg-black/70 px-1.5 py-0.5 rounded">
                          B {safeMargins.bottomPercent}%
                        </span>
                      )}
                      {safeMargins.leftPercent > 0 && (
                        <span className="absolute left-1 top-1/2 -translate-y-1/2 bg-black/70 px-1 py-0.5 rounded">
                          L {safeMargins.leftPercent}%
                        </span>
                      )}
                      {safeMargins.rightPercent > 0 && (
                        <span className="absolute right-1 top-1/2 -translate-y-1/2 bg-black/70 px-1 py-0.5 rounded">
                          R {safeMargins.rightPercent}%
                        </span>
                      )}
                    </div>
                  )}

                  {/* Rule of Thirds Grid */}
                  {guides.ruleOfThirds && (
                    <div className="absolute inset-0 pointer-events-none">
                      <div className="absolute left-1/3 top-0 bottom-0 border-r border-dashed border-cyan-400/35" />
                      <div className="absolute left-2/3 top-0 bottom-0 border-r border-dashed border-cyan-400/35" />
                      <div className="absolute top-1/3 left-0 right-0 border-b border-dashed border-cyan-400/35" />
                      <div className="absolute top-2/3 left-0 right-0 border-b border-dashed border-cyan-400/35" />
                    </div>
                  )}

                  {/* Center Crosshair */}
                  {guides.centerCrosshair && (
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 pointer-events-none opacity-60">
                      <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-emerald-400 -translate-y-1/2" />
                      <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-emerald-400 -translate-x-1/2" />
                    </div>
                  )}
                </div>
              )}

              {/* OVERLAY: SIMULATED PLATFORM UI */}
              {(overlayMode === 'both' || overlayMode === 'ui-only') && (
                <PlatformUiOverlay
                  platformId={selectedPlatformId}
                  format={currentFormat}
                  zones={zones}
                  opacity={overlayOpacity}
                />
              )}
            </div>
          </div>

          {/* STAGE STATUS & QUICK VIDEO CONTROLS BAR */}
          <div className="w-full max-w-[540px] bg-[#0B1020] border border-slate-800 rounded-2xl p-3 mt-3 space-y-2 text-xs text-slate-300">
            <div className="flex items-center justify-between flex-wrap gap-2 text-[11px]">
              <span className="text-slate-400 font-mono">
                Safe Area: <strong className="text-emerald-400">{safeAreaPixels.width} × {safeAreaPixels.height} px</strong>
              </span>
              {mediaUrl && (
                <span className="text-cyan-300 flex items-center gap-1">
                  <Move className="h-3 w-3" />
                  <span>Drag stage to reposition ({Math.round(mediaTransform.scale * 100)}%)</span>
                </span>
              )}
            </div>

            {mediaType === 'video' && (
              <>
                <div className="flex items-center gap-2 pt-1 border-t border-slate-800/80">
                  <span className="font-mono text-[10px] text-slate-400 min-w-[32px]">
                    {formatTime(currentTime)}
                  </span>
                  <input
                    type="range"
                    min="0"
                    max={duration || 100}
                    step="0.1"
                    value={currentTime}
                    onChange={handleSeek}
                    disabled={!mediaUrl}
                    className="w-full accent-cyan-400 cursor-pointer disabled:opacity-30"
                    aria-label="Video playback timeline"
                  />
                  <span className="font-mono text-[10px] text-slate-400 min-w-[32px]">
                    {formatTime(duration)}
                  </span>
                </div>

                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePlay}
                      disabled={!mediaUrl}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-40 transition-colors"
                      title={isPlaying ? 'Pause Video' : 'Play Video'}
                    >
                      {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </button>

                    <button
                      type="button"
                      onClick={toggleMute}
                      disabled={!mediaUrl}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-40 transition-colors"
                      title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
                    >
                      {isMuted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
                    </button>

                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={volume}
                      onChange={handleVolumeChange}
                      disabled={!mediaUrl}
                      className="w-16 accent-cyan-400 cursor-pointer hidden sm:block"
                      aria-label="Video volume"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsLooping(!isLooping)}
                      className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                        isLooping
                          ? 'bg-cyan-950 text-cyan-300 border border-cyan-800'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      Loop: {isLooping ? 'On' : 'Off'}
                    </button>

                    <button
                      type="button"
                      onClick={handleClearMedia}
                      className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 text-rose-300 border border-rose-800 transition-colors"
                      title="Remove Media"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: WORKBENCH TABS */}
        <div className="lg:col-span-5 space-y-4">
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#11182D] border border-slate-200/80 dark:border-slate-800 text-xs">
            {(
              [
                { id: 'editor', label: 'Safe Zones' },
                { id: 'media', label: 'Media' },
                { id: 'export', label: 'Export' },
                { id: 'tips', label: 'Guidelines' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-1.5 rounded-lg font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-[#050814] text-slate-900 dark:text-[#00DFFF] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: SAFE ZONE EDITOR */}
          {activeTab === 'editor' && (
            <div className="xw-panel space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <SlidersHorizontal className="h-4 w-4 text-cyan-600 dark:text-[#00DFFF]" />
                    <span>Safe Zone Margin Sliders</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Adjust safe clearance percentages &amp; caution buffer live
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetToPreset}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-blue-600 dark:hover:text-[#00DFFF] transition-colors"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                {(
                  [
                    { key: 'topPercent', label: 'Top Margin', max: 45 },
                    { key: 'bottomPercent', label: 'Bottom Margin', max: 45 },
                    { key: 'leftPercent', label: 'Left Margin', max: 35 },
                    { key: 'rightPercent', label: 'Right Margin', max: 35 },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#050814] border border-slate-200/80 dark:border-slate-800 space-y-1"
                  >
                    <div className="flex justify-between font-semibold">
                      <span>{item.label}</span>
                      <span className="font-mono text-cyan-600 dark:text-[#00DFFF]">
                        {safeMargins[item.key]}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max={item.max}
                      step="0.5"
                      value={safeMargins[item.key]}
                      onChange={(e) =>
                        setSafeMargins((prev) => ({
                          ...prev,
                          [item.key]: parseFloat(e.target.value) || 0,
                        }))
                      }
                      className="w-full accent-cyan-500 cursor-pointer"
                      aria-label={item.label}
                    />
                  </div>
                ))}
              </div>

              {/* Caution Buffer Slider */}
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#050814] border border-slate-200/80 dark:border-slate-800 space-y-1 text-xs">
                <div className="flex justify-between font-semibold">
                  <span>Caution Buffer Zone</span>
                  <span className="font-mono text-amber-600 dark:text-amber-400">{cautionBuffer}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  step="0.5"
                  value={cautionBuffer}
                  onChange={(e) => setCautionBuffer(parseFloat(e.target.value) || 0)}
                  className="w-full accent-amber-500 cursor-pointer"
                  aria-label="Caution Buffer Percentage"
                />
              </div>

              {/* Obstruction Zones Management */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5" />
                    <span>Obstruction Zones ({zones.length})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAddingZone(!isAddingZone)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-[#00DFFF]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add Custom Zone</span>
                  </button>
                </div>

                {isAddingZone && (
                  <form
                    onSubmit={handleAddCustomZone}
                    className="p-3 rounded-xl bg-blue-50/50 dark:bg-[#050814] border border-blue-200 dark:border-cyan-500/30 text-xs space-y-2.5"
                  >
                    <div className="font-bold text-slate-800 dark:text-slate-200">New Obstruction Block</div>
                    <div>
                      <label className="text-[10px] text-slate-500">Anchor Preset</label>
                      <select
                        value={newZoneAnchor}
                        onChange={(e) => handleAnchorChange(e.target.value as ObstructionAnchor)}
                        className="xw-input py-1 text-xs w-full"
                        aria-label="Obstruction Anchor Preset"
                      >
                        <option value="full-width">Full Width Banner</option>
                        <option value="top-left">Top-Left Logo / Bug</option>
                        <option value="top-right">Top-Right Badge / Watermark</option>
                        <option value="bottom-left">Bottom-Left Lower Third</option>
                        <option value="bottom-right">Bottom-Right Corner</option>
                        <option value="center">Center Box / Disclaimer</option>
                        <option value="custom">Custom Coordinates</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-500">Label</label>
                        <input
                          type="text"
                          value={newZoneLabel}
                          onChange={(e) => setNewZoneLabel(e.target.value)}
                          className="xw-input py-1 text-xs"
                          placeholder="e.g. Logo Box"
                          aria-label="Obstruction Zone Label"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500">Severity</label>
                        <select
                          value={newZoneSeverity}
                          onChange={(e) => setNewZoneSeverity(e.target.value as ZoneSeverity)}
                          className="xw-input py-1 text-xs"
                          aria-label="Obstruction Zone Severity"
                        >
                          <option value="danger">Danger (Red)</option>
                          <option value="caution">Caution (Amber)</option>
                          <option value="info">Info (Blue)</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500">Left Position (X %)</label>
                        <input
                          type="number"
                          min="0"
                          max="95"
                          value={newZoneX}
                          onChange={(e) => {
                            setNewZoneAnchor('custom')
                            setNewZoneX(parseInt(e.target.value, 10) || 0)
                          }}
                          className="xw-input py-1 text-xs"
                          aria-label="Left Position percentage"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500">Top Position (Y %)</label>
                        <input
                          type="number"
                          min="0"
                          max="95"
                          value={newZoneY}
                          onChange={(e) => {
                            setNewZoneAnchor('custom')
                            setNewZoneY(parseInt(e.target.value, 10) || 0)
                          }}
                          className="xw-input py-1 text-xs"
                          aria-label="Top Position percentage"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500">Width (%)</label>
                        <input
                          type="number"
                          min="2"
                          max="100"
                          value={newZoneW}
                          onChange={(e) => {
                            setNewZoneAnchor('custom')
                            setNewZoneW(parseInt(e.target.value, 10) || 10)
                          }}
                          className="xw-input py-1 text-xs"
                          aria-label="Width percentage"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500">Height (%)</label>
                        <input
                          type="number"
                          min="2"
                          max="100"
                          value={newZoneH}
                          onChange={(e) => {
                            setNewZoneAnchor('custom')
                            setNewZoneH(parseInt(e.target.value, 10) || 10)
                          }}
                          className="xw-input py-1 text-xs"
                          aria-label="Height percentage"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsAddingZone(false)}
                        className="px-2.5 py-1 rounded-lg text-slate-500 text-[11px]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="xw-btn-primary px-3 py-1 min-h-[32px] text-[11px] rounded-lg"
                      >
                        Save Zone
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {zones.map((z) => (
                    <div
                      key={z.id}
                      className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-[#050814] border border-slate-200/60 dark:border-slate-800 text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            z.severity === 'danger'
                              ? 'bg-rose-500'
                              : z.severity === 'caution'
                              ? 'bg-amber-500'
                              : 'bg-blue-500'
                          }`}
                        />
                        <span
                          className={`truncate font-medium ${
                            z.enabled ? 'text-slate-800 dark:text-slate-200' : 'text-slate-400 line-through'
                          }`}
                        >
                          {z.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleZone(z.id)}
                          className={`p-1 rounded transition-colors ${
                            z.enabled
                              ? 'text-cyan-600 dark:text-[#00DFFF] hover:bg-slate-200 dark:hover:bg-slate-800'
                              : 'text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
                          }`}
                          title={z.enabled ? 'Hide Zone' : 'Show Zone'}
                        >
                          {z.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        </button>
                        {z.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteZone(z.id)}
                            className="p-1 rounded text-rose-400 hover:text-rose-600 transition-colors"
                            title="Delete Custom Zone"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MEDIA, POSITIONING, SCALING & BACKGROUND */}
          {activeTab === 'media' && (
            <div className="xw-panel space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  {mediaType === 'image' ? (
                    <ImageIcon className="h-4 w-4 text-blue-600 dark:text-[#00DFFF]" />
                  ) : (
                    <FileVideo className="h-4 w-4 text-blue-600 dark:text-[#00DFFF]" />
                  )}
                  <span>Upload Image or Video</span>
                </h3>
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>100% In-Browser</span>
                </span>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setIsDragOver(true)
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setIsDragOver(false)
                  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                    handleFileSelect(e.dataTransfer.files[0])
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-all duration-200 ${
                  isDragOver
                    ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30 dark:border-[#00DFFF]'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/60 dark:bg-[#11182D]/60'
                }`}
              >
                <div className="w-11 h-11 mx-auto rounded-xl bg-blue-50 dark:bg-[#050814] border border-blue-200 dark:border-cyan-500/30 flex items-center justify-center text-blue-600 dark:text-[#00DFFF] mb-2.5">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Click to browse or drag &amp; drop
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Images: JPG, PNG, WebP, GIF (max 50 MB) • Videos: MP4, WebM, MOV (max 200 MB)
                </p>
              </div>

              {mediaFile && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#050814] border border-slate-200/80 dark:border-slate-800 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {mediaFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearMedia}
                      className="text-rose-500 hover:text-rose-700 transition-colors text-[11px] font-semibold shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                    <div>Type: {mediaType === 'image' ? 'Image' : 'Video'}</div>
                    <div>Size: {(mediaFile.size / (1024 * 1024)).toFixed(2)} MB</div>
                    {mediaDimensions && (
                      <>
                        <div>Native: {mediaDimensions.width} × {mediaDimensions.height}</div>
                        <div>Ratio: {(mediaDimensions.width / mediaDimensions.height).toFixed(2)}:1</div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Fit Mode, Position & Scale Controls */}
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Media Fit, Scale &amp; Position
                  </span>
                  <button
                    type="button"
                    onClick={() => setMediaTransform(DEFAULT_MEDIA_TRANSFORM)}
                    className="text-[11px] font-semibold text-blue-600 dark:text-[#00DFFF] hover:underline"
                  >
                    Reset Position
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFitMode('cover')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      fitMode === 'cover'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-[#050814] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    Cover (Fill)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitMode('contain')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      fitMode === 'contain'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-[#050814] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    Contain (Fit)
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#050814] border border-slate-200/80 dark:border-slate-800 space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>Zoom Scale</span>
                      <span className="font-mono text-cyan-600 dark:text-[#00DFFF]">
                        {Math.round(mediaTransform.scale * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.25"
                      max="3"
                      step="0.05"
                      value={mediaTransform.scale}
                      onChange={(e) =>
                        setMediaTransform((prev) => ({ ...prev, scale: parseFloat(e.target.value) || 1 }))
                      }
                      className="w-full accent-cyan-500 cursor-pointer"
                      aria-label="Media zoom scale"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#050814] border border-slate-200/80 dark:border-slate-800 space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>Offset X</span>
                        <span className="font-mono text-cyan-600 dark:text-[#00DFFF]">{mediaTransform.offsetX}%</span>
                      </div>
                      <input
                        type="range"
                        min="-100"
                        max="100"
                        step="1"
                        value={mediaTransform.offsetX}
                        onChange={(e) =>
                          setMediaTransform((prev) => ({ ...prev, offsetX: parseFloat(e.target.value) || 0 }))
                        }
                        className="w-full accent-cyan-500 cursor-pointer"
                        aria-label="Media horizontal offset"
                      />
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#050814] border border-slate-200/80 dark:border-slate-800 space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>Offset Y</span>
                        <span className="font-mono text-cyan-600 dark:text-[#00DFFF]">{mediaTransform.offsetY}%</span>
                      </div>
                      <input
                        type="range"
                        min="-100"
                        max="100"
                        step="1"
                        value={mediaTransform.offsetY}
                        onChange={(e) =>
                          setMediaTransform((prev) => ({ ...prev, offsetY: parseFloat(e.target.value) || 0 }))
                        }
                        className="w-full accent-cyan-500 cursor-pointer"
                        aria-label="Media vertical offset"
                      />
                    </div>
                  </div>
                </div>

                {/* Stage Background Controls */}
                <div className="space-y-1.5 pt-1">
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">
                    Stage Background
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        { id: 'dark', label: 'Dark Slate' },
                        { id: 'black', label: 'Black' },
                        { id: 'white', label: 'White' },
                        { id: 'checkerboard', label: 'Transparent' },
                        { id: 'custom', label: 'Custom' },
                      ] as const
                    ).map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => setBackgroundMode(bg.id)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                          backgroundMode === bg.id
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-[#050814] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {bg.label}
                      </button>
                    ))}
                    {backgroundMode === 'custom' && (
                      <input
                        type="color"
                        value={customBgColor}
                        onChange={(e) => setCustomBgColor(e.target.value)}
                        className="h-7 w-10 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                        aria-label="Custom background color"
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: EXPORT STUDIO */}
          {activeTab === 'export' && (
            <div className="xw-panel space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Download className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Export PNG / JPG</span>
                </h3>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {effectiveResolution.width} × {effectiveResolution.height}
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Export at exact {effectiveResolution.width}×{effectiveResolution.height} pixels without any editor UI controls.
              </p>

              {/* Export Content Mode */}
              <div className="space-y-1.5 text-xs">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                  Export Content
                </label>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExportMode('template')}
                    className={`text-left px-3 py-2 rounded-xl border font-semibold transition-colors ${
                      exportMode === 'template'
                        ? 'bg-blue-50 dark:bg-[#11182D] border-blue-400 dark:border-[#00DFFF] text-blue-700 dark:text-[#00DFFF]'
                        : 'bg-white dark:bg-[#050814] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Safe-Zone Guide Template (for CapCut, Premiere, Canva)
                  </button>
                  <button
                    type="button"
                    disabled={!mediaUrl}
                    onClick={() => setExportMode('clean-media')}
                    className={`text-left px-3 py-2 rounded-xl border font-semibold transition-colors disabled:opacity-45 ${
                      exportMode === 'clean-media'
                        ? 'bg-blue-50 dark:bg-[#11182D] border-blue-400 dark:border-[#00DFFF] text-blue-700 dark:text-[#00DFFF]'
                        : 'bg-white dark:bg-[#050814] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Framed {mediaType === 'video' ? 'Video Frame' : 'Image'} Only (Clean — No Overlays)
                  </button>
                  <button
                    type="button"
                    disabled={!mediaUrl}
                    onClick={() => setExportMode('proof')}
                    className={`text-left px-3 py-2 rounded-xl border font-semibold transition-colors disabled:opacity-45 ${
                      exportMode === 'proof'
                        ? 'bg-blue-50 dark:bg-[#11182D] border-blue-400 dark:border-[#00DFFF] text-blue-700 dark:text-[#00DFFF]'
                        : 'bg-white dark:bg-[#050814] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Framed {mediaType === 'video' ? 'Video Frame' : 'Image'} + Safe-Zone Overlays (Review Proof)
                  </button>
                </div>
              </div>

              {/* File Format Toggle */}
              <div className="space-y-1.5 text-xs">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                  Image Format
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setExportFileFormat('png')}
                    className={`py-2 px-3 rounded-xl border font-semibold transition-colors ${
                      exportFileFormat === 'png'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-[#050814] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    PNG (Lossless / Alpha)
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportFileFormat('jpg')}
                    className={`py-2 px-3 rounded-xl border font-semibold transition-colors ${
                      exportFileFormat === 'jpg'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-[#050814] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    JPG (Compact Photo)
                  </button>
                </div>
              </div>

              {exportMode === 'template' && exportFileFormat === 'png' && (
                <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    id="transparent-chk"
                    type="checkbox"
                    checked={downloadTransparent}
                    onChange={(e) => setDownloadTransparent(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <label htmlFor="transparent-chk" className="cursor-pointer font-medium">
                    Transparent PNG overlay (recommended for video editors)
                  </label>
                </div>
              )}

              <button
                type="button"
                onClick={handleDownloadExport}
                disabled={isExporting}
                className="w-full xw-btn-primary py-2.5 text-xs font-semibold rounded-xl flex items-center justify-center gap-2"
              >
                <Download className="h-4 w-4" />
                <span>
                  {isExporting
                    ? 'Exporting...'
                    : `Download ${exportFileFormat.toUpperCase()} (${effectiveResolution.width}×${effectiveResolution.height})`}
                </span>
              </button>
            </div>
          )}

          {/* TAB 4: PLATFORM GUIDELINES & TIPS */}
          {activeTab === 'tips' && (
            <div className="xw-panel space-y-3.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  {currentPlatform.name} Safe Margins
                </h4>
                <span className="text-[11px] font-semibold text-cyan-600 dark:text-[#00DFFF]">
                  {currentFormat.aspectRatio}
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {currentFormat.description}
              </p>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 shrink-0" />
                  <span className="text-slate-600 dark:text-slate-300 font-medium">Safe Zone</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 shrink-0" />
                  <span className="text-slate-600 dark:text-slate-300 font-medium">Caution Buffer</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 shrink-0" />
                  <span className="text-slate-600 dark:text-slate-300 font-medium">UI Covered</span>
                </div>
              </div>

              <ul className="space-y-1.5 pt-1 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside">
                {currentFormat.tips.map((tip, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* DISCLAIMER BOX */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#11182D]/70 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2.5 leading-relaxed">
            <Info className="h-4 w-4 text-cyan-500 shrink-0 mt-0.5" />
            <span>
              <strong>Planning Disclaimer:</strong> Presets labeled &ldquo;Official Spec&rdquo; follow published platform dimensions, while mobile overlay presets labeled &ldquo;Approximate Guide&rdquo; vary across iOS/Android OS versions and screen aspect ratios (16:9 to 20:9).
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
