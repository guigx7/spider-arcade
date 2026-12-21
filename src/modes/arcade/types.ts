import type { BaseSnapshot, Card, CoreAction, CoreEvent, Suit } from '../../game/types.ts'

/**
 * Tipos do Arcade V2. Tudo aqui é dado serializável: nada de funções nem
 * referências de interface, para o save e o replay funcionarem por IDs.
 */

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary'

export type ArtifactId =
  | 'golden-core' | 'glass-eye' | 'domino' | 'solar-crown' | 'spectral-engine' | 'dark-mirror'
  | 'empty-dungeon' | 'broken-clock' | 'chaos-heart' | 'golden-spider' | 'overload' | 'copper-web'
  | 'vault-key' | 'polished-glass' | 'silver-thread' | 'hidden-map' | 'lucky-token' | 'open-gate'
  | 'reserve-battery' | 'alchemy-kit' | 'etched-sigil' | 'cursed-coin' | 'deep-reserve' | 'web-of-fate'

export type ArtifactTag =
  | 'economy' | 'sequence' | 'reveal' | 'control' | 'cascade' | 'flat' | 'suit' | 'purity' | 'final-mult'
  | 'copy' | 'synergy' | 'empty' | 'manipulation' | 'recovery' | 'modified' | 'scaling' | 'info' | 'shop'
  | 'enchant' | 'add-mult' | 'curse'

export type ConsumableId = 'vision' | 'transmute' | 'storage' | 'dig' | 'second-chance' | 'reorganize' | 'teleport' | 'purify'

export type BossId = 'warden' | 'reflection' | 'cursed-king' | 'weaver' | 'collector' | 'fog' | 'tollkeeper' | 'monolith'
/** Regras que um chefe pode impor; a Tecelã soma duas delas. */
export type BossRule = Exclude<BossId, 'weaver'>

export type EnchantId = 'gilded' | 'spectral' | 'crystal' | 'evolving' | 'chameleon' | 'cursed'

export type ObjectiveId = 'free-three' | 'early-sequence' | 'double-cascade' | 'reveal' | 'no-consumables' | 'clear-board'

export type DifficultyId = 1 | 2 | 3 | 4

export type ArcadeDeckId = 'classic' | 'golden' | 'spectral' | 'oracle'

export type EncounterId = 'pact' | 'forge' | 'crown-for-slot' | 'black-market' | 'blessing' | 'trade' | 'bargain' | 'wager' | 'exchange'

export interface Objective {
  readonly id: ObjectiveId
  /** Quantidade pedida, quando o objetivo tem número (cartas a revelar). */
  readonly goal: number
}

/** Artefato equipado: a definição vem do catálogo pelo `id`. */
export interface ArtifactInstance {
  readonly uid: number
  readonly id: ArtifactId
  /** Preço pago, para a venda devolver metade. */
  readonly paid: number
  /** Aprimoramento: 1 normal, 2 depois da Forja. */
  readonly level: number
}

/** Encantamento persistente de uma carta do baralho da corrida. */
export interface CardEnchant {
  readonly id: EnchantId
  /** Vezes que a carta entrou numa sequência (para a Evolutiva). */
  readonly uses: number
}

/** Poder na mão durante a rodada. `key` é estável e impede gastar o mesmo duas vezes. */
export interface HeldConsumable {
  readonly key: string
  readonly id: ConsumableId
}

/* ---------- Rodada ---------- */

export interface RoundConfig {
  /** Seed da corrida; os fluxos de sorteio derivam dela. */
  readonly runSeed: string
  readonly index: number
  readonly act: number
  readonly boss: BossId | null
  /** Regras do chefe em vigor (a Tecelã tem duas). */
  readonly rules: readonly BossRule[]
  readonly columns: number
  /** Naipe de cada conjunto do baralho da corrida. */
  readonly deck: readonly Suit[]
  /** Conjuntos K–A do baralho da corrida que estão na mesa. */
  readonly sets: readonly number[]
  readonly deals: number
  /** Candidato de tabuleiro escolhido pela validação. */
  readonly candidate: number
  readonly target: number
  readonly minSequences: number
  readonly objective: Objective | null
  readonly artifacts: readonly ArtifactInstance[]
  readonly consumables: readonly HeldConsumable[]
  readonly consumableSlots: number
  /** Encantamentos das cartas desta mesa, por ID. */
  readonly enchants: Readonly<Record<number, CardEnchant>>
  /** Sequências completadas na corrida antes desta rodada. */
  readonly runSequences: number
  /** Moedas da corrida no início da rodada (o Pedágio cobra delas). */
  readonly coins: number
  /** Coluna presa pelo Carcereiro. */
  readonly blocked: number | null
  /** Cartas amaldiçoadas pelo Rei Amaldiçoado nesta rodada. */
  readonly bossCursed: readonly number[]
  /** O baralho Oráculo começa cada rodada sabendo duas cartas. */
  readonly innatePeek: number
}

