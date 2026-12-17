import type { Card, Rank, Suit, TableState } from '../types.ts'

const SUIT: Record<string, Suit> = { s: 'spades', h: 'hearts', c: 'clubs', d: 'diamonds' }
const RANK: Record<string, number> = { A: 1, J: 11, Q: 12, K: 13 }

let nextId = 0
/** "10s 9s" reveladas; "#5h" oculta. */
export function cards(text: string): Card[] {
  return text.split(' ').filter(Boolean).map((token) => {
    const faceUp = !token.startsWith('#')
    const t = token.replace('#', '')
    const label = t.slice(0, -1)
    return {
      id: 1000 + nextId++, suit: SUIT[t.slice(-1)] as Suit, rank: (RANK[label] ?? Number(label)) as Rank, faceUp,
    }
  })
}

export function table(columns: string[], stock = ''): TableState {
  const all = Array.from({ length: 10 }, (_, i) => cards(columns[i] ?? ''))
  return { columns: all, stock: cards(stock), completed: [] }
}

export const show = (column: readonly Card[] | undefined): string =>
  (column ?? []).map((c) => `${c.faceUp ? '' : '#'}${({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' } as Record<number, string>)[c.rank] ?? c.rank}${c.suit[0]}`).join(' ')
