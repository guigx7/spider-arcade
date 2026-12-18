import { canDrop, completeRunStart, legalMoves, linksTo, moveCards, validateDeal } from './rules.ts'
import type { Card, Column, MoveAction, TableState } from './types.ts'

export type Hint = { readonly kind: 'move'; readonly move: MoveAction } | { readonly kind: 'deal' } | { readonly kind: 'none' }

/** Quanto uma jogada ajuda. Valores ≤ 0 são jogadas que não mudam nada de útil. */
export function rateMove(table: TableState, move: MoveAction): number {
  const source = table.columns[move.from] as Column
  const target = table.columns[move.to] as Column
  const card = source[move.index] as Card
  const above = source[move.index - 1]
  const top = target.at(-1)
  const size = source.length - move.index

  // Levar a coluna inteira para outra vazia não muda a posição.
  if (!top && move.index === 0) return -10
  const wasLinked = above !== undefined && linksTo(above, card)
  const willLink = top !== undefined && linksTo(top, card)

  if (completeRunStart([...target, ...source.slice(move.index)]) >= 0) return 1000

  let value = 0
  if (willLink) value += 60 + size
  if (wasLinked) value -= willLink ? 70 : 90
  if (above && !above.faceUp) value += 45 + Math.max(0, 12 - move.index)
  if (move.index === 0 && top) value += 50
  // Já estava sobre o valor certo, de outro naipe: trocar por outro igual é andar em círculos.
  if (above?.faceUp && !wasLinked && above.rank === card.rank + 1 && !willLink) value -= 60
  if (!top) value += card.rank === 13 ? 12 : -18 + size
  if (top && !willLink) value += 8 + card.rank * 0.5 - size * 0.25
  return value
}

/** Jogadas úteis, da melhor para a pior. */
export function rankedMoves(table: TableState): { move: MoveAction; value: number }[] {
  return legalMoves(table)
    .map((move) => ({ move, value: rateMove(table, move) }))
    .sort((a, b) => b.value - a.value)
}

/** Lista de dicas para o jogador percorrer; sempre há ao menos uma entrada. */
export function getHints(table: TableState): Hint[] {
  const ranked = rankedMoves(table)
  const useful = ranked.filter((m) => m.value > 0)
  const hints: Hint[] = useful.slice(0, 5).map(({ move }) => ({ kind: 'move', move }))
  if (validateDeal(table) === null) hints.push({ kind: 'deal' })
  if (hints.length > 0) return hints
  // Sem progresso evidente: ainda mostra uma jogada legal, inclusive para liberar a distribuição.
  const any = ranked[0]
  return [any ? { kind: 'move', move: any.move } : { kind: 'none' }]
}

/** Melhor destino para o grupo tocado; usado no toque duplo. */
export function bestTarget(table: TableState, from: number, index: number): number | null {
  const source = table.columns[from]
  const card = source?.[index]
  if (!card) return null
  let best: { to: number; value: number } | null = null
  table.columns.forEach((target, to) => {
    if (to === from || !canDrop(card, target)) return
    const value = rateMove(table, { t: 'move', from, index, to })
    if (!best || value > best.value) best = { to, value }
  })
  return (best as { to: number; value: number } | null)?.to ?? null
}

const hidden = (table: TableState): number => table.columns.reduce((n, c) => n + c.filter((k) => !k.faceUp).length, 0)
const keyOf = (table: TableState): string => table.columns.map((c) => c.map((k) => k.id).join(',')).join('|')

/**
 * Fim da linha: nenhuma sequência de jogadas leva a progresso. Com cartas no
 * monte sempre dá para distribuir (uma coluna vazia aceita qualquer carta);
 * sem monte, procura entre as mesas alcançáveis uma que vire carta ou feche
 * sequência. Mexer cartas para lá e para cá sem isso não conta como saída.
 * Com busca grande demais para decidir, considera que ainda há jogo.
 */
export function isStuck(table: TableState, limit = 4000): boolean {
  if (validateDeal(table) === null || table.stock.length > 0) return false
  const down = hidden(table), runs = table.completed.length
  const seen = new Set([keyOf(table)])
  const queue: TableState[] = [table]
  while (queue.length > 0) {
    const now = queue.shift() as TableState
    for (const move of legalMoves(now)) {
      const r = moveCards(now, move)
      if (!r.ok) continue
      const next = r.state
      if (next.completed.length > runs || hidden(next) < down) return false
      const key = keyOf(next)
      if (seen.has(key)) continue
      if (seen.size >= limit) return false
      seen.add(key)
      queue.push(next)
    }
  }
  return true
}
