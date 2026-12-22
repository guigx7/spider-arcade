import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { FxCue } from '../../animation/timeline'
import type { BoardLayout } from '../../animation/layout'
import type { BossId, RoundEvent } from '../../modes/arcade/types'
import { listen } from '../../services/bus'
import { BOSS_HD as HD, BossPortrait, DealerPortrait } from './BossPortrait'

/** Quando a regra do chefe age, a aranha faz o gesto: o cadeado fecha, a moeda cai, a runa acende. */
const CUES: Record<BossId, (event: RoundEvent) => boolean> = {
  warden: (e) => e.type === 'tally',
  reflection: (e) => e.type === 'tally',
  'cursed-king': (e) => e.type === 'tally' || e.type === 'lifted',
  weaver: (e) => e.type === 'tally',
  collector: (e) => e.type === 'points' && e.breakdown.kind === 'column',
  fog: (e) => e.type === 'used',
  tollkeeper: (e) => e.type === 'coins' && e.delta < 0,
  monolith: (e) => e.type === 'tally' || (e.type === 'points' && e.breakdown.kind === 'cascade'),
}
const ACT_MS = 900

/**
 * A aranha do chefe, pendurada no vão entre os espaços de sequência e o monte.
 * Desce pelo fio quando a rodada abre e depois fica ali, viva.
 */
export function BossSpider({ boss, layout }: { boss: BossId; layout: BoardLayout }) {
  // Primeiro a entrada grande no meio da mesa; quando ela sobe, a aranha pequena desce no vão.
  const [entered, setEntered] = useState(reducedMotion)
  if (!entered) return <BossEntrance boss={boss} layout={layout} onDone={() => { setEntered(true) }} />
  return (
    <HangingSpider name={boss} layout={layout} cue={CUES[boss]} onInvalid={boss === 'warden'}>
      {(scale) => <BossPortrait boss={boss} scale={scale} />}
    </HangingSpider>
  )
}

/** Sem chefe, quem fica no vão é a aranha da casa, ao lado do nome do modo. Ela festeja cada sequência. */
export function DealerSpider({ layout }: { layout: BoardLayout }) {
  return (
    <HangingSpider name="dealer" layout={layout} cue={(e) => e.type === 'complete'} from={layout.width / 2 + 96}>
      {(scale) => <DealerPortrait scale={scale} />}
    </HangingSpider>
  )
}

const reducedMotion = (): boolean =>
  document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A aranha grande desce no meio da mesa na maior escala inteira que cabe, se apresenta e sobe. */
function BossEntrance({ boss, layout, onDone }: { boss: BossId; layout: BoardLayout; onDone: () => void }) {
  const scale = Math.max(1, Math.floor(Math.min(layout.width * 0.7, layout.height * 0.6) / HD))
  const size = HD * scale
  const top = Math.max(0, (layout.height - size) * 0.4)
  const style = { left: layout.width / 2 - size / 2, top, width: size, height: size, '--px': `${scale}px`, '--fall': `${-(top + size)}px` } as CSSProperties
  return (
    <span className="boss-entrance" style={style} aria-hidden="true" onAnimationEnd={(e) => { if (e.animationName === 'boss-entrance') onDone() }}>
      <i className="thread" />
      <BossPortrait boss={boss} scale={scale} />
    </span>
  )
}

/** A aranha grande, pendurada no vão do topo, que passeia e faz o gesto quando a regra age. */
function HangingSpider({ name, layout, cue, onInvalid = false, from = 0, children }: {
  name: string
  layout: BoardLayout
  cue: (event: RoundEvent) => boolean
  /** Também reage a jogada recusada. */
  onInvalid?: boolean
  /** Começo do vão, quando há algo escrito antes. */
  from?: number
  children: (scale: number) => ReactNode
}) {
  const [act, setAct] = useState(false)
  const timers = useRef<number[]>([])

  useEffect(() => {
    const gesture = (delay: number) => {
      timers.current.push(window.setTimeout(() => {
        setAct(true)
        timers.current.push(window.setTimeout(() => { setAct(false) }, ACT_MS))
      }, delay))
    }
    const stop = listen((signal) => {
      if (signal.type === 'invalid' && onInvalid) gesture(0)
      if (signal.type !== 'timeline' || signal.cause !== 'action') return
      const hit = signal.timeline.fx.find((f: FxCue) => cue(f.event))
      if (hit) gesture(hit.at)
    })
    const pending = timers.current
    return () => { stop(); pending.forEach((t) => { clearTimeout(t) }) }
    // `cue` só muda junto com `name`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, onInvalid])

  // O vão entre o último espaço de sequência e o rótulo do monte: a aranha grande pendura do alto da mesa
  // e passeia de um lado para o outro. A escala é a maior que cabe em pixels inteiros da tela.
  const slotW = layout.cardW * layout.slotScale
  const left = Math.max(from, (layout.slots.at(-1)?.x ?? 0) + slotW + 8)
  const right = layout.stock.x - (!layout.compact && layout.width > 760 ? 150 : 12)
  // Pode descer um pouco atrás do alto das colunas: as cartas ficam por cima das patas.
  const room = Math.min(layout.columnY + layout.cardH * 0.45, right - left)
  const step = 1 / Math.max(2, Math.round(window.devicePixelRatio || 1))
  if (right - left < HD * 0.5) return null
  const scale = Math.max(0.5, Math.floor(room / HD / step) * step)
  const size = HD * scale
  const roam = Math.max(0, (right - left - size) / 2)
  const style = {
    left: (left + right) / 2 - size / 2, top: 0, width: size, height: size,
    '--px': `${Math.max(1, Math.round(scale))}px`, '--roam': `${roam}px`, '--fall': `${-size}px`,
  } as CSSProperties
  return (
    <span className="boss-hang" data-boss={name} data-act={act || undefined} style={style} aria-hidden="true">
      <span className="roam">
        <span className="sway"><i className="thread" />{children(scale)}</span>
      </span>
    </span>
  )
}
