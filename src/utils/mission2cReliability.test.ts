import test from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import {
  MAX_CANVAS_PIXELS,
  clampDimensionsToPixelBudget,
  validateImageFile,
} from './imageResizer.ts'
import { MAX_PDF_FILE_SIZE, validatePdfFile } from './pdfExtractor.ts'
import {
  formatUrlPayload,
  isValidHexColor,
  validateEmailPayload,
  validateUrlPayload,
  validateVCardPayload,
} from './qrCodeGenerator.ts'
import { CloudNeuralTTSProvider } from '../tools/TextToSpeech/providers/CloudNeuralTTSProvider.ts'
import {
  MAX_PKPASS_ENTRY_UNCOMPRESSED_BYTES,
  decompressDeflateRawBounded,
  extractPassJsonFromBuffer,
  formatPassFieldLabel,
  toWinAnsiSafeText,
} from '../tools/PkpassToPdf/pkpassParser.ts'
import {
  cleanSubtitles,
  shiftSubtitleCueLine,
  shiftSubtitleTimestamp,
} from '../tools/SubtitleCleaner/subtitleUtils.ts'
import {
  hostMatchesDomain,
  isPrivateOrInternalHost,
  validateAndNormalizeUrl,
} from '../tools/VideoDownloader/videoUtils.ts'
import {
  UnsafeRedirectError,
  analyzeVideoUrl,
  downloadDirectVideo,
} from '../tools/VideoDownloader/videoAnalyzer.ts'

test('imageResizer enforces 16 MP pixel budget, blocks spoofed MIME, and rejects 0-byte files', () => {
  const scaled = clampDimensionsToPixelBudget(8000, 4000) // 32 MP -> ~5656x2828
  assert.strictEqual(scaled.wasClamped, true)
  assert.ok(scaled.width * scaled.height <= MAX_CANVAS_PIXELS)
  assert.ok(Math.abs(scaled.width / scaled.height - 2) < 0.01)

  const unscaled = clampDimensionsToPixelBudget(1920, 1080)
  assert.deepEqual(unscaled, { width: 1920, height: 1080, wasClamped: false })

  const spoofedFile = new File(['%PDF-1.7 fake image'], 'avatar.jpg', { type: 'application/pdf' })
  assert.strictEqual(validateImageFile(spoofedFile).valid, false)

  const emptyFile = new File([], 'empty.png', { type: 'image/png' })
  const emptyRes = validateImageFile(emptyFile)
  assert.strictEqual(emptyRes.valid, false)
  assert.ok(emptyRes.error?.includes('empty'))
})

test('pdfExtractor validates file signature size and MIME strictly', () => {
  const validPdf = new File(['%PDF-1.4\n'], 'doc.pdf', { type: 'application/pdf' })
  assert.strictEqual(validatePdfFile(validPdf).valid, true)

  const emptyPdf = new File([], 'empty.pdf', { type: 'application/pdf' })
  assert.strictEqual(validatePdfFile(emptyPdf).valid, false)

  const badType = new File(['hello'], 'notes.txt', { type: 'text/plain' })
  assert.strictEqual(validatePdfFile(badType).valid, false)

  const tooLarge = {
    name: 'huge.pdf',
    type: 'application/pdf',
    size: MAX_PDF_FILE_SIZE + 1,
  } as unknown as File
  assert.strictEqual(validatePdfFile(tooLarge).valid, false)
})

test('VideoDownloader rejects trailing-dot internal hosts and aborts cleanly via AbortSignal', async () => {
  assert.strictEqual(isPrivateOrInternalHost('localhost.'), true)
  assert.strictEqual(isPrivateOrInternalHost('api.localhost.'), true)
  assert.strictEqual(isPrivateOrInternalHost('nas.local.'), true)
  assert.strictEqual(isPrivateOrInternalHost('internal.service.internal.'), true)
  assert.strictEqual(isPrivateOrInternalHost('cdn.example.com.'), false)

  assert.strictEqual(validateAndNormalizeUrl('http://localhost./clip.mp4', 'https://qubnexa.online').valid, false)

  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    () => analyzeVideoUrl('https://cdn.example.com/demo.mp4', controller.signal),
    (err: unknown) => err instanceof DOMException && err.name === 'AbortError'
  )
})

