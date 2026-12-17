/** Tipos do motor. Nada aqui conhece React, DOM ou armazenamento. */

export type Suit = 'spades' | 'hearts' | 'clubs' | 'diamonds'
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13
export type SuitCount = 1 | 2 | 4

export interface Card {
  /** Identidade estável da carta física (0–103). */
  readonly id: number
  readonly suit: Suit
  readonly rank: Rank
  readonly faceUp: boolean
}

export type Column = readonly Card[]

export interface CompletedRun {
  readonly suit: Suit
  /** Do Rei ao Ás. */
  readonly cards: readonly Card[]
}

export interface TableState {
  readonly columns: readonly Column[]
  readonly stock: readonly Card[]
  readonly completed: readonly CompletedRun[]
}

export interface MoveAction {
  readonly t: 'move'
  readonly from: number
  /** Índice, na coluna de origem, da primeira carta movida. */
  readonly index: number
  readonly to: number
}

export interface DealAction {
  readonly t: 'deal'
}

export type CoreAction = MoveAction | DealAction

export type CoreEvent =
  | { readonly type: 'move'; readonly from: number; readonly to: number; readonly cardIds: readonly number[] }
  | { readonly type: 'deal'; readonly cardIds: readonly number[] }
  | { readonly type: 'flip'; readonly column: number; readonly cardId: number }
  | {
      readonly type: 'complete'
      readonly column: number
      readonly suit: Suit
      readonly slot: number
      readonly cardIds: readonly number[]
    }
  | { readonly type: 'score'; readonly delta: number; readonly column?: number }
  | { readonly type: 'win' }

export type RuleError =
  | 'invalid-source'
  | 'not-a-run'
  | 'rank-mismatch'
  | 'same-column'
  | 'stock-empty'
  | 'empty-column'
  | 'finished'
  | 'not-available'

export type Result<S, E> =
  | { readonly ok: true; readonly state: S; readonly events: readonly E[] }
  | { readonly ok: false; readonly error: RuleError }

/** O que toda partida guarda em cada passo do histórico, em qualquer modo. */
export interface BaseSnapshot {
  readonly table: TableState
  readonly score: number
  readonly moves: number
}

export type PlayStatus = 'playing' | 'won' | 'lost'

/**
 * Contrato de um modo de jogo. O histórico, a persistência e a interface só
 * conversam com isto, então Clássico e Arcade nunca se enxergam.
 */
export interface GameMode<Config, S extends BaseSnapshot, A, E> {
  init(config: Config): S
  apply(config: Config, state: S, action: A): Result<S, E>
  status(config: Config, state: S): PlayStatus
}
