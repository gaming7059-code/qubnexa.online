export interface PassField {
  key: string
  label: string
  value: string
}

export interface PassData {
  description: string
  formatVersion: number
  organizationName: string
  passTypeIdentifier: string
  serialNumber: string
  backgroundColor: string
  foregroundColor: string
  labelColor: string
  logoText: string
  barcode?: {
    format: string
    message: string
    messageEncoding: string
    altText?: string
  }
  type: 'boardingPass' | 'eventTicket' | 'coupon' | 'storeCard' | 'generic'
  headerFields?: PassField[]
  primaryFields?: PassField[]
  secondaryFields?: PassField[]
  auxiliaryFields?: PassField[]
  backFields?: PassField[]
}

export const MAX_PKPASS_ARCHIVE_BYTES = 25 * 1024 * 1024 // 25 MB archive limit
export const MAX_PKPASS_ENTRY_UNCOMPRESSED_BYTES = 32 * 1024 * 1024 // 32 MB per-entry ceiling
export const MAX_PKPASS_TOTAL_UNCOMPRESSED_BYTES = 64 * 1024 * 1024 // 64 MB total archive ceiling

/**
 * Normalizes a potentially missing PassKit field label cleanly without throwing.
 */
export function formatPassFieldLabel(label?: unknown): string {
  if (label === null || label === undefined) return ''
  return String(label).toUpperCase()
}

/**
 * Converts text to WinAnsi-safe ASCII/Latin-1 while preserving numeric 0 and common typography.
 */
export function toWinAnsiSafeText(input: unknown): string {
  if (input === null || input === undefined) return ''
  return String(input)
    .replace(/•/g, '*')
    .replace(/[→➔]/g, '->')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
}

function normalizeFieldArray(raw: unknown): PassField[] {
  if (!Array.isArray(raw)) return []
  return raw.map((item, idx) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    return {
      key: typeof obj.key === 'string' && obj.key ? obj.key : `field-${idx}`,
      label: typeof obj.label === 'string' ? obj.label : '',
      value: obj.value === null || obj.value === undefined ? '' : String(obj.value),
    }
  })
}

export function normalizePassData(parsed: Record<string, unknown>): PassData {
  let detectedType: PassData['type'] = 'generic'
  const typedSection =
    parsed.boardingPass ||
    parsed.eventTicket ||
    parsed.coupon ||
    parsed.storeCard ||
    parsed.generic

  if (parsed.boardingPass) detectedType = 'boardingPass'
  else if (parsed.eventTicket) detectedType = 'eventTicket'
  else if (parsed.coupon) detectedType = 'coupon'
  else if (parsed.storeCard) detectedType = 'storeCard'

  const sectionObj = (
    typedSection && typeof typedSection === 'object' ? typedSection : {}
  ) as Record<string, unknown>

  const header = normalizeFieldArray(parsed.headerFields ?? sectionObj.headerFields)
  const primary = normalizeFieldArray(parsed.primaryFields ?? sectionObj.primaryFields)
  const secondary = normalizeFieldArray(parsed.secondaryFields ?? sectionObj.secondaryFields)
  const auxiliary = normalizeFieldArray(parsed.auxiliaryFields ?? sectionObj.auxiliaryFields)
  const back = normalizeFieldArray(parsed.backFields ?? sectionObj.backFields)

  const rawBarcode =
    parsed.barcode && typeof parsed.barcode === 'object'
      ? (parsed.barcode as Record<string, unknown>)
      : Array.isArray(parsed.barcodes) &&
        parsed.barcodes[0] &&
        typeof parsed.barcodes[0] === 'object'
      ? (parsed.barcodes[0] as Record<string, unknown>)
      : undefined

  return {
    description: typeof parsed.description === 'string' ? parsed.description : 'Wallet Pass',
    formatVersion: typeof parsed.formatVersion === 'number' ? parsed.formatVersion : 1,
    organizationName:
      typeof parsed.organizationName === 'string' ? parsed.organizationName : 'Pass Issuer',
    passTypeIdentifier:
      typeof parsed.passTypeIdentifier === 'string' ? parsed.passTypeIdentifier : 'pass.wallet.item',
    serialNumber: typeof parsed.serialNumber === 'string' ? parsed.serialNumber : 'PASS-0000',
    backgroundColor:
      typeof parsed.backgroundColor === 'string' ? parsed.backgroundColor : '#1e293b',
    foregroundColor:
      typeof parsed.foregroundColor === 'string' ? parsed.foregroundColor : '#ffffff',
    labelColor: typeof parsed.labelColor === 'string' ? parsed.labelColor : '#94a3b8',
    logoText: typeof parsed.logoText === 'string' ? parsed.logoText : '',
    barcode: rawBarcode
      ? {
          format: typeof rawBarcode.format === 'string' ? rawBarcode.format : 'PKBarcodeFormatQR',
          message: typeof rawBarcode.message === 'string' ? rawBarcode.message : '',
          messageEncoding:
            typeof rawBarcode.messageEncoding === 'string' ? rawBarcode.messageEncoding : 'iso-8859-1',
          altText: typeof rawBarcode.altText === 'string' ? rawBarcode.altText : undefined,
        }
      : undefined,
    type: detectedType,
    headerFields: header,
    primaryFields: primary,
    secondaryFields: secondary,
    auxiliaryFields: auxiliary,
    backFields: back,
  }
}