test('QrCodeGenerator rejects dangerous URL schemes, invalid hex colors, invalid email, and CRLF in vCard', () => {
  for (const unsafe of [
    'javascript:alert(1)',
    '  JaVaScRiPt:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'blob:https://example.com/123',
  ]) {
    assert.strictEqual(validateUrlPayload(unsafe).valid, false)
    assert.strictEqual(formatUrlPayload(unsafe), '')
  }

  assert.strictEqual(validateUrlPayload('qubnexa.online').value, 'https://qubnexa.online')
  assert.strictEqual(isValidHexColor('#0f172a'), true)
  assert.strictEqual(isValidHexColor('#abc'), true)
  assert.strictEqual(isValidHexColor('red'), false)
  assert.strictEqual(isValidHexColor('#12345'), false)

  assert.strictEqual(validateEmailPayload({ email: 'not-an-email' }).valid, false)
  assert.strictEqual(
    validateEmailPayload({ email: 'hello@qubnexa.online', subject: 'Hi' }).value,
    'mailto:hello@qubnexa.online?subject=Hi'
  )

  const badVCard = validateVCardPayload({
    firstName: 'Ada',
    lastName: 'Lovelace',
    website: 'javascript:alert(1)',
  })
  assert.strictEqual(badVCard.valid, false)

  const cleanVCard = validateVCardPayload({
    firstName: 'Ada\r\nEMAIL:evil@attacker.test',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    website: 'https://example.com',
  })
  assert.strictEqual(cleanVCard.valid, true)
  assert.ok(!cleanVCard.value.includes('EMAIL:evil@attacker.test\n'))
})

test('SubtitleCleaner handles WebVTT MM:SS.mmm, preserves cue settings, and rounds integer ms cleanly', () => {
  assert.strictEqual(shiftSubtitleTimestamp('00:01,999', 0.001), '00:02,000')
  assert.strictEqual(shiftSubtitleTimestamp('00:00:01,500', 0.5), '00:00:02,000')
  assert.strictEqual(shiftSubtitleTimestamp('00:01.200', 1.5), '00:02.700')
  assert.strictEqual(shiftSubtitleTimestamp('00:01,000', -5), '00:00,000')

  const vttLine = shiftSubtitleCueLine('01:02.500 --> 01:05.000 align:start position:20%', 2.5)
  assert.strictEqual(vttLine, '01:05.000 --> 01:07.500 align:start position:20%')

  const rolloverLine = shiftSubtitleCueLine('00:59.500 --> 01:00.000', 1.0)
  assert.strictEqual(rolloverLine, '01:00.500 --> 01:01.000')
  assert.strictEqual(shiftSubtitleTimestamp('00:05,000', Number.NaN), '00:05,000')
})

function buildMockZipBuffer(
  entries: Array<{
    name: string
    data: Uint8Array
    compression: 0 | 8
    declaredUncompressedSize?: number
    bit3Descriptor?: boolean
  }>
): ArrayBuffer {
  const encoder = new TextEncoder()
  const chunks: Uint8Array[] = []
  const cdChunks: Uint8Array[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name)
    const compressed = entry.compression === 8 ? new Uint8Array(deflateRawSync(entry.data)) : entry.data
    const lfh = new Uint8Array(30 + nameBytes.length)
    const lv = new DataView(lfh.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(6, entry.bit3Descriptor ? 0x0008 : 0, true)
    lv.setUint16(8, entry.compression, true)
    lv.setUint32(18, entry.bit3Descriptor ? 0 : compressed.byteLength, true)
    lv.setUint32(22, entry.bit3Descriptor ? 0 : (entry.declaredUncompressedSize ?? entry.data.byteLength), true)
    lv.setUint16(26, nameBytes.length, true)
    lv.setUint16(28, 0, true)
    lfh.set(nameBytes, 30)

    const cdh = new Uint8Array(46 + nameBytes.length)
    const cv = new DataView(cdh.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(10, entry.compression, true)
    cv.setUint32(20, compressed.byteLength, true)
    cv.setUint32(24, entry.declaredUncompressedSize ?? entry.data.byteLength, true)
    cv.setUint16(28, nameBytes.length, true)
    cv.setUint32(42, offset, true)
    cdh.set(nameBytes, 46)

    chunks.push(lfh, compressed)
    cdChunks.push(cdh)
    offset += lfh.byteLength + compressed.byteLength
  }

  const cdStart = offset
  let cdSize = 0
  for (const c of cdChunks) {
    chunks.push(c)
    cdSize += c.byteLength
  }

  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, entries.length, true)
  ev.setUint16(10, entries.length, true)
  ev.setUint32(12, cdSize, true)
  ev.setUint32(16, cdStart, true)
  chunks.push(eocd)

  const total = chunks.reduce((s, c) => s + c.byteLength, 0)
  const out = new Uint8Array(total)
  let pos = 0
  for (const c of chunks) {
    out.set(c, pos)
    pos += c.byteLength
  }
  return out.buffer
}

