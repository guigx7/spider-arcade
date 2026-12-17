import { COLUMN_COUNT, DECK_SIZE, INITIAL_DEAL, RANKS, RUNS_TO_WIN, SUITS_BY_COUNT } from './constants.ts'
import { createRng, shuffled } from './rng.ts'
import type { Card, Suit, SuitCount, TableState } from './types.ts'

/** Oito naipes completos (104 cartas), repartidos entre os naipes da dificuldade. */
export function createDeck(suitCount: SuitCount): Card[] {
  const suits = SUITS_BY_COUNT[suitCount]
  const deck: Card[] = []
  for (let copy = 0; copy < RUNS_TO_WIN; copy++) {
    const suit = suits[copy % suits.length] as Suit
    for (const rank of RANKS) deck.push({ id: deck.length, suit, rank, faceUp: false })
  }
  return deck
}

/** 54 cartas em 10 colunas (4 de seis, 6 de cinco), topo revelado; 50 no baralho. */
export function dealTable(seed: string, suitCount: SuitCount): TableState {
  const deck = shuffled(createDeck(suitCount), createRng(seed))
  if (deck.length !== DECK_SIZE) throw new Error('Baralho inconsistente')
  const columns: Card[][] = Array.from({ length: COLUMN_COUNT }, () => [])
  deck.slice(0, INITIAL_DEAL).forEach((card, i) => {
    const isTop = i >= INITIAL_DEAL - COLUMN_COUNT
    columns[i % COLUMN_COUNT]?.push({ ...card, faceUp: isTop })
  })
  return { columns, stock: deck.slice(INITIAL_DEAL), completed: [] }
}
