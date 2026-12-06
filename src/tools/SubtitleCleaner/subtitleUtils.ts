/**
 * Shifts an SRT (`HH:MM:SS,mmm`) or WebVTT (`HH:MM:SS.mmm` or `MM:SS.mmm`) timestamp using integer milliseconds.
 */
export function shiftSubtitleTimestamp(timeStr: string, offsetSec: number): string {
  const safeOffset = Number.isFinite(offsetSec) ? offsetSec : 0
  const trimmed = timeStr.trim()
  const match = trimmed.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:([.,])(\d{1,3}))?$/)
  if (!match) return trimmed

  const hadHours = match[1] !== undefined
  const separator = match[4] ?? (trimmed.includes('.') ? '.' : ',')
  const hours = hadHours ? parseInt(match[1], 10) : 0
  const minutes = parseInt(match[2], 10)
  const seconds = parseInt(match[3], 10)
  const msRaw = match[5] ? parseInt(match[5].padEnd(3, '0'), 10) : 0

  const baseMs = ((hours * 3600) + (minutes * 60) + seconds) * 1000 + msRaw
  const shiftedMs = Math.max(0, baseMs + Math.round(safeOffset * 1000))

  const totalSec = Math.floor(shiftedMs / 1000)
  const newMs = shiftedMs % 1000
  const newH = Math.floor(totalSec / 3600)
  const newM = Math.floor((totalSec % 3600) / 60)
  const newS = totalSec % 60

  const pad = (n: number, z = 2) => String(n).padStart(z, '0')
  const msPart = `${separator}${pad(newMs, 3)}`
  if (hadHours || newH > 0) {
    return `${pad(newH)}:${pad(newM)}:${pad(newS)}${msPart}`
  }
  return `${pad(newM)}:${pad(newS)}${msPart}`
}

/**
 * Shifts both timestamps on an SRT/WebVTT cue timing line while preserving VTT cue settings.
 */
export function shiftSubtitleCueLine(line: string, offsetSec: number): string {
  const safeOffset = Number.isFinite(offsetSec) ? offsetSec : 0
  if (!line.includes('-->') || safeOffset === 0) return line
  const cueMatch = line.match(/^(\S+)\s*-->\s*(\S+)(.*)$/)
  if (!cueMatch) return line
  const shiftedStart = shiftSubtitleTimestamp(cueMatch[1], safeOffset)
  const shiftedEnd = shiftSubtitleTimestamp(cueMatch[2], safeOffset)
  return `${shiftedStart} --> ${shiftedEnd}${cueMatch[3] ?? ''}`
}

export interface SubtitleCleanOptions {
  removeTimestamps: boolean
  removeSequenceNumbers: boolean
  removeSoundEffects: boolean
  removeSpeakerLabels: boolean
  removeHtmlTags: boolean
  removeDuplicateLines: boolean
  joinAsParagraphs: boolean
  timeOffsetSeconds: number
}

export interface CleanedSubtitleResult {
  text: string
  format: 'txt' | 'srt' | 'vtt'
}

const UPPERCASE_SPEAKER_RE = /^(?:>>\s*)?[A-Z][A-Z0-9\s._'-]{1,24}:\s*/
const PROMPT_CHEVRON_SPEAKER_RE = /^>>\s*(?:[A-Za-z][A-Za-z0-9\s._'-]{1,24}:\s*)?/
const VTT_CUE_TIMING_RE = /^(?:\d+:)?\d{1,2}:\d{2}\.\d{1,3}\s*-->/

/**
 * Cleans SRT/WebVTT subtitle content safely while preserving cue settings, dialogue colons, and VTT blocks.
 */
export function cleanSubtitles(
  rawSubtitles: string,
  options: SubtitleCleanOptions
): CleanedSubtitleResult {
  if (!rawSubtitles.trim()) {
    return { text: '', format: options.removeTimestamps ? 'txt' : 'srt' }
  }

  const lines = rawSubtitles.split(/\r?\n/)
  const outputLines: string[] = []
  let skippingVttBlock = false
  let inCueBlock = false
  let detectedVtt = false

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim()

    if (!line) {
      skippingVttBlock = false
      inCueBlock = false
      if (!options.joinAsParagraphs && outputLines.length > 0 && outputLines[outputLines.length - 1] !== '') {
        outputLines.push('')
      }
      continue
    }

    if (skippingVttBlock) {
      continue
    }

    if (!inCueBlock && /^WEBVTT(?:\s|$)/.test(line)) {
      detectedVtt = true
      skippingVttBlock = true
      continue
    }

    if (!inCueBlock && /^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(line)) {
      detectedVtt = true
      skippingVttBlock = true
      continue
    }

    if (options.removeSequenceNumbers && !inCueBlock && /^\d+$/.test(line)) {
      continue
    }

    if (line.includes('-->')) {
      inCueBlock = true
      if (VTT_CUE_TIMING_RE.test(line)) {
        detectedVtt = true
      }
      if (!options.removeTimestamps) {
        outputLines.push(
          options.timeOffsetSeconds !== 0
            ? shiftSubtitleCueLine(line, options.timeOffsetSeconds)
            : line
        )
      }
      continue
    }

    inCueBlock = true

    if (options.removeHtmlTags) {
      line = line.replace(/<\/?[a-zA-Z][^>]*>/g, '')
    }

    if (options.removeSoundEffects) {
      line = line.replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').trim()
    }

    if (options.removeSpeakerLabels) {
      if (line.startsWith('>>')) {
        line = line.replace(PROMPT_CHEVRON_SPEAKER_RE, '').trim()
      } else {
        line = line.replace(UPPERCASE_SPEAKER_RE, '').trim()
      }
    }

    if (!line) continue

    if (
      options.removeDuplicateLines &&
      outputLines.length > 0 &&
      outputLines[outputLines.length - 1] === line
    ) {
      continue
    }

    outputLines.push(line)
  }

  while (outputLines.length > 0 && outputLines[outputLines.length - 1] === '') {
    outputLines.pop()
  }

  const format: 'txt' | 'srt' | 'vtt' = options.removeTimestamps
    ? 'txt'
    : detectedVtt
    ? 'vtt'
    : 'srt'

  if (options.joinAsParagraphs) {
    return {
      text: outputLines.filter(Boolean).join(' '),
      format: 'txt',
    }
  }

  const body = outputLines.join('\n')
  if (format === 'vtt' && body) {
    return {
      text: `WEBVTT\n\n${body}`,
      format: 'vtt',
    }
  }

  return { text: body, format }
}
