import { animate, motion, useMotionValue, useTransform, type AnimationPlaybackControls } from 'motion/react'
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { columnOffsets, type BoardLayout } from '../../animation/layout'
import { cueFor, currentPace, DUR } from '../../animation/timeline'
import { backUrl, faceUrl } from '../../art/sprites'
import type { DeckId } from '../../art/cardArt'
import type { Rank, Suit } from '../../game/types'
import type { ThemeId } from '../../themes/themes'
import { cardHandles } from './cardHandles'

export type CardMark = 'none' | 'selected' | 'target' | 'drop' | 'hint' | 'hint-target'

export interface PlayingCardProps {
  readonly id: number
  readonly suit: Suit
  readonly rank: Rank
  readonly faceUp: boolean
  readonly x: number
  readonly y: number
  readonly z: number
  readonly scale: number
  readonly column: number
  readonly index: number
  readonly zone: 'column' | 'stock' | 'done'
  readonly buried: boolean
  readonly movable: boolean
  readonly mark: CardMark
  readonly focused: boolean
  readonly dimmed: boolean
  /** Muda a cada recusa, para repetir o tremor. */
  readonly shake: number
  readonly layout: BoardLayout
  readonly theme: ThemeId
  readonly deck: DeckId
  /** Arcade: carta oculta já vista (Visão, Mapa), com o rótulo do que ela é. */
  readonly peek?: string | undefined
  /** Arcade: encantamento ou maldição da carta. */
  readonly enchant?: string | undefined
}

type Bezier = [number, number, number, number]
const EASE_OUT: Bezier = [0.22, 0.9, 0.3, 1]
/** Pouso com leve passagem do ponto. */
const EASE_LAND: Bezier = [0.25, 0.9, 0.35, 1.06]
/** Recolhimento: o eixo Y recua antes de subir, e a diferença entre os eixos desenha a curva. */
const EASE_RUN: Bezier = [0.5, 0, 0.2, 1]
const EASE_RUN_Y: Bezier = [0.5, -0.45, 0.35, 1]
const EASE_DEAL_Y: Bezier = [0.45, 0, 0.35, 1]
const s = (ms: number) => ms / 1000

