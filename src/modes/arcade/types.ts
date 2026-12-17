import type { BaseSnapshot, CoreAction, CoreEvent, SuitCount } from '../../game/types.ts'

export type PowerId = 'lantern' | 'leap' | 'dye' | 'hourglass' | 'spark' | 'comb'

export type PerkId =
  | 'goldenThread' | 'elasticSilk' | 'eightLegs' | 'compoundEye' | 'silkPouch'
  | 'rewinder' | 'hotStart' | 'forager' | 'kingsWeb' | 'highCeiling'

export type ModifierId = 'none' | 'headwind' | 'thinLace' | 'darkNight' | 'doubleSilk' | 'rush' | 'openWindow' | 'eclipse'

export type ObjectiveId = 'combo' | 'reveal' | 'empty' | 'spare' | 'purist' | 'patient'

export interface Objective {
  readonly id: ObjectiveId
  readonly goal: number
}

export interface PowerAction {
  readonly t: 'power'
  readonly power: PowerId
  /** Só para poderes que miram uma coluna. */
  readonly column?: number
}

export type ArcadeAction = CoreAction | PowerAction

export type ArcadeEvent =
  | CoreEvent
  | { readonly type: 'combo'; readonly value: number; readonly broken: boolean }
  | { readonly type: 'power'; readonly power: PowerId; readonly column?: number }
  | { readonly type: 'reward'; readonly power: PowerId }
  | { readonly type: 'objective' }

export interface ArcadeRoundConfig {
  readonly seed: string
  readonly round: number
  readonly suits: SuitCount
  readonly target: number
  readonly moveLimit: number
  readonly modifier: ModifierId
  readonly objective: Objective
  readonly perks: readonly PerkId[]
  readonly powers: readonly PowerId[]
}

export interface ArcadeState {
  readonly movesLeft: number
  readonly combo: number
  readonly bestCombo: number
  /** Cartas que já renderam pontos por ligação nesta rodada: cada uma paga uma vez. */
  readonly linked: readonly number[]
  readonly reveals: number
  readonly emptied: readonly number[]
  readonly deals: number
  readonly dealsAtFirstRun: number | null
  readonly powersUsed: number
  readonly powers: readonly PowerId[]
  readonly wild: boolean
  readonly spark: number
}

export interface ArcadeSnapshot extends BaseSnapshot {
  readonly arcade: ArcadeState
}

export type RewardOffer =
  | { readonly kind: 'perk'; readonly id: PerkId }
  | { readonly kind: 'power'; readonly id: PowerId }

export interface ArcadeRun {
  readonly seed: string
  readonly round: number
  readonly perks: readonly PerkId[]
  readonly powers: readonly PowerId[]
  readonly totalScore: number
  readonly bestCombo: number
  readonly runsCompleted: number
  readonly phase: 'playing' | 'reward' | 'lost' | 'cleared'
  readonly offers: readonly RewardOffer[]
  readonly picksLeft: number
}
