import { animate } from 'motion/react'
import { useEffect, useRef } from 'react'
import { currentPace } from '../../animation/timeline'
import { formatNumber } from '../../utils/format'

/** Número que rola até o novo valor e pisca na cor do ganho ou da perda. */
export function CountUp({ value, from, duration = 0.45 }: { value: number; from?: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const shown = useRef(from ?? value)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const start = shown.current
    const write = (n: number) => {
      shown.current = n
      element.textContent = formatNumber(Math.round(n))
    }
    if (start === value || currentPace().scale === 0) {
      write(value)
      return
    }
    element.dataset['trend'] = value > start ? 'up' : 'down'
    const controls = animate(start, value, { duration, ease: 'easeOut', onUpdate: write })
    const timer = setTimeout(() => { delete element.dataset['trend'] }, 420)
    return () => {
      controls.stop()
      clearTimeout(timer)
    }
  }, [value, duration])
  return <span ref={ref} className="count">{formatNumber(from ?? value)}</span>
}