test('pkpassParser handles valid passes with missing optional labels, rejects malformed archives and bounds deflate bombs', async () => {
  const passJson = JSON.stringify({
    formatVersion: 1,
    organizationName: 'Acme Coffee',
    description: 'Loyalty Card',
    storeCard: {
      primaryFields: [{ key: 'bal', value: 0 }],
    },
  })
  const validZip = buildMockZipBuffer([
    { name: 'pass.json', data: new TextEncoder().encode(passJson), compression: 8, bit3Descriptor: true },
  ])
  const parsed = await extractPassJsonFromBuffer(validZip)
  assert.strictEqual(parsed.type, 'storeCard')
  assert.strictEqual(parsed.primaryFields?.[0]?.label, '')
  assert.strictEqual(parsed.primaryFields?.[0]?.value, '0')
  assert.strictEqual(formatPassFieldLabel(undefined), '')
  assert.strictEqual(toWinAnsiSafeText(0), '0')

  await assert.rejects(() => extractPassJsonFromBuffer(new ArrayBuffer(0)), /empty/i)
  await assert.rejects(
    () => extractPassJsonFromBuffer(new TextEncoder().encode('not-a-zip').buffer),
    /Could not locate pass\.json/i
  )

  const declaredBombZip = buildMockZipBuffer([
    {
      name: 'pass.json',
      data: new TextEncoder().encode('{"formatVersion":1}'),
      compression: 8,
      declaredUncompressedSize: MAX_PKPASS_ENTRY_UNCOMPRESSED_BYTES + 1024,
    },
  ])
  await assert.rejects(() => extractPassJsonFromBuffer(declaredBombZip), /exceeds/i)

  const payload64k = new Uint8Array(64 * 1024).fill(65)
  const compressed64k = new Uint8Array(deflateRawSync(payload64k))
  await assert.rejects(() => decompressDeflateRawBounded(compressed64k, 16 * 1024), /uncompressed limit/i)
})

