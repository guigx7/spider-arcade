import type { RoundEvent } from '../modes/arcade/types.ts'
import type { Card, TableState } from '../game/types.ts'
import { isReduced, useSettings } from '../store/settingsStore.ts'

/**
 * Traduz os eventos do motor em uma linha do tempo: quando cada carta parte,
 * quanto demora, por onde passa, e quando cada som/partícula toca. Cartas,
 * áudio e partículas leem a mesma fonte, então nunca saem de sincronia.
 */
export interface CardCue {
  readonly delay: number
  readonly duration: number
  /** Momento da virada, se houver. */
  readonly flipAt: number
  /** Parada intermediária: a carta pousa na coluna antes de seguir para o slot. */
  /** Comemoração da sequência: a carta pula, ainda na coluna, antes de ser recolhida. */
  readonly cheer?: { readonly at: number; readonly index: number }
  readonly via?: { readonly column: number; readonly index: number; readonly cards: readonly Card[]; readonly hold: number }
}

export interface FxCue { readonly at: number; readonly event: RoundEvent }

export interface Timeline {
  readonly cards: ReadonlyMap<number, CardCue>
  readonly fallback: CardCue
  readonly fx: readonly FxCue[]
  /** Até quando novas jogadas esperam. */
  readonly lock: number
  readonly end: number
}

export const DUR = { move: 190, moveStep: 14, settle: 190, invalid: 230, flip: 260, deal: 300, dealStep: 48, introStep: 26, cheer: 260, cheerStep: 22, run: 560, runStep: 64 } as const

export interface Pace { readonly scale: number }
/** scale 0 = sem movimento. */
export const currentPace = (): Pace => ({ scale: isReduced() ? 0 : 1 / useSettings.getState().speed })

const still = (pace: Pace): CardCue => ({ delay: 0, duration: DUR.settle * pace.scale, flipAt: 0 })

