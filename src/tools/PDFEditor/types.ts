export type EditorToolMode =
  | 'select'
  | 'editText'
  | 'text'
  | 'textbox'
  | 'draw'
  | 'highlight'
  | 'underline'
  | 'strikethrough'
  | 'rectangle'
  | 'circle'
  | 'line'
  | 'arrow'
  | 'stickyNote'
  | 'stamp'
  | 'image'
  | 'signature'

export type StampPreset =
  | 'APPROVED'
  | 'CONFIDENTIAL'
  | 'DRAFT'
  | 'FINAL'
  | 'REVIEWED'
  | 'VOID'
  | 'URGENT'

export interface SavedSignature {
  id: string
  dataUrl: string
  title?: string
  createdAt: number
  aspectRatio: number // natural width / height
}

export interface ImageCropData {
  x: number // normalized [0, 1] relative to original image width
  y: number // normalized [0, 1] relative to original image height
  width: number // normalized [0, 1] relative to original image width
  height: number // normalized [0, 1] relative to original image height
}

export interface PageCropMargins {
  top: number // normalized [0, 0.45]
  right: number // normalized [0, 0.45]
  bottom: number // normalized [0, 0.45]
  left: number // normalized [0, 0.45]
}

export interface DetectedTextItem {
  id: string
  str: string
  x: number // normalized [0, 1] relative to visible page width
  y: number // normalized [0, 1] relative to visible page height
  width: number // normalized [0, 1] relative to visible page width
  height: number // normalized [0, 1] relative to visible page height
  fontSize: number // estimated px font size
  fontName?: string
  fontFamily?: string
  color?: string
  backgroundColor?: string
  isBold?: boolean
  isItalic?: boolean
  isUnderline?: boolean
  isMonospace?: boolean
  isSerif?: boolean
  textAlign?: 'left' | 'center' | 'right'
  lineSpacing?: number
  rotation?: number
  transform?: number[]
  pdfX?: number
  pdfY?: number
  pdfWidth?: number
  pdfHeight?: number
}

export interface Point {
  x: number
  y: number
}

export interface Annotation {
  id: string
  pageIndex: number // The index of the page in the current document (0-based)
  type: EditorToolMode
  x: number // Relative coordinate (0 to 1 relative to page width)
  y: number // Relative coordinate (0 to 1 relative to page height)
  width: number
  height: number
  text?: string
  fontSize?: number
  color?: string
  backgroundColor?: string
  strokeColor?: string
  strokeWidth?: number
  fillColor?: string
  opacity?: number
  points?: Point[] // For freehand pen and highlighter
  isOpen?: boolean // For sticky notes expand/collapse
  author?: string // For sticky notes
  // Stamp properties
  stampPreset?: StampPreset | 'CUSTOM'
  stampIncludeDate?: boolean
  // Vector PDF text replacement metadata
  isPdfTextReplacement?: boolean
  originalText?: string
  pdfX?: number
  pdfY?: number
  pdfWidth?: number
  pdfHeight?: number
  fontName?: string
  fontFamily?: string
  isBold?: boolean
  isItalic?: boolean
  isUnderline?: boolean
  isMonospace?: boolean
  isSerif?: boolean
  textAlign?: 'left' | 'center' | 'right'
  lineSpacing?: number
  autoFit?: boolean
  rotation?: number
  // Image & Signature properties
  imageUrl?: string
  originalImageUrl?: string
  cropData?: ImageCropData
  isSignature?: boolean
  signatureType?: 'draw' | 'type' | 'upload'
}

export interface PDFPageItem {
  id: string // Unique identifier for React keys
  originalIndex: number // 0-based index in the original loaded PDF (-1 if blank or image)
  rotation: number // 0, 90, 180, 270 degrees
  width: number
  height: number
  isBlank?: boolean
  sourceDocId?: string // 'primary' or custom ID for inserted/merged PDFs
  crop?: PageCropMargins
  marginPt?: number // Extra uniform white border around original content in PDF points
  targetPageSize?: { width: number; height: number; label?: string }
}

export interface SourcePdfDocument {
  id: string
  name: string
  pdfDoc: any // pdfjsLib.PDFDocumentProxy
  arrayBuffer: ArrayBuffer
  hasUnrecoverableEncryption?: boolean
}

export interface HistoryState {
  pages: PDFPageItem[]
  annotations: Annotation[]
}

export interface PdfSecuritySettings {
  enabled: boolean
  userPassword?: string // Document open password
  ownerPassword?: string // Master permissions password
  algorithm: 'AES-256' | 'RC4'
  allowPrinting: boolean // Printing permission
  allowHighQualityPrint: boolean // High-res printing
  allowCopying: boolean // Copying / content extraction permission
  allowModifying: boolean // Document modification permission
  allowAnnotating: boolean // Commenting & annotation permission
  allowFillingForms: boolean // Form filling permission
  allowAssembly: boolean // Page assembly permission
  removeExistingEncryption?: boolean
}

export interface PdfMetadata {
  title: string
  author: string
  subject: string
  keywords: string
  creator: string
  producer: string
}

export interface PdfDocumentInfo {
  pageCount: number
  fileSize: number
  isEncryptedSource: boolean
  hasUnrecoverableEncryption?: boolean
  encryptionAlgorithm?: 'AES-256' | 'RC4'
  hasAcroForm: boolean
  hasXfaForm: boolean
  formFieldCount: number
}

export interface WatermarkSettings {
  enabled: boolean
  text: string
  fontSize: number
  color: string
  opacity: number // 0.05 to 1
  rotation: number // degrees, e.g. -45
  position: 'diagonal' | 'center' | 'top' | 'bottom' | 'tile'
  pageScope: 'all' | 'odd' | 'even' | 'custom'
  customRange?: string
}

export interface PageNumberSettings {
  enabled: boolean
  position:
    | 'bottom-center'
    | 'bottom-right'
    | 'bottom-left'
    | 'top-center'
    | 'top-right'
    | 'top-left'
  format: 'number' | 'page-n' | 'n-of-total' | 'page-n-of-total'
  startNumber: number
  fontSize: number
  color: string
  marginPt: number
  skipFirstPage: boolean
}

export interface HeaderFooterSettings {
  enabled: boolean
  headerLeft: string
  headerCenter: string
  headerRight: string
  footerLeft: string
  footerCenter: string
  footerRight: string
  fontSize: number
  color: string
  marginPt: number
  skipFirstPage: boolean
}

export type PdfFormFieldType = 'text' | 'checkbox' | 'radio' | 'dropdown' | 'optionlist'

export interface PdfFormWidget {
  pageIndex: number // 0-based page index in source document
  x: number // normalized [0, 1] unrotated top-left
  y: number // normalized [0, 1] unrotated top-left
  width: number // normalized [0, 1]
  height: number // normalized [0, 1]
  buttonValue?: string
}

export interface PdfFormField {
  name: string
  type: PdfFormFieldType
  value: string | boolean | string[]
  options?: string[]
  readOnly?: boolean
  multiline?: boolean
  widgets: PdfFormWidget[]
}

export type PdfFormValues = Record<string, string | boolean | string[]>

export type CompressionLevel = 'lossless' | 'balanced' | 'strong'

export interface CompressionPreviewResult {
  level: CompressionLevel
  originalSize: number
  optimizedSize: number
  reductionPercent: number
  bytes: Uint8Array
  previewDataUrl: string
  rasterized: boolean
}
