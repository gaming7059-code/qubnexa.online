import type {
  ContentFormatPreset,
  ObstructionZone,
  GuideToggles,
  VideoFitMode,
  MediaTransform,
  StageBackgroundMode,
  ExportFileFormat,
  ExportMode,
  OverlayMode,
} from './types'

export const MIN_CANVAS_DIM = 100
export const MAX_CANVAS_DIM = 3840

export interface RenderCanvasOptions {
  platformName: string
  format: ContentFormatPreset
  width: number
  height: number
  safeArea: {
    topPercent: number
    bottomPercent: number
    leftPercent: number
    rightPercent: number
  }
  obstructionZones: ObstructionZone[]
  cautionBufferPercent: number
  guides: GuideToggles
  overlayMode?: OverlayMode
  transparentBackground?: boolean
  backgroundMode?: StageBackgroundMode
  customBackgroundColor?: string
  mediaElement?: HTMLImageElement | HTMLVideoElement | null
  fitMode?: VideoFitMode
  mediaTransform?: MediaTransform
  exportMode?: ExportMode
  fileFormat?: ExportFileFormat
}

export function clampCanvasDimension(value: number, fallback: number): number {
  const num = Math.round(Number(value))
  if (!Number.isFinite(num) || num <= 0) return fallback
  return Math.min(MAX_CANVAS_DIM, Math.max(MIN_CANVAS_DIM, num))
}

/**
 * Sanitizes a string for safe usage in download filenames.
 */
export function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'custom'
  )
}

function resolveBackgroundFill(
  backgroundMode: StageBackgroundMode,
  customColor?: string
): string {
  switch (backgroundMode) {
    case 'black':
      return '#000000'
    case 'white':
      return '#FFFFFF'
    case 'custom':
      return /^#[0-9a-f]{6}$/i.test(customColor || '') ? customColor! : '#0B1020'
    case 'dark':
    case 'checkerboard':
    default:
      return '#0B1020'
  }
}

function drawMediaLayer(
  ctx: CanvasRenderingContext2D,
  mediaElement: HTMLImageElement | HTMLVideoElement,
  width: number,
  height: number,
  fitMode: VideoFitMode,
  transform: MediaTransform
): void {
  const mediaW =
    mediaElement instanceof HTMLVideoElement
      ? mediaElement.videoWidth
      : mediaElement.naturalWidth
  const mediaH =
    mediaElement instanceof HTMLVideoElement
      ? mediaElement.videoHeight
      : mediaElement.naturalHeight

  if (!mediaW || !mediaH) return

  const baseScale =
    fitMode === 'cover'
      ? Math.max(width / mediaW, height / mediaH)
      : Math.min(width / mediaW, height / mediaH)

  const zoom = Math.min(3, Math.max(0.25, Number(transform.scale) || 1))
  const drawW = mediaW * baseScale * zoom
  const drawH = mediaH * baseScale * zoom
  const offsetX = ((Number(transform.offsetX) || 0) / 100) * width
  const offsetY = ((Number(transform.offsetY) || 0) / 100) * height

  const dx = (width - drawW) / 2 + offsetX
  const dy = (height - drawH) / 2 + offsetY

  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(mediaElement, dx, dy, drawW, drawH)
  ctx.restore()
}

/**
 * Renders the Universal Safe Zone guide template and/or framed media onto an HTML5 Canvas.
 */
