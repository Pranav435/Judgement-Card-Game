import { AnimatePresence, motion } from 'framer-motion'

/**
 * The two things the app needs to be able to say for itself: that it cannot
 * reach the network, and that a newer version is ready.
 */
export function OfflineBanner({ message }) {
  return (
    <AnimatePresence>
      {message && message.tone !== 'connecting' && (
        <motion.div
          className={`net-banner net-${message.tone}`}
          role="status"
          aria-live="polite"
          initial={{ y: -60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -60, opacity: 0 }}
        >
          <span className="net-dot" aria-hidden="true" />
          <span className="net-text">
            <strong>{message.title}</strong>
            {message.detail && <span className="net-detail"> {message.detail}</span>}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function UpdateBanner({ show, onApply, blocked }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="update-banner"
          role="status"
          aria-live="polite"
          initial={{ y: 60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 60, opacity: 0 }}
        >
          <span>
            <strong>A new version is ready.</strong>{' '}
            {blocked
              ? 'It will install when this game finishes.'
              : 'Installing…'}
          </span>
          {blocked && (
            <button type="button" className="btn btn-sm btn-primary" onClick={onApply}>
              Update now
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
