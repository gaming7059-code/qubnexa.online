import React from 'react'
import { mapNormalizedWidgetBox } from './pdfCoordinates'
import type { PageCropMargins, PdfFormField, PdfFormValues } from './types'

interface FormsOverlayProps {
  originalPageIndex: number
  isBlank?: boolean
  sourceDocId?: string
  rotation: number
  scale: number
  basePageWidth: number
  basePageHeight: number
  crop?: PageCropMargins
  marginPt?: number
  targetPageSize?: { width: number; height: number; label?: string }
  formFields: PdfFormField[]
  formValues: PdfFormValues
  onChangeValue: (name: string, val: string | boolean | string[]) => void
}

/**
 * Overlays interactive AcroForm inputs, checkboxes, radio buttons, and dropdowns
 * cleanly on top of matching widget coordinates inside the PDF preview canvas.
 */
export const FormsOverlay: React.FC<FormsOverlayProps> = ({
  originalPageIndex,
  isBlank,
  sourceDocId = 'primary',
  rotation,
  scale,
  basePageWidth,
  basePageHeight,
  crop,
  marginPt,
  targetPageSize,
  formFields,
  formValues,
  onChangeValue,
}) => {
  if (isBlank || originalPageIndex < 0 || sourceDocId !== 'primary' || formFields.length === 0) {
    return null
  }

  const widgetsOnPage: Array<{
    field: PdfFormField
    widgetIndex: number
    left: number
    top: number
    width: number
    height: number
    buttonValue?: string
  }> = []

  for (const field of formFields) {
    field.widgets.forEach((w, idx) => {
      if (w.pageIndex !== originalPageIndex) return
      const box = mapNormalizedWidgetBox(
        w.x,
        w.y,
        w.width,
        w.height,
        rotation,
        basePageWidth,
        basePageHeight,
        { crop, marginPt, targetPageSize }
      )
      if (!box.visible) return
      widgetsOnPage.push({
        field,
        widgetIndex: idx,
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        buttonValue: w.buttonValue,
      })
    })
  }

  if (widgetsOnPage.length === 0) return null

  return (
    <div className="absolute inset-0 pointer-events-none z-20">
      {widgetsOnPage.map(({ field, widgetIndex, left, top, width, height, buttonValue }) => {
        const currentVal = field.name in formValues ? formValues[field.name] : field.value
        const style: React.CSSProperties = {
          left: `${left * 100}%`,
          top: `${top * 100}%`,
          width: `${Math.max(0.015, width) * 100}%`,
          height: `${Math.max(0.015, height) * 100}%`,
          fontSize: `${Math.max(10, Math.round(12 * scale))}px`,
        }

        if (field.type === 'checkbox') {
          return (
            <input
              key={`${field.name}-${widgetIndex}`}
              type="checkbox"
              aria-label={field.name}
              title={field.name}
              disabled={field.readOnly}
              checked={Boolean(currentVal)}
              onChange={(e) => onChangeValue(field.name, e.target.checked)}
              onPointerDown={(e) => e.stopPropagation()}
              style={style}
              className="pointer-events-auto absolute cursor-pointer accent-blue-600 bg-blue-50/70 rounded-xs border border-blue-500/60 shadow-2xs"
            />
          )
        }

        if (field.type === 'radio') {
          const targetOpt = buttonValue || field.options?.[widgetIndex] || ''
          return (
            <input
              key={`${field.name}-${widgetIndex}`}
              type="radio"
              name={`pdf-form-${field.name}`}
              aria-label={`${field.name} ${targetOpt}`}
              title={`${field.name}: ${targetOpt}`}
              disabled={field.readOnly}
              checked={currentVal === targetOpt}
              onChange={() => onChangeValue(field.name, targetOpt)}
              onPointerDown={(e) => e.stopPropagation()}
              style={style}
              className="pointer-events-auto absolute cursor-pointer accent-blue-600"
            />
          )
        }

        if (field.type === 'dropdown') {
          return (
            <select
              key={`${field.name}-${widgetIndex}`}
              aria-label={field.name}
              disabled={field.readOnly}
              value={typeof currentVal === 'string' ? currentVal : ''}
              onChange={(e) => onChangeValue(field.name, e.target.value)}
              onPointerDown={(e) => e.stopPropagation()}
              style={style}
              className="pointer-events-auto absolute bg-blue-50/90 text-slate-900 border border-blue-500/70 rounded-xs px-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select...</option>
              {(field.options || []).map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          )
        }

        if (field.multiline) {
          return (
            <textarea
              key={`${field.name}-${widgetIndex}`}
              aria-label={field.name}
              title={field.name}
              readOnly={field.readOnly}
              value={typeof currentVal === 'string' ? currentVal : ''}
              onChange={(e) => onChangeValue(field.name, e.target.value)}
              onPointerDown={(e) => e.stopPropagation()}
              style={style}
              className="pointer-events-auto absolute bg-blue-50/85 text-slate-900 border border-blue-500/70 rounded-xs px-1 py-0.5 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          )
        }

        return (
          <input
            key={`${field.name}-${widgetIndex}`}
            type="text"
            aria-label={field.name}
            title={field.name}
            readOnly={field.readOnly}
            value={typeof currentVal === 'string' ? currentVal : ''}
            onChange={(e) => onChangeValue(field.name, e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            style={style}
            className="pointer-events-auto absolute bg-blue-50/85 text-slate-900 border border-blue-500/70 rounded-xs px-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        )
      })}
    </div>
  )
}
