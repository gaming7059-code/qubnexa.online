import test from 'node:test'
import assert from 'node:assert'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { encryptPDF } from '@pdfsmaller/pdf-encrypt'
import { decryptPDF } from '@pdfsmaller/pdf-decrypt'
import {
  computeFitZoom,
  expandHeaderFooterText,
  formatPageNumberText,
  hexToRgb,
  mapNormalizedWidgetBox,
  parsePageRangeIndices,
  sanitizePdfFileName,
  visualRectToPdfRect,
  visualTextToPdfCoords,
} from './pdfCoordinates.ts'
import { applyFormValuesToPdfLibDoc } from './pdfFormsEngine.ts'
import { inspectPdfEncryption, validatePdfFile, validateRasterImageFile } from './pdfSecurityAndValidation.ts'
import {
  applyPageGeometryToPdfPage,
  applyPdfMetadata,
  drawDocumentOverlaysToPdfPage,
  drawStampToPdfPage,
  extractPdfMetadata,
  optimizePdfBytes,
} from './pdfUtilitiesEngine.ts'
import type { Annotation } from './types.ts'

test('pdfCoordinates: pure color, filename, page range, header/footer, and zoom math', () => {
  assert.deepStrictEqual(hexToRgb('#fff'), { r: 1, g: 1, b: 1 })
  assert.deepStrictEqual(hexToRgb('#2563eb').r.toFixed(2), '0.15')
  assert.strictEqual(sanitizePdfFileName('../../bad:name?.txt'), 'bad_name_.txt.pdf')
  assert.deepStrictEqual(parsePageRangeIndices(5, 'odd'), [0, 2, 4])
  assert.deepStrictEqual(parsePageRangeIndices(5, 'even'), [1, 3])
  assert.deepStrictEqual(parsePageRangeIndices(6, 'custom', '4-6, 2'), [1, 3, 4, 5])

  assert.strictEqual(
    formatPageNumberText(1, 5, {
      enabled: true,
      position: 'bottom-center',
      format: 'page-n-of-total',
      startNumber: 1,
      fontSize: 11,
      color: '#000',
      marginPt: 20,
      skipFirstPage: false,
    }),
    'Page 2 of 5'
  )

  assert.strictEqual(
    expandHeaderFooterText('Page {page}/{total} • {date}', 3, 10, '2026-12-04'),
    'Page 3/10 • 2026-12-04'
  )

  const fit = computeFitZoom('page', 900, 700, 595, 842, 40)
  assert.ok(fit > 0.7 && fit < 0.85, `Expected ~0.78, got ${fit}`)

  const r0 = visualRectToPdfRect(10, 20, 100, 40, 500, 800, 0)
  assert.deepStrictEqual(r0, { x: 10, y: 740, width: 100, height: 40 })
  const t90 = visualTextToPdfCoords(25, 50, 500, 800, 90)
  assert.strictEqual(t90.rotate, -90)
})

test('pdfSecurityAndValidation: accepts valid %PDF- file and blocks malformed or SVG files', async () => {
  const validPdfFile = new File([new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n')], 'ok.pdf', {
    type: 'application/pdf',
  })
  assert.deepStrictEqual(await validatePdfFile(validPdfFile), { valid: true })

  const spoofedPdf = new File([new TextEncoder().encode('<html>not a pdf</html>')], 'fake.pdf', {
    type: 'application/pdf',
  })
  const badPdfRes = await validatePdfFile(spoofedPdf)
  assert.strictEqual(badPdfRes.valid, false)
  assert.ok(badPdfRes.error?.includes('%PDF-'))

  const svgFile = new File(['<svg><script>alert(1)</script></svg>'], 'xss.svg', { type: 'image/svg+xml' })
  const svgRes = await validateRasterImageFile(svgFile)
  assert.strictEqual(svgRes.valid, false)

  // Valid PNG magic bytes
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
  const pngFile = new File([pngBytes], 'stamp.png', { type: 'image/png' })
  assert.deepStrictEqual(await validateRasterImageFile(pngFile), { valid: true })
})

