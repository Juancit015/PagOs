import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

interface ModalProps {
  title: string
  children: ReactNode
  footer: ReactNode
  onClose: () => void
  closeDisabled?: boolean
  initialFocusRef?: RefObject<HTMLElement | null>
  icon?: ReactNode
  centered?: boolean
}

export default function Modal({
  title,
  children,
  footer,
  onClose,
  closeDisabled = false,
  initialFocusRef,
  icon,
  centered = false,
}: ModalProps) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const target = initialFocusRef?.current ?? dialogRef.current
    target?.focus()
    return () => {
      if (previouslyFocused?.isConnected) previouslyFocused.focus()
    }
  }, [initialFocusRef])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!closeDisabled) {
          event.preventDefault()
          onClose()
        }
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      )
      if (focusable.length === 0) {
        event.preventDefault()
        dialogRef.current.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [closeDisabled, onClose])

  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50">
      <div
        className="flex min-h-full items-center justify-center p-4 sm:p-6"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !closeDisabled) onClose()
        }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl outline-none"
        >
          {icon && <div className={`mb-3 ${centered ? 'flex justify-center' : ''}`}>{icon}</div>}
          <h2
            id={titleId}
            className={`text-lg font-semibold text-slate-900 ${centered ? 'text-center' : ''}`}
          >
            {title}
          </h2>
          <div className={`mt-2 ${centered ? 'text-center' : ''}`}>{children}</div>
          {footer}
        </div>
      </div>
    </div>,
    document.body,
  )
}