export function renderUniversalSafeZoneCanvas(
  canvas: HTMLCanvasElement,
  options: RenderCanvasOptions
): void {
  const {
    platformName,
    format,
    width: rawWidth,
    height: rawHeight,
    safeArea,
    obstructionZones,
    cautionBufferPercent,
    guides,
    overlayMode = 'both',
    transparentBackground = true,
    backgroundMode = 'dark',
    customBackgroundColor,
    mediaElement = null,
    fitMode = 'cover',
    mediaTransform = { scale: 1, offsetX: 0, offsetY: 0 },
    exportMode = 'template',
    fileFormat = 'png',
  } = options

  const width = clampCanvasDimension(rawWidth, 1080)
  const height = clampCanvasDimension(rawHeight, 1920)

  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  // 1. Canvas Background (JPG does not support transparency, so always fill solid)
  ctx.clearRect(0, 0, width, height)
  const isTransparent =
    fileFormat === 'png' &&
    ((exportMode === 'template' && transparentBackground) ||
      (exportMode !== 'template' && backgroundMode === 'checkerboard'))

  if (!isTransparent) {
    ctx.fillStyle = resolveBackgroundFill(backgroundMode, customBackgroundColor)
    ctx.fillRect(0, 0, width, height)
  }

  // 2. Framed Media Layer (Image or Video Frame)
  if (exportMode !== 'template' && mediaElement) {
    drawMediaLayer(ctx, mediaElement, width, height, fitMode, mediaTransform)
  }

  // Clean media export finishes after drawing background + media
  if (exportMode === 'clean-media' || overlayMode === 'clean') {
    return
  }

  // Adaptive scale relative to both width and height (prevents oversized text on thin banners)
  const scale = Math.min(Math.max(0.32, width / 1080), Math.max(0.32, height / 700))

  // Sanitize and clamp Safe Area coordinates
  const topP = Math.min(100, Math.max(0, Number(safeArea?.topPercent) || 0))
  const botP = Math.min(100, Math.max(0, Number(safeArea?.bottomPercent) || 0))
  const leftP = Math.min(100, Math.max(0, Number(safeArea?.leftPercent) || 0))
  const rightP = Math.min(100, Math.max(0, Number(safeArea?.rightPercent) || 0))
  const cBufP = Math.min(50, Math.max(0, Number(cautionBufferPercent) || 0))

  const safeTop = (topP / 100) * height
  const safeBottom = Math.max(safeTop, height - (botP / 100) * height)
  const safeLeft = (leftP / 100) * width
  const safeRight = Math.max(safeLeft, width - (rightP / 100) * width)
  const safeW = Math.max(0, safeRight - safeLeft)
  const safeH = Math.max(0, safeBottom - safeTop)

  // 3. Caution Buffer Zone (Amber)
  if (cBufP > 0) {
    const cautionTop = Math.max(0, safeTop - (cBufP / 100) * height)
    const cautionBot = Math.min(height, safeBottom + (cBufP / 100) * height)
    const cautionL = Math.max(0, safeLeft - (cBufP / 100) * width)
    const cautionR = Math.min(width, safeRight + (cBufP / 100) * width)

    ctx.fillStyle = 'rgba(245, 158, 11, 0.12)'
    ctx.fillRect(cautionL, cautionTop, cautionR - cautionL, cautionBot - cautionTop)
    ctx.save()
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)'
    ctx.lineWidth = Math.max(1, 1.5 * scale)
    ctx.setLineDash([8 * scale, 6 * scale])
    ctx.strokeRect(cautionL, cautionTop, cautionR - cautionL, cautionBot - cautionTop)
    ctx.restore()
  }

  // 4. Obstruction Zones (Red / Caution / Info)
  for (const zone of obstructionZones) {
    if (!zone.enabled) continue

    const zX = (Math.max(0, Math.min(100, Number(zone.xPercent) || 0)) / 100) * width
    const zY = (Math.max(0, Math.min(100, Number(zone.yPercent) || 0)) / 100) * height
    const zW = (Math.max(0, Math.min(100, Number(zone.widthPercent) || 0)) / 100) * width
    const zH = (Math.max(0, Math.min(100, Number(zone.heightPercent) || 0)) / 100) * height

    if (zone.severity === 'danger') {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.28)'
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)'
    } else if (zone.severity === 'caution') {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.22)'
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)'
    } else {
      ctx.fillStyle = 'rgba(59, 130, 246, 0.20)'
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.75)'
    }

    ctx.lineWidth = Math.max(1.5, 2 * scale)
    ctx.fillRect(zX, zY, zW, zH)
    ctx.strokeRect(zX, zY, zW, zH)

    if (guides.labels && zW > 40 && zH > 22) {
      ctx.save()
      const labelText = zone.label.length > 32 ? `${zone.label.substring(0, 30)}...` : zone.label
      const maxFontByScale = Math.max(10, Math.round(13 * scale))
      const fitFont = Math.max(8, Math.floor((zW - 12) / Math.max(1, labelText.length * 0.58)))
      ctx.font = `bold ${Math.min(maxFontByScale, fitFont)}px system-ui, sans-serif`
      ctx.fillStyle = '#FFFFFF'
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)'
      ctx.shadowBlur = 4 * scale
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      ctx.fillText(labelText, zX + zW / 2, zY + zH / 2, Math.max(24, zW - 10))
      ctx.restore()
    }
  }

  // 5. Rule of Thirds Grid
  if (guides.ruleOfThirds) {
    ctx.save()
    ctx.strokeStyle = 'rgba(0, 223, 255, 0.30)'
    ctx.lineWidth = Math.max(1, 1.5 * scale)
    ctx.setLineDash([6 * scale, 6 * scale])

    const thirdW = width / 3
    const thirdH = height / 3

    ctx.beginPath()
    ctx.moveTo(thirdW, 0)
    ctx.lineTo(thirdW, height)
    ctx.moveTo(thirdW * 2, 0)
    ctx.lineTo(thirdW * 2, height)
    ctx.moveTo(0, thirdH)
    ctx.lineTo(width, thirdH)
    ctx.moveTo(0, thirdH * 2)
    ctx.lineTo(width, thirdH * 2)
    ctx.stroke()
    ctx.restore()
  }

  // 6. Center Crosshairs
  if (guides.centerCrosshair) {
    const centerX = width / 2
    const centerY = height / 2
    const crosshairLen = 24 * scale

    ctx.save()
    ctx.strokeStyle = '#10B981'
    ctx.lineWidth = Math.max(1.5, 2 * scale)
    ctx.beginPath()
    ctx.moveTo(centerX - crosshairLen, centerY)
    ctx.lineTo(centerX + crosshairLen, centerY)
    ctx.moveTo(centerX, centerY - crosshairLen)
    ctx.lineTo(centerX, centerY + crosshairLen)
    ctx.stroke()
    ctx.restore()
  }

  // 7. Recommended Safe Content Zone (Emerald Green)
  ctx.save()
  ctx.fillStyle = 'rgba(16, 185, 129, 0.10)'
  ctx.fillRect(safeLeft, safeTop, safeW, safeH)

  ctx.strokeStyle = '#10B981'
  ctx.lineWidth = Math.max(2, 3.5 * scale)
  ctx.setLineDash([12 * scale, 8 * scale])
  ctx.strokeRect(safeLeft, safeTop, safeW, safeH)
  ctx.restore()

  // Subtitle baseline in text-placement mode
  if (overlayMode === 'text-placement' && safeH > 60) {
    const lineY = Math.max(safeTop + 16 * scale, safeBottom - 36 * scale)
    ctx.save()
    ctx.strokeStyle = '#22D3EE'
    ctx.lineWidth = Math.max(1.5, 2 * scale)
    ctx.setLineDash([8 * scale, 6 * scale])
    ctx.beginPath()
    ctx.moveTo(safeLeft + 16 * scale, lineY)
    ctx.lineTo(safeRight - 16 * scale, lineY)
    ctx.stroke()
    if (guides.labels) {
      ctx.setLineDash([])
      ctx.font = `bold ${Math.max(10, Math.round(13 * scale))}px system-ui, sans-serif`
      ctx.fillStyle = '#22D3EE'
      ctx.textAlign = 'center'
      ctx.fillText('Recommended Subtitle Baseline', width / 2, lineY - 10 * scale)
    }
    ctx.restore()
  }

  // 8. Margin Dimension Guides (offset from center so they don't collide with zone labels)
  if (guides.marginLines) {
    const dimX = Math.min(width - 90 * scale, safeLeft + Math.max(70 * scale, safeW * 0.22))
    ctx.save()
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)'
    ctx.fillStyle = '#6EE7B7'
    ctx.lineWidth = Math.max(1, 1.5 * scale)
    ctx.font = `600 ${Math.max(9, Math.round(12 * scale))}px monospace`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)'
    ctx.shadowBlur = 4 * scale

    if (safeTop > 22) {
      ctx.beginPath()
      ctx.moveTo(dimX, 0)
      ctx.lineTo(dimX, safeTop)
      ctx.stroke()
      ctx.fillText(`Top ${topP}% (${Math.round(safeTop)}px)`, dimX + 8 * scale, safeTop / 2)
    }
    if (height - safeBottom > 22) {
      ctx.beginPath()
      ctx.moveTo(dimX, safeBottom)
      ctx.lineTo(dimX, height)
      ctx.stroke()
      ctx.fillText(
        `Bottom ${botP}% (${Math.round(height - safeBottom)}px)`,
        dimX + 8 * scale,
        safeBottom + (height - safeBottom) / 2
      )
    }
    ctx.restore()
  }

  // 9. Text & Specifications Badge
  if (guides.labels && exportMode === 'template') {
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)'
    ctx.shadowBlur = 6 * scale

    const centerX = width / 2
    const centerY = height / 2

    if (height < 300) {
      ctx.font = `bold ${Math.max(11, Math.round(15 * scale))}px system-ui, sans-serif`
      ctx.fillStyle = '#10B981'
      ctx.fillText(`SAFE ZONE: ${platformName} • ${format.name}`, centerX, centerY - 10 * scale)

      ctx.font = `500 ${Math.max(10, Math.round(12 * scale))}px system-ui, sans-serif`
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.fillText(
        `Canvas: ${width}×${height} | Safe: ${Math.round(safeW)}×${Math.round(safeH)} px`,
        centerX,
        centerY + 10 * scale
      )
    } else {
      ctx.font = `bold ${Math.max(14, Math.round(24 * scale))}px system-ui, sans-serif`
      ctx.fillStyle = '#10B981'
      ctx.fillText('RECOMMENDED SAFE CONTENT ZONE', centerX, centerY - 24 * scale)

      ctx.font = `600 ${Math.max(12, Math.round(18 * scale))}px system-ui, sans-serif`
      ctx.fillStyle = '#FFFFFF'
      ctx.fillText(`${platformName} • ${format.name}`, centerX, centerY + 10 * scale)

      ctx.font = `500 ${Math.max(11, Math.round(14 * scale))}px system-ui, sans-serif`
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.fillText(
        `Canvas: ${width} × ${height} (${format.aspectRatio}) | Safe Area: ${Math.round(safeW)} × ${Math.round(safeH)} px`,
        centerX,
        centerY + 34 * scale
      )

      ctx.font = `500 ${Math.max(10, Math.round(13 * scale))}px system-ui, sans-serif`
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
      ctx.fillText(
        'QUBNEXA Safe Zone Studio • qubnexa.online/tools/social-video-safe-zone-preview',
        centerX,
        Math.max(safeTop + 20 * scale, safeBottom - 20 * scale)
      )
    }

    ctx.restore()
  }
}