test('VideoDownloader closes IPv6, NAT64, octal/hex/single-label host bypasses and redirect targets', async () => {
  for (const blocked of [
    '[::127.0.0.1]',
    '[::7f00:1]',
    '[fe80::1]',
    '[fe90::1]',
    '[febf:abcd::1]',
    '[fc00::1]',
    '[fd12:3456::1]',
    '[64:ff9b::127.0.0.1]',
    'intranet.',
    'redis',
    '0177.0.0.1',
    '0x7f000001',
    '127.1',
  ]) {
    assert.strictEqual(isPrivateOrInternalHost(blocked), true, `Expected ${blocked} blocked`)
  }
  assert.strictEqual(isPrivateOrInternalHost('[2606:4700:4700::1111]'), false)
  assert.strictEqual(hostMatchesDomain('youtube.com.', 'youtube.com'), true)

  assert.strictEqual(validateAndNormalizeUrl('http://intranet./clip.mp4', 'https://qubnexa.online').valid, false)
  assert.strictEqual(validateAndNormalizeUrl('http://[::127.0.0.1]/clip.mp4', 'https://qubnexa.online').valid, false)
  assert.strictEqual(validateAndNormalizeUrl('http://[fe90::1]/clip.mp4', 'https://qubnexa.online').valid, false)
  assert.strictEqual(validateAndNormalizeUrl('http://localhost:5173/demo.mp4', 'http://localhost:5173').valid, true)

  const origFetch = globalThis.fetch
  const origDocument = (globalThis as { document?: unknown }).document
  let videoElementRequests = 0
  let canceledCount = 0

  const installMockVideoDocument = () => {
    ;(globalThis as { document?: unknown }).document = {
      createElement: (tag: string) => {
        if (tag === 'video') {
          videoElementRequests += 1
          const mockVideo: Record<string, unknown> = {
            duration: 42,
            videoWidth: 1280,
            videoHeight: 720,
            onloadedmetadata: null,
            onseeked: null,
            onerror: null,
            removeAttribute: () => undefined,
            load: () => undefined,
          }
          Object.defineProperty(mockVideo, 'src', {
            set() {
              queueMicrotask(() => {
                const cb = mockVideo.onloadedmetadata as (() => void) | null
                cb?.()
              })
            },
          })
          return mockVideo
        }
        return {}
      },
    }
  }

  try {
    installMockVideoDocument()

    // Blocked redirects to localhost, private IPv4, and private IPv6 must fail closed without <video> fallback
    for (const unsafeRedirectTarget of [
      'http://localhost/internal.mp4',
      'http://127.0.0.1/internal.mp4',
      'http://10.0.0.5/internal.mp4',
      'http://[::1]/internal.mp4',
      'http://[fe90::1]/internal.mp4',
    ]) {
      globalThis.fetch = async () =>
        ({
          ok: true,
          status: 200,
          url: unsafeRedirectTarget,
          headers: new Headers({ 'content-type': 'video/mp4' }),
          body: {
            cancel: async () => {
              canceledCount += 1
            },
          },
        }) as unknown as Response

      const analysis = await analyzeVideoUrl('https://cdn.example.com/public.mp4')
      assert.strictEqual(
        analysis.capability,
        'invalid',
        `Expected blocked redirect ${unsafeRedirectTarget} to fail closed`
      )
      assert.strictEqual(analysis.statusLabel, 'Blocked Redirect Destination')
      assert.strictEqual(
        videoElementRequests,
        0,
        `Video metadata fallback must not run for blocked redirect ${unsafeRedirectTarget}`
      )

      await assert.rejects(
        () => downloadDirectVideo('https://cdn.example.com/public.mp4', 'demo.mp4', 'video/mp4', () => undefined),
        (err: unknown) => err instanceof UnsafeRedirectError && err.code === 'UNSAFE_REDIRECT'
      )
    }
    assert.ok(canceledCount >= 5)

    // Unrelated CORS/network fetch failure on a legitimate public URL must still use <video> metadata fallback
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch')
    }
    const corsFallbackAnalysis = await analyzeVideoUrl('https://cdn.example.com/public.mp4')
    assert.strictEqual(videoElementRequests, 1)
    assert.strictEqual(corsFallbackAnalysis.capability, 'cors-restricted')
    assert.strictEqual(corsFallbackAnalysis.durationSeconds, 42)
    assert.strictEqual(corsFallbackAnalysis.width, 1280)
    assert.strictEqual(corsFallbackAnalysis.height, 720)
  } finally {
    globalThis.fetch = origFetch
    if (origDocument === undefined) {
      delete (globalThis as { document?: unknown }).document
    } else {
      ;(globalThis as { document?: unknown }).document = origDocument
    }
  }
})

test('QrCodeGenerator rejects @ userinfo phishing, protocol-relative URLs, email query injection, and escapes vCard delimiters', () => {
  for (const badUrl of [
    'https://google.com@evil.example',
    'google.com@evil.example',
    '//evil.example/path',
    'https://///evil.example',
    'https://example.com/\nfoo',
  ]) {
    assert.strictEqual(validateUrlPayload(badUrl).valid, false, `Expected ${badUrl} rejected`)
  }

  assert.strictEqual(validateEmailPayload({ email: 'user@example.com?bcc=evil@attacker.test' }).valid, false)

  const vcard = validateVCardPayload({
    firstName: 'Ada;Admin',
    lastName: 'Lovelace,III\\Test',
    company: 'Analytical;Engines,Ltd',
  })
  assert.strictEqual(vcard.valid, true)
  assert.ok(vcard.value.includes('N:Lovelace\\,III\\\\Test;Ada\\;Admin;;;'))
  assert.ok(vcard.value.includes('ORG:Analytical\\;Engines\\,Ltd'))
})