/**
 * Decompresses raw DEFLATE bytes with strict streaming uncompressed byte ceiling to mitigate ZIP bombs.
 */
export async function decompressDeflateRawBounded(
  compressedData: Uint8Array,
  maxUncompressedBytes: number = MAX_PKPASS_ENTRY_UNCOMPRESSED_BYTES
): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Compressed pass format requires a modern browser with deflate DecompressionStream.')
  }

  const ds = new DecompressionStream('deflate-raw')
  const writer = ds.writable.getWriter()
  const reader = ds.readable.getReader()

  const writePromise = (async () => {
    try {
      const CHUNK_SIZE = 64 * 1024
      for (let offset = 0; offset < compressedData.byteLength; offset += CHUNK_SIZE) {
        const chunk = compressedData.subarray(offset, offset + CHUNK_SIZE)
        await writer.write(new Uint8Array(chunk))
      }
      await writer.close()
    } catch {
      // Ignored if reader aborts/cancels the stream due to size limit or malformed deflate stream
    }
  })()

  const chunks: Uint8Array[] = []
  let totalBytes = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        totalBytes += value.byteLength
        if (totalBytes > maxUncompressedBytes) {
          await reader.cancel().catch(() => undefined)
          await writer.abort().catch(() => undefined)
          throw new Error(
            `PKPASS archive entry exceeds the ${Math.round(maxUncompressedBytes / (1024 * 1024))} MB uncompressed limit.`
          )
        }
        chunks.push(value)
      }
    }
  } finally {
    await writePromise.catch(() => undefined)
  }

  const output = new Uint8Array(totalBytes)
  let pos = 0
  for (const c of chunks) {
    output.set(c, pos)
    pos += c.byteLength
  }
  return output
}

/**
 * Extracts and validates pass.json from an Apple Wallet .pkpass ZIP buffer with strict archive/entry size caps.
 */