test('pdfEngine round-trip: edit, form fill, crop/margin, watermark, metadata, encrypt & decrypt', async () => {
  const doc = await PDFDocument.create()
  const p1 = doc.addPage([595.28, 841.89])
  const p2 = doc.addPage([595.28, 841.89])
  const form = doc.getForm()
  const nameField = form.createTextField('FullName')
  nameField.setText('')
  nameField.addToPage(p1, { x: 50, y: 700, width: 200, height: 24 })
  const consentBox = form.createCheckBox('AgreeBox')
  consentBox.addToPage(p1, { x: 50, y: 660, width: 18, height: 18 })
  p2.drawText('Page Two Content', { x: 50, y: 700, size: 16 })

  await applyFormValuesToPdfLibDoc(doc, { FullName: 'Alice Reviewer', AgreeBox: true }, false)

  applyPageGeometryToPdfPage(doc.getPage(0), {
    id: 'p1',
    originalIndex: 0,
    rotation: 0,
    width: 595.28,
    height: 841.89,
    crop: { top: 0.05, right: 0.05, bottom: 0.05, left: 0.05 },
  })

  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold)
  const regFont = await doc.embedFont(StandardFonts.Helvetica)

  const stampAnn: Annotation = {
    id: 'stamp-1',
    pageIndex: 1,
    type: 'stamp',
    x: 0.2,
    y: 0.2,
    width: 0.25,
    height: 0.09,
    text: 'APPROVED',
    stampPreset: 'APPROVED',
    stampIncludeDate: true,
    color: '#16a34a',
  }
  drawStampToPdfPage(doc.getPage(1), boldFont, regFont, stampAnn, 595.28, 841.89, 0)

  for (let i = 0; i < 2; i++) {
    drawDocumentOverlaysToPdfPage(
      doc.getPage(i),
      regFont,
      boldFont,
      i,
      2,
      0,
      {
        enabled: true,
        text: 'INTERNAL',
        fontSize: 36,
        color: '#64748b',
        opacity: 0.2,
        rotation: -45,
        position: 'diagonal',
        pageScope: 'all',
      },
      {
        enabled: true,
        position: 'bottom-center',
        format: 'page-n-of-total',
        startNumber: 1,
        fontSize: 10,
        color: '#334155',
        marginPt: 20,
        skipFirstPage: false,
      },
      {
        enabled: true,
        headerLeft: 'QUBNEXA',
        headerCenter: '',
        headerRight: '{date}',
        footerLeft: '',
        footerCenter: '',
        footerRight: '{page}/{total}',
        fontSize: 9,
        color: '#475569',
        marginPt: 18,
        skipFirstPage: false,
      }
    )
  }

  applyPdfMetadata(doc, {
    title: 'Signed Contract',
    author: 'QUBNEXA QA',
    subject: 'Audit',
    keywords: 'pdf, test',
    creator: 'QUBNEXA',
    producer: 'QUBNEXA',
  })

  const exported = await doc.save({ useObjectStreams: true })
  const reopened = await PDFDocument.load(exported)
  assert.strictEqual(reopened.getPageCount(), 2)
  assert.strictEqual(reopened.getTitle(), 'Signed Contract')
  assert.strictEqual(reopened.getAuthor(), 'QUBNEXA QA')
  assert.strictEqual(reopened.getForm().getTextField('FullName').getText(), 'Alice Reviewer')
  assert.strictEqual(reopened.getForm().getCheckBox('AgreeBox').isChecked(), true)
  const cropBox = reopened.getPage(0).getCropBox()
  assert.ok(cropBox.width < 595, `Expected cropped width < 595, got ${cropBox.width}`)

  // Lossless compression & metadata strip check
  const optRes = await optimizePdfBytes(exported, 'lossless', {
    stripMetadata: true,
    totalPages: 2,
  })
  const strippedDoc = await PDFDocument.load(optRes.bytes)
  assert.strictEqual(extractPdfMetadata(strippedDoc).author, '')

  // Encrypt with AES-256 and verify decryptPDF unlocks with valid password
  const encryptedBytes = await encryptPDF(exported, 'OpenPass#2026', {
    ownerPassword: 'OwnerPass#2026',
    algorithm: 'AES-256',
    allowPrinting: true,
    allowHighQualityPrint: false,
    allowCopying: false,
    allowModifying: false,
    allowAnnotating: true,
    allowFillingForms: true,
    allowAssembly: false,
  })
  const encStatus = await inspectPdfEncryption(encryptedBytes)
  assert.strictEqual(encStatus.encrypted, true)
  assert.strictEqual(encStatus.algorithm, 'AES-256')

  const unlockedBytes = await decryptPDF(encryptedBytes, 'OpenPass#2026')
  const unlockedDoc = await PDFDocument.load(unlockedBytes)
  assert.strictEqual(unlockedDoc.getPageCount(), 2)

  // Verify form flatten removes editable fields cleanly
  await applyFormValuesToPdfLibDoc(unlockedDoc, { FullName: 'Flattened', AgreeBox: true }, true)
  assert.strictEqual(unlockedDoc.getForm().getFields().length, 0)
})