/** Uma parcela da conta, na ordem real do cálculo. */
export interface ScoreEntry {
  readonly source: string
  readonly op: 'flat' | 'add' | 'final' | 'coins' | 'boss'
  readonly value: number
  /** Desligada por um chefe: aparece riscada, sem entrar na conta. */
  readonly blocked?: boolean
}

export type ScoreKind = 'sequence' | 'reveal' | 'column' | 'cascade' | 'objective' | 'clear'

/** Detalhamento de um evento pontuável. A interface só mostra; quem calcula é o domínio. */
export interface ScoreBreakdown {
  readonly id: string
  readonly kind: ScoreKind
  readonly base: number
  readonly entries: readonly ScoreEntry[]
  readonly flat: number
  readonly add: number
  readonly final: number
  readonly total: number
  readonly coins: number
}

export interface RoundData {
  /** Cartas cuja revelação já pagou. */
  readonly revealed: readonly number[]
  /** Colunas que já pagaram por ficar vazias. */
  readonly freed: readonly number[]
  readonly deals: number
  /** Sequências desde a última distribuição. */
  readonly cascade: number
  readonly bestCascade: number
  /** Moedas ganhas na rodada, entregues ao vencer. */
  readonly coins: number
  readonly hand: readonly HeldConsumable[]
  readonly used: number
  /** Tipos de poder já usados (o Pedágio cobra o primeiro de cada). */
  readonly usedKinds: readonly ConsumableId[]
  /** Ocultas cuja identidade está à mostra (Visão, Mapa). */
  readonly known: readonly number[]
  /** Carta guardada no Armazenamento. */
  readonly stash: Card | null
  /** Cartas alteradas nesta rodada (Transmutação, Camaleão). */
  readonly modified: readonly number[]
  readonly objectiveDone: boolean
  readonly clearedPaid: boolean
  readonly bestSequence: number
  readonly maxMult: number
  /** Ganhos de uma vez por rodada já pagos (Portão Aberto, Kit Alquímico...). */
  readonly once: readonly string[]
  readonly vaultCoins: number
  /** Maldições do Rei já quebradas. */
  readonly lifted: boolean
  /** Cartas que perderam a maldição nesta rodada (sequência ou Purificação). */
  readonly purified: readonly number[]
  /** Cartas encantadas que entraram numa sequência (a Evolutiva cresce). */
  readonly evolved: readonly number[]
  /** Primeira jogada com o Salto (Teleporte) armada. */
  readonly teleport: boolean
}

export interface RoundSnapshot extends BaseSnapshot {
  readonly round: RoundData
  /** Estado anterior à última ação, para a Segunda Chance (um nível só). */
  readonly prev: RoundSnapshot | null
}

export interface UseAction {
  readonly t: 'use'
  readonly key: string
  readonly column?: number
}
export interface UnstashAction {
  readonly t: 'unstash'
  readonly to: number
}
export type RoundAction = CoreAction | UseAction | UnstashAction

export type RoundEvent =
  | CoreEvent
  | { readonly type: 'tally'; readonly column: number; readonly suit: Suit; readonly breakdown: ScoreBreakdown }
  | { readonly type: 'points'; readonly breakdown: ScoreBreakdown; readonly column?: number }
  | { readonly type: 'coins'; readonly delta: number; readonly source: string }
  | { readonly type: 'used'; readonly id: ConsumableId; readonly column?: number }
  | { readonly type: 'gained'; readonly id: ConsumableId }
  | { readonly type: 'peek'; readonly cardIds: readonly number[] }
  | { readonly type: 'objective' }
  | { readonly type: 'eligible' }
  | { readonly type: 'lifted' }
  | { readonly type: 'stash'; readonly cardId: number; readonly from: number }
  | { readonly type: 'unstash'; readonly card: Card; readonly to: number }

