import { THEMES } from '../../themes/themes'
import { useSettings } from '../../store/settingsStore'
import { Web } from './Web'

const around = (n: number, fn: (angle: number, i: number) => string) => Array.from({ length: n }, (_, i) => fn((i / n) * Math.PI * 2, i)).join('')
const at = (r: number, a: number) => `${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`

/** Espiral de braços em degraus, como tinta puxada pelo ralo. */
const SPIRAL = around(8, (start) => {
  const points = Array.from({ length: 22 }, (_, k) => at(3 + k * 2.15, start + k * 0.17))
  return `M${points.join('L')}`
})
const RAYS = around(24, (a, i) => `M${at(19, a - 0.09)}L${at(i % 2 ? 27 : 34, a)}L${at(19, a + 0.09)}`)
const TICKS = around(48, (a, i) => `M${at(41, a)}L${at(i % 4 ? 42.4 : 44, a)}`)

/** Desenho gravado na mesa; cada cena tem o seu. */
export function TableEmblem({ className = '' }: { className?: string }) {
  const { scene } = THEMES[useSettings((s) => s.theme)]
  if (scene === 'silk') return <Web rings={7} spokes={12} className={className} />
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" stroke="currentColor" aria-hidden="true">
      {scene === 'vortex'
        ? <><path d={SPIRAL} strokeWidth="0.9" /><circle cx="50" cy="50" r="48" strokeWidth="0.5" /></>
        : (
          <>
            <path d={RAYS} strokeWidth="0.4" />
            <path d={TICKS} strokeWidth="0.4" />
            {[17, 38, 41, 47].map((r) => <circle key={r} cx="50" cy="50" r={r} strokeWidth="0.35" />)}
            <path d="M57 36.5A15 15 0 1 0 57 63.5A13 13 0 0 1 57 36.5Z" strokeWidth="0.5" fill="currentColor" fillOpacity="0.25" />
          </>
        )}
    </svg>
  )
}
