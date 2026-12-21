import { CARD_H, CARD_W } from '../art/cardArt.ts'
import { COLUMN_COUNT, RUNS_TO_WIN } from '../game/constants.ts'
import type { Card, TableState } from '../game/types.ts'
import { isReduced } from '../store/settingsStore.ts'
import { clamp } from '../utils/format.ts'

/** Geometria da mesa em pixels CSS, relativa ao canto da área de jogo. */
export interface BoardLayout {
  readonly width: number
  readonly height: number
  readonly cardW: number
  readonly cardH: number
  readonly compact: boolean
  /** Um pixel da arte ocupa um número inteiro de pixels da tela. */
  readonly crisp: boolean
  readonly columnX: readonly number[]
  readonly columnY: number
  readonly columnH: number
  readonly slotScale: number
  readonly slots: readonly { readonly x: number; readonly y: number }[]
  readonly stock: { readonly x: number; readonly y: number; readonly scale: number; readonly step: number }
}

export interface CardPlace {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly scale: number
  readonly zone: 'column' | 'stock' | 'done'
  readonly column: number
  readonly index: number
  /** Carta coberta por outra no mesmo ponto: dispensa sombra. */
  readonly buried: boolean
}

const RATIO = CARD_H / CARD_W
const COMPACT_BELOW = 60

/** `columns` e `slots` vêm da mesa: o Clássico usa 10 e 8; o Arcade tem mesas menores. */
export function computeLayout(width: number, height: number, dpr = 1, columns = COLUMN_COUNT, slotCount = RUNS_TO_WIN): BoardLayout {
  const narrow = width < 640
  const pad = narrow ? 5 : width < 1000 ? 12 : 22
  const minGap = narrow ? 2 : clamp(width * 0.008, 5, 12)
  // Mesas menores não ganham cartas gigantes: o tamanho é o de uma mesa de 8, no mínimo.
  const fitW = (width - pad * 2 - minGap * (Math.max(columns, 8) - 1)) / Math.max(columns, 8)
  const fitH = (height * (height < 420 ? 0.36 : 0.29)) / RATIO
  const ideal = clamp(Math.min(fitW, fitH), 24, 153)
  // Se couber perto do ideal, usa múltiplo exato da arte para pixels perfeitos.
  const unit = Math.floor((ideal * dpr) / CARD_W)
  const snapped = (unit * CARD_W) / dpr
  const crisp = unit >= 1 && snapped >= ideal * 0.86
  const cardW = crisp ? snapped : Math.floor(ideal)
  const cardH = crisp ? (unit * CARD_H) / dpr : Math.round(cardW * RATIO)
  const compact = cardW < COMPACT_BELOW

  const gaps = Math.max(1, columns - 1)
  const gap = Math.min((width - pad * 2 - cardW * columns) / gaps, cardW * 0.34)
  const left = (width - (cardW * columns + gap * gaps)) / 2
  const columnX = Array.from({ length: columns }, (_, i) => Math.round(left + i * (cardW + gap)))

  const slotScale = compact ? 0.62 : height < 420 ? 0.36 : 0.46
  const slotW = cardW * slotScale
  const slotGap = compact ? 2 : 6
  const top = narrow ? 8 : 14
  const slots = Array.from({ length: slotCount }, (_, i) => ({ x: Math.round(left + i * (slotW + slotGap)), y: top }))

  const stockScale = compact ? 0.8 : height < 420 ? 0.36 : 0.52
  const step = compact ? 3 : 5
  const stockX = Math.round(left + cardW * columns + gap * gaps - cardW * stockScale - step * 4)

  const columnY = Math.round(top + cardH * Math.max(slotScale, stockScale) + (narrow ? 12 : 20))
  return {
    width, height, cardW, cardH, compact, crisp, columnX, columnY, columnH: height - columnY - (narrow ? 8 : 12),
    slotScale, slots, stock: { x: stockX, y: top, scale: stockScale, step },
  }
}

/** Deslocamento vertical de cada carta; comprime as ocultas antes das reveladas. */
export function columnOffsets(cards: readonly Card[], layout: BoardLayout): number[] {
  const { cardH, columnH, compact } = layout
  const covered = cards.slice(0, -1)
  const down = covered.filter((c) => !c.faceUp).length
  const up = covered.length - down
  const room = Math.max(0, columnH - cardH)
  let dUp = cardH * (compact ? 0.52 : 0.28)
  let dDown = cardH * (compact ? 0.15 : 0.12)
  if (down * dDown + up * dUp > room) {
    dDown = Math.max(cardH * 0.05, down > 0 ? (room - up * dUp) / down : 0)
    if (down * dDown + up * dUp > room && up > 0) dUp = Math.max(cardH * 0.1, (room - down * dDown) / up)
  }
  const offsets: number[] = []
  let y = 0
  for (const card of cards) {
    offsets.push(Math.round(y))
    y += card.faceUp ? dUp : dDown
  }
  return offsets
}

export function placeCards(table: TableState, layout: BoardLayout): Map<number, CardPlace> {
  const places = new Map<number, CardPlace>()
  table.columns.forEach((cards, column) => {
    const offsets = columnOffsets(cards, layout)
    cards.forEach((card, index) => places.set(card.id, {
      x: layout.columnX[column] as number, y: layout.columnY + (offsets[index] as number),
      z: 10 + index, scale: 1, zone: 'column', column, index, buried: false,
    }))
  })
  const { stock } = layout
  const size = Math.max(1, table.columns.length)
  table.stock.forEach((card, i) => {
    const pile = Math.floor(i / size)
    places.set(card.id, {
      x: stock.x + pile * stock.step, y: stock.y, z: 10 + i, scale: stock.scale, zone: 'stock', column: -1, index: i, buried: i % size !== 0,
    })
  })
  table.completed.forEach((run, slot) => {
    const at = layout.slots[slot] ?? { x: 0, y: 0 }
    run.cards.forEach((card, i) => places.set(card.id, {
      ...at, z: 30 - i, scale: layout.slotScale, zone: 'done', column: slot, index: i, buried: i !== run.cards.length - 1,
    }))
  })
  return places
}

/** Última geometria montada, para partículas e arraste. */
let live: { layout: BoardLayout; element: HTMLElement } | null = null
export const setLiveBoard = (value: typeof live): void => { live = value }
export const liveLayout = (): BoardLayout | null => live?.layout ?? null

export function toScreen(x: number, y: number): { x: number; y: number } {
  const rect = live?.element.getBoundingClientRect()
  return { x: x + (rect?.left ?? 0), y: y + (rect?.top ?? 0) }
}
export function toBoard(clientX: number, clientY: number): { x: number; y: number } {
  const rect = live?.element.getBoundingClientRect()
  return { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) }
}

/** Tranco curto da mesa quando uma sequência encaixa no lugar. */
export function jolt(): void {
  if (isReduced()) return
  live?.element.animate(
    [{ transform: 'none' }, { transform: 'translateY(5px)' }, { transform: 'translateY(-3px)' }, { transform: 'translateY(1px)' }, { transform: 'none' }],
    { duration: 240, easing: 'ease-out' },
  )
}
