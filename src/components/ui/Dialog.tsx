import { motion } from 'motion/react'
import { useEffect, useId, useRef, type ReactNode } from 'react'

/**
 * Modal da casa. O resto da tela fica `inert` (ver App), então o foco não
 * escapa; aqui só o colocamos dentro e o devolvemos ao sair.
 */
export function Dialog({ title, children, onClose, wide, tone = 'plain', className = '', behind }: {
  title: ReactNode
  children: ReactNode
  onClose?: () => void
  wide?: boolean
  tone?: 'plain' | 'reward' | 'danger'
  className?: string
  /** Enfeite entre o escurecimento e o painel. */
  behind?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    const before = document.activeElement
    const panel = ref.current
    const first = panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel
    first?.focus({ preventScroll: true })
    return () => { if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true }) }
  }, [])
  useEffect(() => {
    if (!onClose) return
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    addEventListener('keydown', key, true)
    return () => { removeEventListener('keydown', key, true) }
  }, [onClose])

  return (
    <motion.div
      className="dialog-shade"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}
    >
      {behind}
      <motion.div
        ref={ref}
        className={`dialog ${className}`}
        data-tone={tone}
        data-wide={wide || undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        initial={{ y: 70, scale: 0.82, rotate: -2.5 }}
        animate={{ y: 0, scale: 1, rotate: 0 }}
        exit={{ y: 30, scale: 0.94, rotate: 1, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 19 }}
      >
        <h2 id={id}>{title}</h2>
        {children}
      </motion.div>
    </motion.div>
  )
}
