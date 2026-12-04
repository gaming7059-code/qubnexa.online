import type React from 'react'
import { createPortal } from 'react-dom'

/**
 * Renders modals, dialogs, and toast layers directly into document.body
 * so parent section transforms or animations cannot clip or occlude them.
 */
export const ModalPortal: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (typeof document === 'undefined') {
    return <>{children}</>
  }
  return createPortal(children, document.body)
}
