import {
  PDFDocument,
  PDFCheckBox,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  StandardFonts,
} from 'pdf-lib'
import type * as pdfjsLib from 'pdfjs-dist'
import type { PdfFormField, PdfFormValues, PdfFormWidget } from './types'

export interface ExtractedFormsResult {
  fields: PdfFormField[]
  hasAcroForm: boolean
  hasXfaForm: boolean
  initialValues: PdfFormValues
}

interface PdfJsAnnotation {
  subtype?: string
  fieldName?: string
  fieldType?: string
  rect?: [number, number, number, number]
  checkBox?: boolean
  radioButton?: boolean
  buttonValue?: string
  readOnly?: boolean
  multiLine?: boolean
  options?: Array<{ displayValue?: string; exportValue?: string }>
}

/**
 * Reads AcroForm fields from pdf-lib and resolves per-page normalized widget bounds
 * via PDF.js annotations so interactive form controls overlay cleanly on the page canvas.
 */
export async function extractPdfFormFields(
  arrayBuffer: ArrayBuffer,
  pdfDoc: pdfjsLib.PDFDocumentProxy | null
): Promise<ExtractedFormsResult> {
  let pdfLibDoc: PDFDocument
  try {
    pdfLibDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true })
  } catch {
    return { fields: [], hasAcroForm: false, hasXfaForm: false, initialValues: {} }
  }

  let form
  try {
    form = pdfLibDoc.getForm()
  } catch {
    return { fields: [], hasAcroForm: false, hasXfaForm: false, initialValues: {} }
  }

  const hasXfaForm = Boolean(typeof form.hasXFA === 'function' && form.hasXFA())
  const libFields = form.getFields()
  if (libFields.length === 0) {
    return { fields: [], hasAcroForm: false, hasXfaForm, initialValues: {} }
  }

  // Gather widget rectangles per field name from PDF.js pages (unrotated viewport -> 0..1 coords)
  const widgetsByName = new Map<string, PdfFormWidget[]>()
  if (pdfDoc) {
    for (let pIdx = 0; pIdx < pdfDoc.numPages; pIdx++) {
      let page: { getViewport: Function; getAnnotations: Function; cleanup?: () => void } | null = null
      try {
        page = await pdfDoc.getPage(pIdx + 1)
        const viewport = page!.getViewport({ scale: 1.0, rotation: 0 })
        const rawAnns = (await page!.getAnnotations({ intent: 'display' })) as PdfJsAnnotation[]
        for (const ann of rawAnns) {
          if (ann.subtype !== 'Widget' || !ann.fieldName || !ann.rect || ann.rect.length !== 4) {
            continue
          }
          const [rx1, ry1, rx2, ry2] = ann.rect
          const [vx1, vy1] = viewport.convertToViewportPoint(rx1, ry1)
          const [vx2, vy2] = viewport.convertToViewportPoint(rx2, ry2)
          const left = Math.min(vx1, vx2) / viewport.width
          const top = Math.min(vy1, vy2) / viewport.height
          const width = Math.abs(vx2 - vx1) / viewport.width
          const height = Math.abs(vy2 - vy1) / viewport.height

          if (width <= 0 || height <= 0) continue

          const list = widgetsByName.get(ann.fieldName) || []
          list.push({
            pageIndex: pIdx,
            x: Math.max(0, Math.min(1, left)),
            y: Math.max(0, Math.min(1, top)),
            width: Math.min(1, width),
            height: Math.min(1, height),
            buttonValue: ann.buttonValue,
          })
          widgetsByName.set(ann.fieldName, list)
        }
      } catch {
        // Skip annotation scan failures on individual pages
      } finally {
        page?.cleanup?.()
      }
    }
  }

  const fields: PdfFormField[] = []
  const initialValues: PdfFormValues = {}

  for (const field of libFields) {
    const name = field.getName()
    const readOnly = field.isReadOnly()
    const widgets = widgetsByName.get(name) || []

    if (field instanceof PDFTextField) {
      const val = field.getText() || ''
      initialValues[name] = val
      fields.push({
        name,
        type: 'text',
        value: val,
        readOnly,
        multiline: field.isMultiline(),
        widgets,
      })
    } else if (field instanceof PDFCheckBox) {
      const checked = field.isChecked()
      initialValues[name] = checked
      fields.push({
        name,
        type: 'checkbox',
        value: checked,
        readOnly,
        widgets,
      })
    } else if (field instanceof PDFRadioGroup) {
      const val = field.getSelected() || ''
      const options = field.getOptions()
      initialValues[name] = val
      fields.push({
        name,
        type: 'radio',
        value: val,
        options,
        readOnly,
        widgets,
      })
    } else if (field instanceof PDFDropdown) {
      const selected = field.getSelected()
      const val = selected.length > 0 ? selected[0] : ''
      const options = field.getOptions()
      initialValues[name] = val
      fields.push({
        name,
        type: 'dropdown',
        value: val,
        options,
        readOnly,
        widgets,
      })
    } else if (field instanceof PDFOptionList) {
      const selected = field.getSelected()
      const options = field.getOptions()
      initialValues[name] = selected
      fields.push({
        name,
        type: 'optionlist',
        value: selected,
        options,
        readOnly,
        widgets,
      })
    }
  }

  return {
    fields,
    hasAcroForm: fields.length > 0,
    hasXfaForm,
    initialValues,
  }
}

