import { RUN_LENGTH } from './constants.ts'
import type {
  Card, Column, CompletedRun, CoreEvent, MoveAction, Result, RuleError, TableState,
} from './types.ts'

/** `lower` continua `upper` no mesmo naipe? (ex.: 9♠ sobre 10♠) */
export const linksTo = (upper: Card, lower: Card): boolean =>
  upper.faceUp && lower.faceUp && upper.suit === lower.suit && upper.rank === lower.rank + 1

/** Índice onde começa o maior grupo móvel no fim da coluna; igual ao tamanho se vazia. */
export function movableStart(column: Column): number {
  let i = column.length - 1
  if (i < 0 || !column[i]?.faceUp) return column.length
  while (i > 0 && linksTo(column[i - 1] as Card, column[i] as Card)) i--
  return i
}

export const canPickUp = (column: Column, index: number): boolean =>
  index >= 0 && index < column.length && index >= movableStart(column)

/** Destino aceita a carta: coluna vazia ou topo exatamente um valor acima, de qualquer naipe. */
export function canDrop(card: Card, target: Column): boolean {
  const top = target.at(-1)
  return !top || (top.faceUp && top.rank === card.rank + 1)
}

/** Início de uma sequência completa Rei→Ás no fim da coluna, ou -1. */
export function completeRunStart(column: Column): number {
  const start = column.length - RUN_LENGTH
  if (start < 0 || column.at(-1)?.rank !== 1) return -1
  return movableStart(column) <= start && column[start]?.rank === 13 ? start : -1
}

export function validateMove(
  table: TableState,
  move: MoveAction,
  options: { ignoreRank?: boolean } = {},
): RuleError | null {
  const source = table.columns[move.from]
  const target = table.columns[move.to]
  if (!source || !target) return 'invalid-source'
  if (move.from === move.to) return 'same-column'
  const card = source[move.index]
  if (!card?.faceUp) return 'invalid-source'
  if (!canPickUp(source, move.index)) return 'not-a-run'
  if (!options.ignoreRank && !canDrop(card, target)) return 'rank-mismatch'
  return null
}

/** Uma distribuição põe uma carta em cada coluna: 10 no Clássico, menos nas mesas menores do Arcade. */
export const dealSize = (table: TableState): number => table.columns.length

export function validateDeal(table: TableState): RuleError | null {
  if (table.stock.length === 0 || table.stock.length < dealSize(table)) return 'stock-empty'
  if (table.columns.some((c) => c.length === 0)) return 'empty-column'
  return null
}

/**
 * Recolhe sequências completas e revela topos ocultos, só nas colunas tocadas.
 * A ordem dos eventos é a ordem em que a interface deve contá-los.
 */
export function settle(table: TableState, touched: readonly number[]): { table: TableState; events: CoreEvent[] } {
  const columns = [...table.columns]
  const completed: CompletedRun[] = [...table.completed]
  const events: CoreEvent[] = []

  for (const c of touched) {
    let column = columns[c] as Column
    const start = completeRunStart(column)
    if (start >= 0) {
      const cards = column.slice(start)
      const suit = (cards[0] as Card).suit
      column = column.slice(0, start)
      events.push({ type: 'complete', column: c, suit, slot: completed.length, cardIds: cards.map((k) => k.id) })
      completed.push({ suit, cards })
    }
    const top = column.at(-1)
    if (top && !top.faceUp) {
      column = [...column.slice(0, -1), { ...top, faceUp: true }]
      events.push({ type: 'flip', column: c, cardId: top.id })
    }
    columns[c] = column
  }
  return { table: { columns, stock: table.stock, completed }, events }
}

export function moveCards(
  table: TableState,
  move: MoveAction,
  options: { ignoreRank?: boolean } = {},
): Result<TableState, CoreEvent> {
  const error = validateMove(table, move, options)
  if (error) return { ok: false, error }
  const source = table.columns[move.from] as Column
  const moving = source.slice(move.index)
  const columns = table.columns.map((column, i) => {
    if (i === move.from) return source.slice(0, move.index)
    if (i === move.to) return [...column, ...moving]
    return column
  })
  const settled = settle({ ...table, columns }, [move.to, move.from])
  return {
    ok: true,
    state: settled.table,
    events: [
      { type: 'move', from: move.from, to: move.to, cardIds: moving.map((c) => c.id) },
      ...settled.events,
    ],
  }
}

export function dealRow(table: TableState): Result<TableState, CoreEvent> {
  const error = validateDeal(table)
  if (error) return { ok: false, error }
  const size = dealSize(table)
  const dealt = table.stock.slice(-size).reverse().map((c) => ({ ...c, faceUp: true }))
  const columns = table.columns.map((column, i) => [...column, dealt[i] as Card])
  const settled = settle(
    { ...table, columns, stock: table.stock.slice(0, -size) },
    Array.from({ length: size }, (_, i) => i),
  )
  return {
    ok: true,
    state: settled.table,
    events: [{ type: 'deal', cardIds: dealt.map((c) => c.id) }, ...settled.events],
  }
}

/** Mesa limpa: todas as cartas saíram em sequências. No Clássico, as 8. */
export const isCleared = (table: TableState): boolean =>
  table.completed.length > 0 && table.stock.length === 0 && table.columns.every((c) => c.length === 0)

/** Todas as jogadas legais a partir da mesa. */
export function legalMoves(table: TableState): MoveAction[] {
  const moves: MoveAction[] = []
  table.columns.forEach((source, from) => {
    for (let index = movableStart(source); index < source.length; index++) {
      const card = source[index] as Card
      table.columns.forEach((target, to) => {
        if (to !== from && canDrop(card, target)) moves.push({ t: 'move', from, index, to })
      })
    }
  })
  return moves
}

/** Colunas que aceitariam o grupo iniciado em `index`. */
export function validTargets(
  table: TableState, from: number, index: number, options: { ignoreRank?: boolean } = {},
): number[] {
  return table.columns.flatMap((_, to) =>
    validateMove(table, { t: 'move', from, index, to }, options) === null ? [to] : [])
}
