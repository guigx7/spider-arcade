import type { BaseSnapshot, CoreAction, CoreEvent, Suit, SuitCount } from '../../game/types.ts'

export type PowerId = 'lantern' | 'leap' | 'dye' | 'hourglass' | 'spark' | 'comb'

export type PerkId =
  | 'goldenThread' | 'elasticSilk' | 'eightLegs' | 'compoundEye' | 'silkPouch'
  | 'rewinder' | 'hotStart' | 'forager' | 'kingsWeb' | 'highCeiling'
  | 'heavyBody' | 'venom' | 'patience' | 'trophy' | 'redWidow' | 'nightSpinner' | 'miser' | 'firstBite' | 'queenOfWebs'

export type BossId = 'weaver' | 'moth' | 'thief' | 'widow' | 'sandglass' | 'cocoon'

/** Prêmio de pular uma rodada. */
export type TagId = 'purse' | 'arsenal' | 'gift' | 'sale' | 'rare'

export type ArcadeDifficulty = 'easy' | 'normal' | 'hard'

export type Rarity = 'common' | 'uncommon' | 'rare'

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
  | { readonly type: 'combo'; readonly value: number; readonly broken: boolean; readonly previous: number }
  | { readonly type: 'power'; readonly power: PowerId; readonly column?: number }
  | { readonly type: 'reward'; readonly power: PowerId }
  | { readonly type: 'objective' }
  | TallyEvent

/** Um passo da conta de uma sequência, na ordem em que acontece. */
export interface TallyStep {
  readonly source: PerkId | 'rush' | 'spark'
  readonly op: 'chips' | 'mult' | 'times'
  readonly value: number
  /** Fichas e mult logo depois deste passo. */
  readonly chips: number
  readonly mult: number
}

/** Conta de uma sequência completa: fichas × mult, com cada talento que entrou nela. */
export interface TallyEvent {
  readonly type: 'tally'
  readonly column: number
  readonly suit: Suit
  readonly chips: number
  readonly mult: number
  readonly steps: readonly TallyStep[]
  readonly total: number
}

export interface ArcadeRoundConfig {
  readonly seed: string
  readonly round: number
  readonly suits: SuitCount
  readonly target: number
  readonly moveLimit: number
  readonly modifier: ModifierId
  /** Rodada de chefe: a regra do chefe no lugar do modificador. */
  readonly boss: BossId | null
  /** Talento desligado pelo Ladrão de Seda. */
  readonly stolen: PerkId | null
  readonly objective: Objective
  readonly perks: readonly PerkId[]
  readonly powers: readonly PowerId[]
  /** Sequências completadas nas rodadas anteriores (para talentos que crescem). */
  readonly runsBefore: number
  /** Moedas guardadas ao começar a rodada. */
  readonly coins: number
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

export interface ShopItem {
  readonly kind: 'perk' | 'power'
  readonly id: PerkId | PowerId
  readonly price: number
  readonly sold: boolean
}

export interface Shop {
  readonly items: readonly ShopItem[]
  readonly rerolls: number
}

/** Moedas ganhas ao vencer a rodada, item por item. */
export interface Earnings {
  readonly round: number
  readonly moves: number
  readonly interest: number
  readonly objective: number
}

export interface ArcadeRun {
  readonly seed: string
  readonly difficulty: ArcadeDifficulty
  /** Aposta do Difícil, de 0 a 5; cada nível soma uma regra. */
  readonly stake: number
  /** Etiquetas ganhas ao pular, à espera da próxima loja. */
  readonly tags: readonly TagId[]
  readonly round: number
  /** Em ordem: a conta de cada sequência passa por eles da esquerda para a direita. */
  readonly perks: readonly PerkId[]
  readonly powers: readonly PowerId[]
  readonly coins: number
  readonly totalScore: number
  readonly bestCombo: number
  readonly runsCompleted: number
  /** choose: antes da rodada, jogar ou pular. */
  readonly phase: 'choose' | 'playing' | 'shop' | 'lost' | 'cleared'
  readonly shop: Shop | null
  readonly earnings: Earnings | null
}
