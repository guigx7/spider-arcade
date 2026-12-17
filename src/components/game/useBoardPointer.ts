import { animate } from 'motion/react'
import { useEffect, type RefObject } from 'react'
import { liveLayout, placeCards, toBoard } from '../../animation/layout'
import { currentPace, DUR, isLocked } from '../../animation/timeline'
import { canPickUp } from '../../game/rules'
import { emit } from '../../services/bus'
import { useBoard } from '../../store/boardStore'
import { useGame } from '../../store/gameStore'
import { moveTo, pickTargets, tap } from '../../store/interactions'
import { snapshotOf } from '../../store/session'
import { cardHandles } from './cardHandles'

const THRESHOLD = 7

interface Grab {
  readonly pointer: number
  readonly startX: number
  readonly startY: number
  readonly column: number
  readonly index: number | null
  dragging: boolean
  ids: readonly number[]
  origin: readonly { readonly x: number; readonly y: number }[]
  targets: readonly number[]
  dx: number
  dy: number
}

/**
 * Um único conjunto de ouvintes para mouse, toque e caneta. Menos de 7 px de
 * percurso é toque (seleciona); mais que isso é arraste.
 */
export function useBoardPointer(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const board = ref.current
    if (!board) return
    let grab: Grab | null = null

    const down = (e: PointerEvent) => {
      if (grab || e.button !== 0 || !e.isPrimary) return
      const target = (e.target as Element).closest<HTMLElement>('[data-card][data-zone="column"], [data-slot]')
      useBoard.getState().patch({ focusVisible: false })
      if (!target) {
        useBoard.getState().patch({ selection: null })
        return
      }
      const { column, index } = target.dataset
      grab = {
        pointer: e.pointerId, startX: e.clientX, startY: e.clientY, column: Number(column), index: index === undefined ? null : Number(index),
        dragging: false, ids: [], origin: [], targets: [], dx: 0, dy: 0,
      }
      board.setPointerCapture(e.pointerId)
    }

    let frame = 0
    /**
     * Física do arraste: a carta da frente fica presa ao ponteiro, as de baixo
     * a seguem com atraso crescente, e todas se inclinam conforme a velocidade.
     */
    const follow = (g: Grab) => {
      const rigid = currentPace().scale === 0
      let last = performance.now()
      const step = (now: number) => {
        const dt = Math.min(40, Math.max(1, now - last))
        last = now
        g.ids.forEach((id, i) => {
          const handle = cardHandles.get(id)
          const from = g.origin[i]
          if (!handle || !from) return
          const ease = rigid || i === 0 ? 1 : 1 - Math.exp(-dt / Math.min(95, 14 + i * 10))
          const x = handle.x.get()
          const next = x + (from.x + g.dx - x) * ease
          handle.x.set(next)
          handle.y.set(handle.y.get() + (from.y + g.dy - handle.y.get()) * ease)
          if (rigid) return
          const lean = Math.max(-13, Math.min(13, ((next - x) / dt) * 7))
          const tilt = handle.tilt.get()
          const settled = tilt + (lean - tilt) * (1 - Math.exp(-dt / 70))
          handle.tilt.set(Math.abs(settled) < 0.02 && lean === 0 ? 0 : settled)
        })
        frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }

    const begin = (g: Grab): boolean => {
      const { session } = useGame.getState()
      if (g.index === null || !session || session.status !== 'playing' || isLocked() || useBoard.getState().targeting) return false
      const { table } = snapshotOf(session)
      const cards = table.columns[g.column] ?? []
      if (!canPickUp(cards, g.index)) return false
      g.ids = cards.slice(g.index).map((c) => c.id)
      g.targets = pickTargets(g.column, g.index)
      g.origin = g.ids.map((id, i) => {
        const handle = cardHandles.get(id)
        handle?.halt()
        if (handle) {
          handle.element.style.zIndex = String(2000 + i)
          handle.element.dataset['dragging'] = 'true'
        }
        return { x: handle?.x.get() ?? 0, y: handle?.y.get() ?? 0 }
      })
      g.dragging = true
      follow(g)
      useBoard.getState().patch({ selection: { column: g.column, index: g.index }, dragging: true, hint: null })
      emit({ type: 'select' })
      return true
    }

    /** Coluna com maior sobreposição horizontal à carta arrastada. */
    const columnUnder = (g: Grab, dx: number, dy: number): { column: number; valid: boolean } | null => {
      const layout = liveLayout()
      const start = g.origin[0]
      if (!layout || !start) return null
      const left = start.x + dx
      if (start.y + dy + layout.cardH < layout.columnY) return null
      let best: { column: number; valid: boolean; overlap: number } | null = null
      layout.columnX.forEach((x, column) => {
        const overlap = Math.min(left, x) + layout.cardW - Math.max(left, x)
        if (overlap <= layout.cardW * 0.22) return
        // Entre duas colunas, a que aceita a carta leva vantagem.
        const valid = g.targets.includes(column)
        const weight = overlap + (valid ? layout.cardW * 0.45 : 0)
        if (!best || weight > best.overlap) best = { column, valid, overlap: weight }
      })
      return best
    }

    const move = (e: PointerEvent) => {
      if (grab?.pointer !== e.pointerId) return
      const dx = e.clientX - grab.startX
      const dy = e.clientY - grab.startY
      if (!grab.dragging) {
        if (Math.hypot(dx, dy) < THRESHOLD) return
        if (!begin(grab)) {
          // Carta presa: o gesto vira toque ao soltar, com a explicação do motivo.
          return
        }
      }
      grab.dx = dx
      grab.dy = dy
      const over = columnUnder(grab, dx, dy)
      const drop = over?.valid ? over.column : null
      if (useBoard.getState().dropColumn !== drop) useBoard.getState().patch({ dropColumn: drop })
    }

    const release = (g: Grab) => {
      cancelAnimationFrame(frame)
      g.ids.forEach((id) => { delete cardHandles.get(id)?.element.dataset['dragging'] })
    }

    const goBack = (g: Grab) => {
      const layout = liveLayout()
      const { session } = useGame.getState()
      if (!layout || !session) return
      const places = placeCards(snapshotOf(session).table, layout)
      g.ids.forEach((id) => {
        const handle = cardHandles.get(id)
        const place = places.get(id)
        if (!handle || !place) return
        const options = { duration: (DUR.invalid * currentPace().scale) / 1000, ease: [0.3, 1.35, 0.5, 1] as [number, number, number, number] }
        animate(handle.tilt, 0, options)
        animate(handle.x, place.x, options)
        animate(handle.y, place.y, { ...options, onComplete: () => { handle.element.style.zIndex = String(place.z) } })
      })
    }

    const up = (e: PointerEvent) => {
      if (grab?.pointer !== e.pointerId) return
      const g = grab
      grab = null
      if (!g.dragging) {
        // Toque só conta se terminou onde começou.
        const layout = liveLayout()
        const end = toBoard(e.clientX, e.clientY)
        const x = layout?.columnX[g.column]
        if (layout && x !== undefined && end.x >= x - 12 && end.x <= x + layout.cardW + 12) tap(g.column, g.index)
        return
      }
      release(g)
      const over = columnUnder(g, e.clientX - g.startX, e.clientY - g.startY)
      useBoard.getState().patch({ dragging: false, dropColumn: null, selection: null })
      if (over && over.column !== g.column && g.index !== null && moveTo(g.column, g.index, over.column)) return
      goBack(g)
    }

    const abort = (e: PointerEvent) => {
      if (grab?.pointer !== e.pointerId) return
      const g = grab
      grab = null
      if (!g.dragging) return
      release(g)
      useBoard.getState().patch({ dragging: false, dropColumn: null, selection: null })
      goBack(g)
    }

    board.addEventListener('pointerdown', down)
    board.addEventListener('pointermove', move)
    board.addEventListener('pointerup', up)
    board.addEventListener('pointercancel', abort)
    return () => {
      cancelAnimationFrame(frame)
      board.removeEventListener('pointerdown', down)
      board.removeEventListener('pointermove', move)
      board.removeEventListener('pointerup', up)
      board.removeEventListener('pointercancel', abort)
    }
  }, [ref])
}