test('mapNormalizedWidgetBox aligns AcroForm widgets across rotation, crop, and margins', () => {
  // Uncropped 0-deg baseline passes straight through
  const base = mapNormalizedWidgetBox(0.1, 0.2, 0.4, 0.05, 0, 600, 800)
  assert.strictEqual(base.visible, true)
  assert.ok(Math.abs(base.top - 0.2) < 1e-6)

  // Cropping 5% from the top shifts y=0.20 up to (0.20 - 0.05) / 0.95 ≈ 0.15789
  const cropped = mapNormalizedWidgetBox(0.1, 0.2, 0.4, 0.05, 0, 600, 800, {
    crop: { top: 0.05, right: 0, bottom: 0, left: 0 },
  })
  assert.strictEqual(cropped.visible, true)
  assert.ok(Math.abs(cropped.top - 0.15 / 0.95) < 1e-4)
  assert.ok(Math.abs(cropped.height - 0.05 / 0.95) < 1e-4)

  // Adding 20pt margins centers the uncropped box inward and scales its normalized span down
  const margined = mapNormalizedWidgetBox(0, 0, 1, 1, 0, 600, 800, { marginPt: 20 })
  assert.ok(Math.abs(margined.left - 20 / 640) < 1e-4)
  assert.ok(Math.abs(margined.top - 20 / 840) < 1e-4)
})

const TINY_JPEG_DATA_URL =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q=='