test('SubtitleCleaner preserves ordinary dialogue colons, strips uppercase speaker labels and multiline VTT blocks, and exports .vtt', () => {
  const input = [
    'WEBVTT',
    'Kind: captions',
    '',
    'NOTE This is a multiline',
    'comment block that should not appear',
    '',
    'STYLE',
    '::cue { color: yellow; }',
    '',
    'REGION',
    'id:top width:40%',
    '',
    '01:02.500 --> 01:05.000 align:start position:20%',
    'NARRATOR: At 5:00 pm.',
    'Remember this: we leave.',
    'Note: x < 5 and y > 2',
  ].join('\n')

  const cleanedWithTimestamps = cleanSubtitles(input, {
    removeTimestamps: false,
    removeSequenceNumbers: true,
    removeSoundEffects: true,
    removeSpeakerLabels: true,
    removeHtmlTags: true,
    removeDuplicateLines: true,
    joinAsParagraphs: false,
    timeOffsetSeconds: 1.5,
  })
  assert.strictEqual(cleanedWithTimestamps.format, 'vtt')
  assert.ok(cleanedWithTimestamps.text.startsWith('WEBVTT\n\n01:04.000 --> 01:06.500 align:start position:20%'))
  assert.ok(!cleanedWithTimestamps.text.includes('comment block'))
  assert.ok(!cleanedWithTimestamps.text.includes('::cue'))
  assert.ok(!cleanedWithTimestamps.text.includes('id:top'))
  assert.ok(cleanedWithTimestamps.text.includes('\nAt 5:00 pm.\n'))
  assert.ok(cleanedWithTimestamps.text.includes('\nRemember this: we leave.\n'))
  assert.ok(cleanedWithTimestamps.text.includes('\nNote: x < 5 and y > 2'))
})

test('CloudNeuralTTSProvider preserves newer AbortController across stop() and aborts downloadAudio via AbortSignal', async () => {
  const origStorage = (globalThis as { localStorage?: Storage }).localStorage
  const origFetch = globalThis.fetch
  const abortedSignals: boolean[] = []

  ;(globalThis as { localStorage?: Storage }).localStorage = {
    getItem: (k: string) =>
      k === 'qubnexa_tts_cloud_config' ? JSON.stringify({ provider: 'openai', apiKey: 'sk-test-key' }) : null,
    setItem: () => undefined,
    removeItem: () => undefined,
    clear: () => undefined,
    key: () => null,
    length: 0,
  } as Storage

  globalThis.fetch = ((_url: string | URL | Request, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      const sig = init?.signal
      if (sig) {
        if (sig.aborted) {
          abortedSignals.push(true)
          reject(new DOMException('Aborted', 'AbortError'))
          return
        }
        sig.addEventListener(
          'abort',
          () => {
            abortedSignals.push(true)
            reject(new DOMException('Aborted', 'AbortError'))
          },
          { once: true }
        )
      }
    })) as typeof fetch

  try {
    const provider = new CloudNeuralTTSProvider()
    const opts = { voiceId: 'openai-alloy', rate: 1, pitch: 1, volume: 1 }

    const first = provider.speak('First sentence', opts, {})
    const second = provider.speak('Second sentence', opts, {})
    provider.stop()
    await Promise.allSettled([first, second])
    assert.strictEqual(abortedSignals.length, 2)

    const dlCtrl = new AbortController()
    const dlPromise = provider.downloadAudio('Download sentence', opts, undefined, dlCtrl.signal)
    dlCtrl.abort()
    await assert.rejects(
      () => dlPromise,
      (err: unknown) => err instanceof DOMException && err.name === 'AbortError'
    )
  } finally {
    globalThis.fetch = origFetch
    if (origStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage
    } else {
      ;(globalThis as { localStorage?: Storage }).localStorage = origStorage
    }
  }
})
