import type { Rank, Suit, SuitCount } from './types.ts'

export const COLUMN_COUNT = 10
export const DECK_SIZE = 104
export const INITIAL_DEAL = 54
export const STOCK_SIZE = 50
export const DEAL_SIZE = 10
export const RUN_LENGTH = 13
export const RUNS_TO_WIN = 8

export const INITIAL_SCORE = 500
export const MOVE_COST = 1
export const RUN_REWARD = 100

export const SUITS_BY_COUNT: Record<SuitCount, readonly Suit[]> = {
  1: ['spades'],
  2: ['spades', 'hearts'],
  4: ['spades', 'hearts', 'clubs', 'diamonds'],
}

export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]

export const RANK_LABEL: Record<Rank, string> = {
  1: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K',
}

export const RANK_NAME: Record<Rank, string> = {
  1: 'Ás', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'Valete', 12: 'Rainha', 13: 'Rei',
}

export const SUIT_NAME: Record<Suit, string> = {
  spades: 'espadas', hearts: 'copas', clubs: 'paus', diamonds: 'ouros',
}

export const isRedSuit = (suit: Suit): boolean => suit === 'hearts' || suit === 'diamonds'