/* ---------- Corrida ---------- */

export type RunPhase = 'round' | 'reward' | 'shop' | 'event' | 'summary'

export type RewardOption =
  | { readonly kind: 'consumable'; readonly id: ConsumableId }
  | { readonly kind: 'enchant'; readonly enchant: EnchantId; readonly cardId: number }
  | { readonly kind: 'coins'; readonly amount: number }
  | { readonly kind: 'artifact'; readonly ids: readonly ArtifactId[] }
  | { readonly kind: 'slot' }
  | { readonly kind: 'consumable-slot' }

export interface RewardOffer {
  readonly boss: boolean
  readonly options: readonly RewardOption[]
}

export type ShopItem =
  | { readonly kind: 'artifact'; readonly id: ArtifactId; readonly price: number; readonly sold: boolean }
  | { readonly kind: 'consumable'; readonly id: ConsumableId; readonly price: number; readonly sold: boolean }
  | { readonly kind: 'enchant'; readonly enchant: EnchantId; readonly cardId: number; readonly price: number; readonly sold: boolean }

export interface ShopState {
  readonly items: readonly ShopItem[]
  readonly rerolls: number
}

export interface Encounter {
  readonly id: EncounterId
  /** Alvos sorteados ao abrir o evento, para ele voltar igual depois de recarregar. */
  readonly cardIds: readonly number[]
  readonly artifact: ArtifactId | null
  readonly price: number
}

/** Moedas ganhas ao vencer a rodada, linha por linha. */
export interface Earnings {
  readonly lines: readonly { readonly label: string; readonly value: number }[]
  readonly total: number
}

export interface RunStats {
  readonly sequences: number
  readonly bestSequence: number
  readonly maxMult: number
  readonly consumablesUsed: number
  readonly artifactsBought: number
  readonly roundsWon: number
  readonly bestCascade: number
  /** Artefatos que passaram pela build, em ordem de chegada. */
  readonly build: readonly ArtifactId[]
  readonly usedKinds: readonly ConsumableId[]
  readonly playMs: number
}

export type RunEnd =
  | { readonly won: true; readonly reason: 'victory' | 'endless-stop' }
  | { readonly won: false; readonly reason: 'stuck' | 'gave-up' }

export interface ArcadeRun {
  readonly schema: number
  readonly content: string
  readonly id: string
  readonly seed: string
  readonly deck: ArcadeDeckId
  readonly difficulty: DifficultyId
  /** Rodada atual (ou a próxima, entre rodadas), contada desde 1. */
  readonly round: number
  readonly phase: RunPhase
  readonly coins: number
  readonly totalScore: number
  readonly artifacts: readonly ArtifactInstance[]
  readonly artifactSlots: number
  readonly consumables: readonly ConsumableId[]
  readonly consumableSlots: number
  /** Encantamentos por ID de carta do baralho da corrida. */
  readonly enchants: Readonly<Record<number, CardEnchant>>
  readonly nextUid: number
  readonly reward: RewardOffer | null
  readonly shop: ShopState | null
  readonly event: Encounter | null
  readonly earnings: Earnings | null
  readonly lastRoundScore: number
  /** Mercado negro: lojas futuras mais raras e mais caras. */
  readonly blackMarket: boolean
  /** Penalidade aceita num evento para a próxima rodada: meta maior. */
  readonly nextTargetBoost: number
  /** Aposta aceita num evento: objetivo mais difícil vale mais moedas. */
  readonly wager: boolean
  /** Candidato de tabuleiro validado de cada rodada já gerada. */
  readonly candidates: Readonly<Record<number, number>>
  /** Teto da meta de cada rodada, pelos pontos da solução provada. Corridas salvas antes disso não têm. */
  readonly caps?: Readonly<Record<number, number>>
  readonly stats: RunStats
  /** Vitória principal já registrada: o infinito não a desfaz. */
  readonly victory: boolean
  readonly endless: boolean
  readonly end: RunEnd | null
}

export type { Card, Suit }
