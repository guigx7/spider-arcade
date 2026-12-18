import type { Column, CoreEvent, TableState } from './types.ts'

/**
 * Momentos que merecem festa no meio da partida. São lidos comparando a mesa
 * antes e depois de uma jogada, sem mexer nas regras nem no save.
 */
export type Moment =
  | { readonly kind: 'free'; readonly column: number }
  | { readonly kind: 'revealed'; readonly column: number }
  | { readonly kind: 'all-revealed' }
  | { readonly kind: 'suited'; readonly column: number; readonly length: number }

export interface Reading {
  readonly moments: readonly Moment[]
  /** Jogada que conta para o ritmo: revela, libera, fecha sequência ou junta do mesmo naipe. */
  readonly good: boolean
  /** Jogada que quebra o ritmo: carta sobre outro naipe sem ganho nenhum. */
  readonly broke: boolean
}

const SUITED_MARKS = [6, 10] as const

const hidden = (table: TableState) => table.columns.reduce((n, c) => n + c.filter((card) => !card.faceUp).length, 0)

/** Cartas do topo da coluna em ordem decrescente e do mesmo naipe. */
export function suitedRun(column: Column): number {
  let n = 0
  for (let i = column.length - 1; i >= 0; i--) {
    const card = column[i]
    const above = column[i + 1]
    if (!card?.faceUp) break
    if (above && (above.suit !== card.suit || above.rank !== card.rank - 1)) break
    n++
  }
  return n
}

/** Com 1 naipe toda carta é do mesmo naipe: aí só revelar, liberar e fechar sequência contam. */
export function readMoments(before: TableState, after: TableState, events: readonly CoreEvent[], suits = 4): Reading {
  const moments: Moment[] = []
  const move = events.find((e) => e.type === 'move')
  const flips = events.filter((e) => e.type === 'flip')
  const completed = events.some((e) => e.type === 'complete')

  const allRevealed = hidden(before) > 0 && hidden(after) === 0
  if (allRevealed) moments.push({ kind: 'all-revealed' })
  else {
    for (const flip of flips) {
      const column = after.columns[flip.column] ?? []
      if (column.every((c) => c.faceUp)) moments.push({ kind: 'revealed', column: flip.column })
    }
  }
  before.columns.forEach((column, i) => {
    if (column.length > 0 && after.columns[i]?.length === 0) moments.push({ kind: 'free', column: i })
  })

  let sameSuit = false
  let offSuit = false
  if (move) {
    const target = after.columns[move.to] ?? []
    const length = suitedRun(target)
    const was = suitedRun(before.columns[move.to] ?? [])
    if (suits > 1 && SUITED_MARKS.some((mark) => was < mark && length >= mark)) moments.push({ kind: 'suited', column: move.to, length })
    // A carta de baixo da pilha movida pousou sobre uma do mesmo naipe?
    const landed = target.length - move.cardIds.length
    const base = target[landed]
    const under = target[landed - 1]
    sameSuit = suits > 1 && !!base && !!under && under.suit === base.suit
    offSuit = !!base && !!under && under.suit !== base.suit
  }
  const good = completed || flips.length > 0 || moments.length > 0 || sameSuit
  return { moments, good, broke: offSuit && !good }
}
