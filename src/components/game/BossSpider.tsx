import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { FxCue } from '../../animation/timeline'
import { BOSS_H, BOSS_W } from '../../art/bossSpiders'
import { bossSpiderUrl } from '../../art/sprites'
import type { BoardLayout } from '../../animation/layout'
import type { BossId, RoundEvent } from '../../modes/arcade/types'
import { listen } from '../../services/bus'
import { BOSS_HD as HD, BossPortrait } from './BossPortrait'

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
  return <HangingSpider boss={boss} layout={layout} />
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

/** A aranha pequena, pendurada no vão do topo, que faz o gesto quando a regra age. */
function HangingSpider({ boss, layout }: { boss: BossId; layout: BoardLayout }) {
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
      if (signal.type === 'invalid' && boss === 'warden') gesture(0)
      if (signal.type !== 'timeline' || signal.cause !== 'action') return
      const cue = signal.timeline.fx.find((f: FxCue) => CUES[boss](f.event))
      if (cue) gesture(cue.at)
    })
    const pending = timers.current
    return () => { stop(); pending.forEach((t) => { clearTimeout(t) }) }
  }, [boss])

  // O vão entre o último espaço de sequência e o monte: a aranha usa a maior escala inteira que cabe.
  const slotW = layout.cardW * layout.slotScale
  const left = (layout.slots.at(-1)?.x ?? 0) + slotW
  const right = layout.stock.x
  const room = Math.min(right - left - 12, layout.cardH * layout.slotScale * 1.35 * (BOSS_W / BOSS_H))
  const scale = Math.max(1, Math.floor(room / BOSS_W))
  const w = BOSS_W * scale, h = BOSS_H * scale
  const top = Math.max(4, (layout.slots[0]?.y ?? 0) + (layout.cardH * layout.slotScale - h) / 2)
  const style = { left: (left + right) / 2 - w / 2, top, width: w, height: h, '--px': `${scale}px`, '--fall': `${-(top + h)}px` } as CSSProperties

  const img = (pose: 'rest' | 'step' | 'blink' | 'act', className?: string) =>
    <img className={className} src={bossSpiderUrl(boss, pose)} alt="" draggable={false} />
  return (
    <span
      className="boss-spider"
      data-boss={boss}
      data-act={act || undefined}
      style={style}
      aria-hidden="true"
      onAnimationEnd={(e) => {
        // Ao pousar, o primeiro gesto: o chefe se apresenta.
        if (e.animationName === 'boss-drop') { setAct(true); timers.current.push(window.setTimeout(() => { setAct(false) }, ACT_MS)) }
      }}
    >
      <i className="thread" />
      <span className="body">
        {img('rest')}
        {img('step', 'pose pose-step')}
        {img('blink', 'pose pose-blink')}
        {img('act', 'pose pose-act')}
      </span>
    </span>
  )
}