/**
 * Applies modified form values onto a pdf-lib PDFDocument and updates field appearances.
 * Optionally flattens all form fields into static page graphics and collects warnings
 * for XFA or unsupported field types so callers can alert the user instead of silently dropping data.
 */
export async function applyFormValuesToPdfLibDoc(
  pdfLibDoc: PDFDocument,
  values: PdfFormValues,
  flatten: boolean = false,
  warnings?: string[]
): Promise<boolean> {
  let form
  try {
    form = pdfLibDoc.getForm()
  } catch {
    return false
  }

  if (typeof form.hasXFA === 'function' && form.hasXFA()) {
    warnings?.push(
      'This PDF contains dynamic XFA form data which cannot be cleanly flattened during compression. Use Lossless mode to preserve dynamic forms.'
    )
  }

  const fields = form.getFields()
  if (fields.length === 0) return false

  let changed = false
  const hasValues = Boolean(values && Object.keys(values).length > 0)

  for (const field of fields) {
    const name = field.getName()
    const isSupportedType =
      field instanceof PDFTextField ||
      field instanceof PDFCheckBox ||
      field instanceof PDFRadioGroup ||
      field instanceof PDFDropdown ||
      field instanceof PDFOptionList

    if (!isSupportedType) {
      warnings?.push(
        `Form field "${name}" uses an unsupported type (${field.constructor?.name || 'Custom'}) and may render only its static appearance.`
      )
      continue
    }

    if (!hasValues || !(name in values)) continue
    const val = values[name]

    try {
      if (field instanceof PDFTextField) {
        field.setText(typeof val === 'string' ? val : String(val ?? ''))
        changed = true
      } else if (field instanceof PDFCheckBox) {
        if (val) field.check()
        else field.uncheck()
        changed = true
      } else if (field instanceof PDFRadioGroup) {
        if (typeof val === 'string' && val) {
          field.select(val)
        } else {
          field.clear()
        }
        changed = true
      } else if (field instanceof PDFDropdown) {
        if (typeof val === 'string' && val) {
          field.select(val)
        } else {
          field.clear()
        }
        changed = true
      } else if (field instanceof PDFOptionList) {
        const arr = Array.isArray(val) ? val : typeof val === 'string' && val ? [val] : []
        if (arr.length > 0) {
          field.select(arr)
        } else {
          field.clear()
        }
        changed = true
      }
    } catch (err) {
      warnings?.push(
        `Could not apply value for form field "${name}": ${err instanceof Error ? err.message : 'unsupported option or encoding'}.`
      )
    }
  }

  if (changed) {
    try {
      const font = await pdfLibDoc.embedFont(StandardFonts.Helvetica)
      form.updateFieldAppearances(font)
    } catch (err) {
      warnings?.push(
        `Could not regenerate visual appearances for all form fields (${err instanceof Error ? err.message : 'encoding error'}). Non-Latin text or custom fonts may require Lossless mode.`
      )
    }
  }

  if (flatten) {
    try {
      form.flatten()
    } catch (err) {
      warnings?.push(
        `Some interactive form widgets could not be flattened (${err instanceof Error ? err.message : 'malformed widget'}).`
      )
    }
  }

  return changed || flatten
}