export const PlayingCard = memo(function PlayingCard(p: PlayingCardProps) {
  const { id, x, y, z, scale, faceUp, layout } = p
  const root = useRef<HTMLDivElement>(null)
  const running = useRef<AnimationPlaybackControls[]>([])
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  // Toda carta nasce no baralho de compra; a entrada da mesa é só o primeiro movimento.
  const mx = useMotionValue(layout.stock.x)
  const my = useMotionValue(layout.stock.y)
  const ms = useMotionValue(layout.stock.scale)
  const flip = useMotionValue(1)
  const nudge = useMotionValue(0)
  const tilt = useMotionValue(0)
  const hop = useMotionValue(0)
  const pop = useMotionValue(1)
  const squash = useMotionValue(1)
  // Parada, a carta não carrega transform nenhum: só as que se movem custam composição.
  const transform = useTransform(() => {
    const [n, h, t, p1, q, f] = [nudge.get(), hop.get(), tilt.get(), pop.get(), squash.get(), flip.get()]
    if (n === 0 && h === 0 && t === 0 && p1 === 1 && q === 1 && f === 1) return 'none'
    const turn = f === 1 ? '' : ` perspective(${layout.cardW * 5}px) rotateY(${(1 - Math.abs(f)) * (f < 0 ? -90 : 90)}deg)`
    return `translate(${n}px, ${h}px) rotate(${t}deg) scale(${p1 * (2 - q)}, ${p1 * q})${turn}`
  })
  const [shownUp, setShownUp] = useState(false)
  const [glint, setGlint] = useState(false)

  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const halt = () => {
      timers.current.forEach(clearTimeout)
      timers.current = []
      running.current.forEach((a) => { a.stop() })
      running.current = []
      delete element.dataset['cheer']
      hop.set(0)
      pop.set(1)
      squash.set(1)
    }
    cardHandles.set(id, { x: mx, y: my, tilt, element, halt })
    return () => {
      halt()
      cardHandles.delete(id)
    }
  }, [id, mx, my, tilt, hop, pop, squash])

  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const cue = cueFor(id)
    const settle = () => { element.style.zIndex = String(z) }
    const still = Math.abs(mx.get() - x) < 0.5 && Math.abs(my.get() - y) < 0.5 && ms.get() === scale
    cardHandles.get(id)?.halt()
    if (still || cue.duration === 0) {
      mx.jump(x)
      my.jump(y)
      ms.jump(scale)
      tilt.jump(0)
      settle()
      return
    }
    const pace = currentPace().scale
    const track = (...list: AnimationPlaybackControls[]) => { running.current.push(...list) }
    const at = (ms: number, fn: () => void) => { timers.current.push(setTimeout(fn, ms)) }
    const land = () => {
      settle()
      track(animate(squash, [1, 0.94, 1.025, 1], { duration: s(170 * pace), ease: 'easeOut' }))
    }
    const go = (tx: number, ty: number, ts: number, duration: number, delay: number, style: 'move' | 'deal' | 'run', done: () => void) => {
      const dx = tx - mx.get()
      const distance = Math.hypot(dx, ty - my.get())
      const timing = { duration: s(duration), delay: s(delay) }
      const [easeX, easeY] = style === 'run' ? [EASE_RUN, EASE_RUN_Y] : style === 'deal' ? [EASE_OUT, EASE_DEAL_Y] : [EASE_LAND, EASE_LAND]
      track(
        animate(mx, tx, { ...timing, ease: easeX }),
        animate(ms, ts, { ...timing, ease: style === 'run' ? EASE_RUN : EASE_OUT }),
        animate(my, ty, { ...timing, ease: easeY, onComplete: done }),
      )
      if (style === 'run') {
        // Sobe num arco, cresce no meio do voo e gira uma volta antes de pousar na pilha.
        track(
          animate(tilt, [tilt.get(), tx < mx.get() ? -360 : 360], { ...timing, ease: EASE_RUN, onComplete: () => { tilt.jump(0) } }),
          animate(hop, [0, -Math.min(layout.cardH * 0.7, distance * 0.22), 0], { ...timing, ease: 'easeInOut' }),
          animate(pop, [1, 1.22, 1], { ...timing, ease: 'easeInOut' }),
        )
      } else if (style === 'deal') {
        track(animate(tilt, [0, dx < 0 ? -16 : 10, 0], { ...timing, ease: 'easeInOut' }))
      } else if (Math.abs(dx) > 2) {
        // Arco proporcional ao percurso; a carta se inclina para onde vai.
        const lean = Math.max(-11, Math.min(11, dx * 0.045))
        track(
          animate(tilt, [tilt.get(), lean, 0], { ...timing, ease: 'easeInOut' }),
          animate(hop, [0, -Math.min(38, distance * 0.1), 0], { ...timing, ease: 'easeInOut' }),
          animate(pop, [1, 1.07, 1], { ...timing, ease: 'easeInOut' }),
        )
      } else if (tilt.get() !== 0) track(animate(tilt, 0, { duration: s(duration) }))
    }
    if (cue.cheer) {
      const { cheer } = cue
      // Até sair da coluna a carta mantém a ordem da pilha; em voo, a última a sair passa por cima.
      element.style.zIndex = String(1000 + cheer.index)
      at(cheer.at, () => {
        const time = { duration: s(DUR.cheer * pace), ease: 'easeOut' as const }
        track(animate(hop, [0, -layout.cardH * 0.13, 0], time), animate(pop, [1, 1.06, 1], time))
        element.dataset['cheer'] = 'true'
      })
      at((cue.via?.hold ?? cue.delay), () => {
        delete element.dataset['cheer']
        element.style.zIndex = String(1100 - cheer.index)
      })
    } else element.style.zIndex = String(1000 + z)

    if (cue.via) {
      const { via } = cue
      const offset = columnOffsets(via.cards, layout)[via.index] ?? 0
      element.style.zIndex = String(1000 + via.index)
      go(layout.columnX[via.column] ?? x, layout.columnY + offset, 1, cue.duration, cue.delay, 'move', () => undefined)
      at(via.hold, () => { go(x, y, scale, DUR.run * pace, 0, 'run', settle) })
    } else {
      const fromStock = p.zone === 'column' && ms.get() !== 1
      go(x, y, scale, cue.duration, cue.delay, p.zone === 'done' ? 'run' : fromStock ? 'deal' : 'move', p.zone === 'column' ? land : settle)
    }
  // `layout` só muda junto de x/y; incluí-lo reiniciaria animações à toa.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, x, y, z, scale])

  useEffect(() => {
    const cue = cueFor(id)
    const half = s((DUR.flip / 2) * currentPace().scale)
    let second: AnimationPlaybackControls | undefined
    const first = animate(flip, half === 0 ? 1 : 0, {
      duration: half, delay: s(cue.flipAt), ease: 'easeIn',
      onComplete: () => {
        setShownUp(faceUp)
        if (half === 0) return
        setGlint(faceUp)
        // Passa para o outro lado do giro: −0 viraria 0, então parte de um valor mínimo.
        flip.jump(-0.001)
        second = animate(flip, -1, { duration: half, ease: [0.2, 0.9, 0.3, 1], onComplete: () => { flip.jump(1) } })
      },
    })
    return () => {
      first.stop()
      second?.stop()
      flip.set(1)
    }
  }, [id, faceUp, flip])

  useEffect(() => {
    if (p.shake === 0 || currentPace().scale === 0) return
    const a = animate(nudge, [0, -7, 6, -4, 3, 0], { duration: 0.24 })
    return () => {
      a.stop()
      nudge.set(0)
    }
  }, [p.shake, nudge])

  return (
    <motion.div
      ref={root}
      className="card"
      style={{ x: mx, y: my, scale: ms, width: layout.cardW, height: layout.cardH }}
      data-card={id}
      data-zone={p.zone}
      data-column={p.column}
      data-index={p.index}
      data-movable={p.movable || undefined}
      data-mark={p.mark}
      data-focused={p.focused || undefined}
      data-dimmed={p.dimmed || undefined}
      data-buried={p.buried || undefined}
      data-shaking={p.shake > 0 || undefined}
      data-crisp={layout.crisp || undefined}
      data-enchant={p.enchant}
    >
      <motion.div className="card-body" style={{ transform }}>
        <img src={shownUp ? faceUrl(p.suit, p.rank, layout.compact, p.deck) : backUrl(p.theme, p.deck)} alt="" draggable={false} decoding="sync" />
        {p.mark === 'selected' && <span className="card-holo" />}
        {glint && <span className="card-glint" onAnimationEnd={() => { setGlint(false) }} />}
        {!shownUp && p.peek && <span className="card-peek">{p.peek}</span>}
        {p.enchant && <span className="card-enchant" aria-hidden="true" />}
      </motion.div>
    </motion.div>
  )
})
