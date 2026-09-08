import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

const FOCUSABLE = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])'

/** A dialog that traps focus, closes on Escape and restores focus on exit. */
export default function Modal({ open, title, children, onClose, labelledBy = 'modal-title',
  size = 'md', dismissable = true, footer }) {
  const panel = useRef(null)
  const opener = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    opener.current = document.activeElement
    const node = panel.current
    const first = node?.querySelector('[data-autofocus]') || node?.querySelector(FOCUSABLE) || node
    first?.focus()

    const onKey = (e) => {
      if (e.key === 'Escape' && dismissable) { e.stopPropagation(); onClose?.() }
      if (e.key !== 'Tab' || !node) return
      // offsetParent is null inside a position:fixed dialog, so test
      // visibility by attribute instead of by layout.
      const items = [...node.querySelectorAll(FOCUSABLE)].filter(
        (el) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true')
      if (!items.length) return
      const firstEl = items[0]
      const lastEl = items[items.length - 1]
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus() }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus() }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      if (opener.current instanceof HTMLElement) opener.current.focus()
    }
  }, [open, onClose, dismissable])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-scrim"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (dismissable && e.target === e.currentTarget) onClose?.() }}
        >
          <motion.div
            ref={panel}
            className={`modal card-panel modal-${size}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            tabIndex={-1}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          >
            <div className="modal-head">
              <h2 id={labelledBy}>{title}</h2>
              {dismissable && (
                <button type="button" className="btn btn-icon btn-ghost" onClick={onClose}
                  aria-label="Close dialog">✕</button>
              )}
            </div>
            <div className="modal-body">{children}</div>
            {footer && <div className="modal-foot">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