export function buildTimeline(before: TableState, events: readonly RoundEvent[], pace: Pace): Timeline {
  const k = pace.scale
  const cards = new Map<number, CardCue>()
  const fx: FxCue[] = []
  let t = 0
  let lock = 0
  let landing = 0
  // Colunas como ficam logo após o movimento, antes de recolher sequências.
  const staged = before.columns.map((c) => [...c])
  const byId = new Map<number, Card>([...before.columns.flat(), ...before.stock].map((c) => [c.id, c]))

  for (const event of events) {
    switch (event.type) {
      case 'move': {
        // A pilha se desdobra: a primeira carta puxa as outras, e o atraso total tem teto.
        const step = Math.min(DUR.moveStep, 90 / event.cardIds.length)
        event.cardIds.forEach((id, i) => cards.set(id, { delay: i * step * k, duration: DUR.move * k, flipAt: 0 }))
        const moving = (staged[event.from] as Card[]).splice(-event.cardIds.length)
        staged[event.to]?.push(...moving)
        landing = (DUR.move + step * (event.cardIds.length - 1)) * k
        fx.push({ at: landing * 0.7, event })
        t = landing
        break
      }
      case 'deal':
        event.cardIds.forEach((id, i) => {
          const delay = i * DUR.dealStep * k
          cards.set(id, { delay, duration: DUR.deal * k, flipAt: delay + DUR.deal * 0.35 * k })
          const card = byId.get(id)
          if (card) staged[i]?.push({ ...card, faceUp: true })
        })
        t = landing = ((event.cardIds.length - 1) * DUR.dealStep + DUR.deal) * k
        lock = Math.max(lock, t)
        fx.push({ at: 0, event })
        break
      case 'complete': {
        const start = landing + 60 * k
        const column = staged[event.column] as Card[]
        const snapshot = [...column]
        const base = snapshot.length - event.cardIds.length
        const leave = start + (event.cardIds.length * DUR.cheerStep + DUR.cheer * 0.5) * k
        event.cardIds.forEach((id, i) => {
          const cheer = { at: start + i * DUR.cheerStep * k, index: base + i }
          const order = event.cardIds.length - 1 - i
          const delay = leave + order * DUR.runStep * k
          const moving = cards.get(id)
          cards.set(id, moving
            ? { ...moving, cheer, via: { column: event.column, index: base + i, cards: snapshot, hold: delay } }
            : { delay, duration: DUR.run * k, flipAt: 0, cheer })
        })
        column.length = base
        t = leave + (event.cardIds.length * DUR.runStep + DUR.run * 0.5) * k
        fx.push({ at: start, event })
        break
      }
      case 'flip': {
        const at = event.cardId !== undefined ? Math.max(0, t - DUR.move * 0.4 * k) : t
        const known = cards.get(event.cardId)
        cards.set(event.cardId, { ...(known ?? still(pace)), flipAt: at })
        fx.push({ at, event })
        break
      }
      case 'tally':
        // A conta entra quando as cartas da sequência decolam.
        fx.push({ at: Math.max(0, t - (13 * DUR.runStep + DUR.run * 0.5) * k), event })
        break
      case 'score':
      case 'points':
      case 'coins':
      case 'gained':
      case 'objective':
      case 'eligible':
      case 'lifted':
        fx.push({ at: t * 0.9, event })
        break
      case 'used':
      case 'peek':
        fx.push({ at: 0, event })
        break
      case 'stash': {
        // A carta sai da coluna para o espaço do Armazenamento.
        staged[event.from]?.pop()
        cards.set(event.cardId, { delay: 0, duration: DUR.move * k, flipAt: 0 })
        landing = t = Math.max(t, DUR.move * k)
        fx.push({ at: 0, event })
        break
      }
      case 'unstash': {
        // E volta como um movimento comum, de onde estiver guardada.
        cards.set(event.card.id, { delay: 0, duration: DUR.move * k, flipAt: 0 })
        staged[event.to]?.push(event.card)
        byId.set(event.card.id, event.card)
        landing = t = Math.max(t, DUR.move * k)
        fx.push({ at: landing * 0.7, event })
        break
      }
      case 'win':
        fx.push({ at: t + 250 * k, event })
        break
    }
  }
  const end = Math.max(t, ...[...cards.values()].map((c) => Math.max(c.delay, c.via?.hold ?? 0) + c.duration))
  return { cards, fallback: still(pace), fx, lock, end }
}

/** Entrada da mesa: distribui carta a carta; numa partida retomada, mais rápido. */
export function introTimeline(table: TableState, fresh: boolean, pace: Pace): Timeline {
  const k = pace.scale
  const cards = new Map<number, CardCue>()
  const step = (fresh ? DUR.introStep : 7) * k
  const depth = Math.max(0, ...table.columns.map((c) => c.length))
  let n = 0
  for (let row = 0; row < depth; row++) {
    for (const column of table.columns) {
      const card = column[row]
      if (!card) continue
      const delay = n++ * step
      cards.set(card.id, { delay, duration: DUR.deal * k, flipAt: delay + DUR.deal * k })
    }
  }
  const end = n * step + DUR.deal * k
  return { cards, fallback: still(pace), fx: [], lock: end * 0.9, end }
}

export const quickTimeline = (pace: Pace): Timeline => ({ cards: new Map(), fallback: still(pace), fx: [], lock: 0, end: DUR.settle * pace.scale })

let current: Timeline = { cards: new Map(), fallback: { delay: 0, duration: 0, flipAt: 0 }, fx: [], lock: 0, end: 0 }
let lockedUntil = 0

export function setTimeline(timeline: Timeline): void {
  current = timeline
  lockedUntil = performance.now() + timeline.lock
}
export const cueFor = (cardId: number): CardCue => current.cards.get(cardId) ?? current.fallback
export const isLocked = (): boolean => performance.now() < lockedUntil
/** Reposicionamento imediato (redimensionar a janela). */
export function freezeTimeline(): void {
  current = { cards: new Map(), fallback: { delay: 0, duration: 0, flipAt: 0 }, fx: [], lock: 0, end: 0 }
}