test('Balanced and Strong compression preserve unsaved text, checkbox, radio, and dropdown values without mutating source', async () => {
  const srcDoc = await PDFDocument.create()
  const p1 = srcDoc.addPage([595, 842])
  const p2 = srcDoc.addPage([595, 842])
  const form = srcDoc.getForm()

  const textField = form.createTextField('FullName')
  textField.setText('Initial Name')
  textField.addToPage(p1, { x: 80, y: 700, width: 200, height: 24 })

  const checkBox = form.createCheckBox('Consent')
  checkBox.addToPage(p1, { x: 80, y: 650, width: 18, height: 18 })

  const radio = form.createRadioGroup('Plan')
  radio.addOptionToPage('Basic', p2, { x: 80, y: 700, width: 16, height: 16 })
  radio.addOptionToPage('Pro', p2, { x: 140, y: 700, width: 16, height: 16 })
  radio.select('Basic')

  const dropdown = form.createDropdown('Region')
  dropdown.addOptions(['US', 'EU', 'APAC'])
  dropdown.select('US')
  dropdown.addToPage(p2, { x: 80, y: 650, width: 120, height: 24 })

  const originalBytes = await srcDoc.save()
  const unsavedValues = {
    FullName: 'Nina Reviewer',
    Consent: true,
    Plan: 'Pro',
    Region: 'EU',
  }

  for (const level of ['balanced', 'strong'] as const) {
    // Isolate a temporary copy just like OptimizeExportModal before rasterization
    const tempDoc = await PDFDocument.load(originalBytes)
    const warnings: string[] = []
    await applyFormValuesToPdfLibDoc(tempDoc, unsavedValues, true, warnings)
    assert.deepStrictEqual(warnings, [])
    assert.strictEqual(tempDoc.getForm().getFields().length, 0)

    const flattenedBytes = await tempDoc.save({ useObjectStreams: true })
    const flattenedCheck = await PDFDocument.load(flattenedBytes)
    assert.strictEqual(flattenedCheck.getPageCount(), 2)
    assert.strictEqual(flattenedCheck.getForm().getFields().length, 0)

    const renderedScales: number[] = []
    const compressed = await optimizePdfBytes(flattenedBytes, level, {
      totalPages: 2,
      renderPageToImage: async (_idx, scale) => {
        renderedScales.push(scale)
        return { dataUrl: TINY_JPEG_DATA_URL, widthPt: 595, heightPt: 842 }
      },
    })

    assert.strictEqual(compressed.rasterized, true)
    assert.strictEqual(renderedScales.length, 2)
    assert.ok(renderedScales.every((s) => s === (level === 'balanced' ? 1.5 : 1.0)))

    const reopenedCompressed = await PDFDocument.load(compressed.bytes)
    assert.strictEqual(reopenedCompressed.getPageCount(), 2)
  }

  // Original source bytes remain completely untouched
  const untouchedSource = await PDFDocument.load(originalBytes)
  assert.strictEqual(untouchedSource.getForm().getTextField('FullName').getText(), 'Initial Name')
  assert.strictEqual(untouchedSource.getForm().getCheckBox('Consent').isChecked(), false)
  assert.strictEqual(untouchedSource.getForm().getRadioGroup('Plan').getSelected(), 'Basic')
  assert.deepStrictEqual(untouchedSource.getForm().getDropdown('Region').getSelected(), ['US'])

  // Lossless mode preserves interactive fields cleanly without rasterizing
  const losslessDoc = await PDFDocument.load(originalBytes)
  await applyFormValuesToPdfLibDoc(losslessDoc, unsavedValues, false)
  const losslessRes = await optimizePdfBytes(await losslessDoc.save({ useObjectStreams: true }), 'lossless', {
    totalPages: 2,
  })
  assert.strictEqual(losslessRes.rasterized, false)
  const reopenedLossless = await PDFDocument.load(losslessRes.bytes)
  assert.strictEqual(reopenedLossless.getForm().getTextField('FullName').getText(), 'Nina Reviewer')
  assert.strictEqual(reopenedLossless.getForm().getCheckBox('Consent').isChecked(), true)
  assert.strictEqual(reopenedLossless.getForm().getRadioGroup('Plan').getSelected(), 'Pro')
  assert.deepStrictEqual(reopenedLossless.getForm().getDropdown('Region').getSelected(), ['EU'])
})

test('applyFormValuesToPdfLibDoc warns on unsupported field subclasses without failing silently', async () => {
  const doc = await PDFDocument.create()
  const page = doc.addPage([400, 400])
  const form = doc.getForm()
  const btn = form.createButton('SubmitFormBtn')
  btn.addToPage('Submit', page, { x: 50, y: 50, width: 100, height: 30 })

  const warnings: string[] = []
  await applyFormValuesToPdfLibDoc(doc, {}, true, warnings)
  assert.ok(warnings.some((w) => w.includes('SubmitFormBtn')))
})

test('inspectPdfEncryption fails closed when encryption headers are malformed or unparseable', async () => {
  const garbageRes = await inspectPdfEncryption(new Uint8Array([0x00, 0xff, 0x13, 0x37]))
  assert.strictEqual(garbageRes.encrypted, true)
  assert.strictEqual(garbageRes.indeterminate, true)

  const malformedEncryptBytes = new TextEncoder().encode(
    '%PDF-1.7\n1 0 obj\n<< /Encrypt 999 0 R >>\nendobj\ntrailer\n<< /Encrypt 999 0 R >>\n%%EOF'
  )
  const malformedRes = await inspectPdfEncryption(malformedEncryptBytes)
  assert.strictEqual(malformedRes.encrypted, true)
})