export interface ExportResult {
  filename: string
  width: number
  height: number
  format: ExportFileFormat
}

/**
 * Triggers a client-side download of the rendered PNG or JPG asset.
 */
export function downloadSafeZoneExport(options: RenderCanvasOptions): Promise<ExportResult> {
  return new Promise((resolve, reject) => {
    try {
      const canvas = document.createElement('canvas')
      renderUniversalSafeZoneCanvas(canvas, options)

      const fileFormat: ExportFileFormat = options.fileFormat || 'png'
      const mimeType = fileFormat === 'jpg' ? 'image/jpeg' : 'image/png'
      const quality = fileFormat === 'jpg' ? 0.92 : undefined

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to encode exported image from canvas.'))
            return
          }
          const url = URL.createObjectURL(blob)
          const link = document.createElement('a')
          const safePlatform = sanitizeFilename(options.platformName)
          const safeFormat = sanitizeFilename(options.format.name)
          const exportTag =
            options.exportMode === 'clean-media'
              ? 'clean'
              : options.exportMode === 'proof'
              ? 'proof'
              : options.transparentBackground && fileFormat === 'png'
              ? 'overlay'
              : 'preview'
          const filename = `qubnexa-${safePlatform}-${safeFormat}-${canvas.width}x${canvas.height}-${exportTag}.${fileFormat}`
          link.download = filename
          link.href = url
          document.body.appendChild(link)
          link.click()
          document.body.removeChild(link)
          setTimeout(() => URL.revokeObjectURL(url), 2000)
          resolve({
            filename,
            width: canvas.width,
            height: canvas.height,
            format: fileFormat,
          })
        },
        mimeType,
        quality
      )
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Canvas export failed.'))
    }
  })
}

/**
 * Backwards-compatible wrapper for template PNG export.
 */
export function downloadUniversalSafeZonePNG(options: RenderCanvasOptions): void {
  void downloadSafeZoneExport({ ...options, fileFormat: 'png', exportMode: 'template' })
}
