import React from 'react'
import { X, FileCheck2, AlertTriangle, Info, Check } from 'lucide-react'
import type { PdfDocumentInfo, PdfFormField, PdfFormValues } from './types'

interface FormsPanelProps {
  isOpen: boolean
  onClose: () => void
  documentInfo?: PdfDocumentInfo
  formFields: PdfFormField[]
  formValues: PdfFormValues
  flattenForms: boolean
  onToggleFlatten: (flatten: boolean) => void
  onChangeValue: (name: string, val: string | boolean | string[]) => void
  onNavigateToOriginalPage: (originalPageIndex: number) => void
}

export const FormsPanel: React.FC<FormsPanelProps> = ({
  isOpen,
  onClose,
  documentInfo,
  formFields,
  formValues,
  flattenForms,
  onToggleFlatten,
  onChangeValue,
  onNavigateToOriginalPage,
}) => {
  if (!isOpen) return null

  return (
    <aside className="fixed inset-y-0 right-0 z-40 md:static md:z-10 w-72 sm:w-80 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1020] md:bg-white/95 md:dark:bg-[#0B1020]/90 backdrop-blur-md flex flex-col flex-shrink-0 shadow-2xl md:shadow-none text-xs">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
          <FileCheck2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <span>Interactive Form Fields ({formFields.length})</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {documentInfo?.hasXfaForm && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
            <div className="text-[11px] leading-relaxed">
              This PDF uses legacy Adobe XFA dynamic form structures. Only standard AcroForm fields can be filled directly; XFA-only scripts are unsupported.
            </div>
          </div>
        )}

        {formFields.length === 0 ? (
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#11182D]/40 text-center space-y-2">
            <Info className="h-6 w-6 text-slate-400 mx-auto" />
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              No Fillable AcroForm Fields Detected
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              This PDF does not contain native interactive form fields. You can still fill flat forms visually using the <strong>Text</strong>, <strong>Signature</strong>, and <strong>Stamp</strong> tools.
            </p>
          </div>
        ) : (
          <>
            <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#11182D]/40 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  Flatten Form Values on Export
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  Off preserves editable AcroForm inputs; On bakes answers permanently.
                </div>
              </div>
              <input
                type="checkbox"
                checked={flattenForms}
                onChange={(e) => onToggleFlatten(e.target.checked)}
                className="h-4 w-4 rounded text-blue-600 cursor-pointer"
              />
            </label>

            <div className="space-y-3">
              {formFields.map((field) => {
                const val = field.name in formValues ? formValues[field.name] : field.value
                const firstWidgetPage = field.widgets[0]?.pageIndex

                return (
                  <div
                    key={field.name}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#050814]/50 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800 dark:text-slate-200 truncate" title={field.name}>
                        {field.name}
                      </span>
                      {firstWidgetPage !== undefined && (
                        <button
                          type="button"
                          onClick={() => onNavigateToOriginalPage(firstWidgetPage)}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold hover:bg-blue-500/20 cursor-pointer"
                        >
                          Locate
                        </button>
                      )}
                    </div>

                    {field.type === 'checkbox' && (
                      <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          disabled={field.readOnly}
                          checked={Boolean(val)}
                          onChange={(e) => onChangeValue(field.name, e.target.checked)}
                          className="h-4 w-4 rounded text-blue-600"
                        />
                        <span>{val ? 'Checked' : 'Unchecked'}</span>
                      </label>
                    )}

                    {(field.type === 'radio' || field.type === 'dropdown') && (
                      <select
                        disabled={field.readOnly}
                        value={typeof val === 'string' ? val : ''}
                        onChange={(e) => onChangeValue(field.name, e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                      >
                        <option value="">-- Select Option --</option>
                        {(field.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    )}

                    {field.type === 'optionlist' && (
                      <select
                        multiple
                        disabled={field.readOnly}
                        value={Array.isArray(val) ? val : []}
                        onChange={(e) => {
                          const opts = Array.from(e.target.selectedOptions).map((o) => o.value)
                          onChangeValue(field.name, opts)
                        }}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                      >
                        {(field.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    )}

                    {field.type === 'text' && (
                      <input
                        type="text"
                        readOnly={field.readOnly}
                        value={typeof val === 'string' ? val : ''}
                        onChange={(e) => onChangeValue(field.name, e.target.value)}
                        placeholder={field.readOnly ? 'Read-only field' : 'Enter value...'}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11182D]"
                      />
                    )}
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>

      {formFields.length > 0 && (
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#050814]/60 text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 font-medium">
          <Check className="h-3.5 w-3.5 flex-shrink-0" />
          <span>Form inputs save into PDF on Download</span>
        </div>
      )}
    </aside>
  )
}
