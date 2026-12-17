import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { useUi } from '../../store/uiStore'

export function ToastLayer() {
  const toast = useUi((s) => s.toast)
  const announcement = useUi((s) => s.announcement)
  const dismiss = useUi((s) => s.dismissToast)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => { dismiss(toast.id) }, 2200)
    return () => { clearTimeout(timer) }
  }, [toast, dismiss])
  return (
    <>
      <div className="toast-layer">
        <AnimatePresence mode="popLayout">
          {toast && (
            <motion.p
              key={toast.id}
              className="toast"
              data-tone={toast.tone}
              initial={{ opacity: 0, y: 14, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
            >
              {toast.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
    </>
  )
}