export async function extractPassJsonFromBuffer(buffer: ArrayBuffer): Promise<PassData> {
  if (buffer.byteLength === 0) {
    throw new Error('Uploaded .pkpass file is empty.')
  }
  if (buffer.byteLength > MAX_PKPASS_ARCHIVE_BYTES) {
    throw new Error('File exceeds 25MB maximum limit. Please upload an authentic Apple Wallet .pkpass file.')
  }

  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)

  // Locate End of Central Directory (0x06054b50)
  let compressedSizeFromCd = -1
  let uncompressedSizeFromCd = -1
  let localHeaderOffsetFromCd = -1
  let foundCd = false

  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      const diskNumber = view.getUint16(i + 4, true)
      const cdStartDisk = view.getUint16(i + 6, true)
      if (diskNumber !== 0 || cdStartDisk !== 0) {
        throw new Error('Multi-disk or split ZIP archives are not supported for .pkpass files.')
      }

      const totalEntries = view.getUint16(i + 10, true)
      const cdSize = view.getUint32(i + 12, true)
      const cdOffset = view.getUint32(i + 16, true)
      if (cdOffset >= bytes.length || cdOffset + cdSize > bytes.length) {
        continue
      }

      foundCd = true
      let cursor = cdOffset
      let declaredTotalUncompressed = 0

      for (let e = 0; e < totalEntries && cursor + 46 <= cdOffset + cdSize; e++) {
        if (view.getUint32(cursor, true) !== 0x02014b50) break
        const cdCompSize = view.getUint32(cursor + 20, true)
        const cdUncompSize = view.getUint32(cursor + 24, true)
        const fnameLen = view.getUint16(cursor + 28, true)
        const extraLen = view.getUint16(cursor + 30, true)
        const commentLen = view.getUint16(cursor + 32, true)
        if (cursor + 46 + fnameLen > bytes.length) break

        if (cdUncompSize === 0xffffffff || cdCompSize === 0xffffffff) {
          throw new Error('ZIP64 archives are not supported for .pkpass files.')
        }
        declaredTotalUncompressed += cdUncompSize
        if (declaredTotalUncompressed > MAX_PKPASS_TOTAL_UNCOMPRESSED_BYTES) {
          throw new Error('PKPASS total uncompressed archive size exceeds the 64 MB safety limit.')
        }

        const fname = new TextDecoder('utf-8').decode(bytes.subarray(cursor + 46, cursor + 46 + fnameLen))
        if (fname === 'pass.json') {
          compressedSizeFromCd = cdCompSize
          uncompressedSizeFromCd = cdUncompSize
          localHeaderOffsetFromCd = view.getUint32(cursor + 42, true)
        }
        cursor += 46 + fnameLen + extraLen + commentLen
      }
      if (localHeaderOffsetFromCd !== -1) break
    }
  }

  // Fallback linear scan of Local File Headers if Central Directory was missing
  let headerOffset = localHeaderOffsetFromCd
  if (headerOffset === -1 && !foundCd) {
    let cursor = 0
    while (cursor + 30 <= bytes.length) {
      if (view.getUint32(cursor, true) !== 0x04034b50) {
        cursor++
        continue
      }
      const fnameLen = view.getUint16(cursor + 26, true)
      const extraLen = view.getUint16(cursor + 28, true)
      const compSize = view.getUint32(cursor + 18, true)
      if (cursor + 30 + fnameLen > bytes.length) break
      const fname = new TextDecoder('utf-8').decode(bytes.subarray(cursor + 30, cursor + 30 + fnameLen))
      if (fname === 'pass.json') {
        headerOffset = cursor
        break
      }
      if (compSize === 0) break
      cursor = cursor + 30 + fnameLen + extraLen + compSize
    }
  }

  if (
    headerOffset === -1 ||
    headerOffset + 30 > bytes.length ||
    view.getUint32(headerOffset, true) !== 0x04034b50
  ) {
    throw new Error('Could not locate pass.json inside this .pkpass archive.')
  }

  const compression = view.getUint16(headerOffset + 8, true)
  const localCompSize = view.getUint32(headerOffset + 18, true)
  const localUncompSize = view.getUint32(headerOffset + 22, true)
  const effectiveCompSize = compressedSizeFromCd >= 0 ? compressedSizeFromCd : localCompSize
  const declaredUncompSize = uncompressedSizeFromCd >= 0 ? uncompressedSizeFromCd : localUncompSize

  if (declaredUncompSize > MAX_PKPASS_ENTRY_UNCOMPRESSED_BYTES) {
    throw new Error('pass.json uncompressed size exceeds the 32 MB safety limit.')
  }

  const fileNameLen = view.getUint16(headerOffset + 26, true)
  const extraFieldLen = view.getUint16(headerOffset + 28, true)
  const dataStart = headerOffset + 30 + fileNameLen + extraFieldLen

  if (effectiveCompSize <= 0 || dataStart + effectiveCompSize > bytes.length) {
    throw new Error('Invalid or truncated pass.json entry sizes in .pkpass archive.')
  }

  const compressedData = bytes.subarray(dataStart, dataStart + effectiveCompSize)
  let rawJsonBytes: Uint8Array
  if (compression === 0) {
    if (compressedData.byteLength > MAX_PKPASS_ENTRY_UNCOMPRESSED_BYTES) {
      throw new Error('pass.json entry exceeds the 32 MB safety limit.')
    }
    rawJsonBytes = compressedData
  } else if (compression === 8) {
    rawJsonBytes = await decompressDeflateRawBounded(
      compressedData,
      MAX_PKPASS_ENTRY_UNCOMPRESSED_BYTES
    )
  } else {
    throw new Error(`Unsupported ZIP compression method (${compression}) in .pkpass archive.`)
  }

  let parsedRaw: unknown
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(rawJsonBytes)
    parsedRaw = JSON.parse(text)
  } catch {
    throw new Error('pass.json contains malformed UTF-8 or invalid JSON.')
  }

  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    throw new Error('pass.json root must be a valid PassKit JSON object.')
  }

  return normalizePassData(parsedRaw as Record<string, unknown>)
}
