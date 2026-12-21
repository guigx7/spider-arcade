import type { ArcadeDeckId, ConsumableId, DifficultyId, Rarity, Suit } from './types.ts'

/**
 * Números do Arcade V2. São hipóteses iniciais da especificação, calibradas
 * com `npm run balance`; nada de número solto no resto do domínio.
 */

export const SCHEMA_VERSION = 4
export const CONTENT_VERSION = 'v2.0'

export const ACTS = 3
export const ROUNDS_PER_ACT = 3
export const MAIN_ROUNDS = ACTS * ROUNDS_PER_ACT

export interface RoundSpec {
  readonly columns: number
  /** Conjuntos K–A na mesa (13 cartas cada). */
  readonly sets: number
  /** Máximo de naipes diferentes entre os conjuntos, quando o baralho permite. */
  readonly suits: number
  /** Distribuições no monte: o monte tem `deals × columns` cartas. */
  readonly deals: number
  readonly target: number
  readonly minSequences: number
}

/** Tabela das 9 rodadas: duas normais e um chefe por ato. */
export const ROUNDS: readonly RoundSpec[] = [
  { columns: 6, sets: 3, suits: 1, deals: 3, target: 220, minSequences: 1 },
  { columns: 6, sets: 3, suits: 1, deals: 3, target: 400, minSequences: 2 },
  { columns: 6, sets: 3, suits: 1, deals: 3, target: 600, minSequences: 2 },
  { columns: 8, sets: 4, suits: 2, deals: 3, target: 1100, minSequences: 3 },
  { columns: 8, sets: 5, suits: 2, deals: 4, target: 1300, minSequences: 3 },
  { columns: 8, sets: 6, suits: 2, deals: 5, target: 1500, minSequences: 3 },
  { columns: 10, sets: 7, suits: 2, deals: 5, target: 2200, minSequences: 3 },
  // A mesa cheia (8 conjuntos, um Spider de 2 naipes inteiro) ficou para o infinito: somada às
  // duas regras da Tecelã, era um degrau abrupto demais na simulação.
  { columns: 10, sets: 7, suits: 2, deals: 5, target: 2800, minSequences: 4 },
  { columns: 10, sets: 7, suits: 2, deals: 5, target: 3200, minSequences: 4 },
]

/** Infinito: cada rodada depois da 9ª pede 40% a mais que a anterior. */
export const ENDLESS_GROWTH = 1.4
/** Teto seguro para pontos: muito abaixo de Number.MAX_SAFE_INTEGER. */
export const SCORE_CAP = 1e15

export const isBossRound = (round: number): boolean => round % ROUNDS_PER_ACT === 0
export const actOf = (round: number): number => Math.ceil(round / ROUNDS_PER_ACT)

/* ---------- Pontuação ---------- */

export const POINTS = {
  reveal: 5,
  column: 20,
  sequence: 100,
  cascade: 30,
  objective: 50,
  clear: 300,
} as const

/* ---------- Validação de tabuleiro ---------- */

/** Candidatos com a coluna presa do Carcereiro. Depois deles, a mesa sai sem coluna presa. */
export const BOARD_CANDIDATES = 96
/**
 * Limite rígido da busca. A pior rodada prova cerca de 1 mesa em cada 5, então
 * chegar aqui sem nenhuma é praticamente impossível.
 */
export const BOARD_CANDIDATES_MAX = 600
/** Esforço do solucionador por candidato: trocar de mesa sai mais barato que insistir numa difícil. */
export const BOARD_SEARCH = { nodes: 1500, keep: 150 } as const
/** A meta nunca passa desta parte dos pontos que a solução provada faz com os artefatos da corrida. */
export const PROVEN_SHARE = 0.85
/** Ruído nas escolhas do bot da simulação, a partir da segunda partida. */
export const BOARD_NOISE = 40
/** Jogadas do bot por partida. */
export const BOARD_BOT_BUDGET = 600

/* ---------- Economia ---------- */

export const ECONOMY = {
  roundWin: 8,
  bossWin: 14,
  objective: 3,
  cleared: 5,
  sellRatio: 0.5,
  consumablePrice: 4,
  enchantPrice: 6,
  reroll: 3,
  /** Cada troca de estoque na mesma loja custa 1 a mais. */
  rerollStep: 1,
  smallCoins: 4,
  bossCoins: 20,
} as const

export const RARITY_WEIGHT: Record<Rarity, number> = { common: 55, uncommon: 30, rare: 13, legendary: 2 }
/** Parte das ofertas puxada para as tags da build atual; o resto é livre. */
export const SYNERGY_PULL = 1.5

export const MAX_ARTIFACT_SLOTS = 7
export const MAX_CONSUMABLE_SLOTS = 5
export const SHOP_ARTIFACTS = 3

/** Eventos depois da loja destas rodadas. */
export const EVENT_ROUNDS: readonly number[] = [2, 5, 7]

/* ---------- Dificuldades ---------- */

export interface DifficultyInfo {
  readonly name: string
  readonly short: string
  readonly text: string
  readonly target: number
  readonly roundCoins: number
  readonly priceFactor: number
  readonly startCurses: number
  readonly undos: number
}

/** Cumulativas: cada nível leva as regras dos anteriores. */
export const DIFFICULTIES: Record<DifficultyId, DifficultyInfo> = {
  1: { name: 'Iniciante', short: 'I', text: 'Regras padrão.', target: 1, roundCoins: 0, priceFactor: 1, startCurses: 0, undos: 5 },
  2: { name: 'Desafiante', short: 'II', text: 'Metas 25% maiores.', target: 1.25, roundCoins: 0, priceFactor: 1, startCurses: 0, undos: 4 },
  3: { name: 'Escassez', short: 'III', text: 'Metas 25% maiores e 2 moedas a menos por rodada vencida.', target: 1.25, roundCoins: -2, priceFactor: 1, startCurses: 0, undos: 3 },
  4: { name: 'Ruína', short: 'IV', text: 'Tudo do Escassez, loja 25% mais cara e duas cartas amaldiçoadas desde o início.', target: 1.25, roundCoins: -2, priceFactor: 1.25, startCurses: 2, undos: 3 },
}
export const DIFFICULTY_IDS = [1, 2, 3, 4] as const satisfies readonly DifficultyId[]

/* ---------- Baralhos ---------- */

export interface DeckInfo {
  readonly name: string
  readonly text: string
  /** Naipe de cada um dos 8 conjuntos K–A. */
  readonly sets: readonly Suit[]
  readonly coins: number
  readonly artifactSlots: number
  readonly consumableSlots: number
  readonly consumables: readonly ConsumableId[]
  /** Moedas a menos por rodada vencida. */
  readonly roundCoins: number
  /** Ocultas conhecidas no começo de cada rodada. */
  readonly peek: number
}

export const DECKS: Record<ArcadeDeckId, DeckInfo> = {
  classic: {
    name: 'Clássico', text: 'Espadas e copas. Equilibrado, sem modificadores.',
    sets: ['spades', 'spades', 'spades', 'spades', 'hearts', 'hearts', 'hearts', 'hearts'],
    coins: 6, artifactSlots: 5, consumableSlots: 3, consumables: [], roundCoins: 0, peek: 0,
  },
  golden: {
    name: 'Dourado', text: 'Ouros e espadas. Começa com 14 moedas, mas só tem 4 espaços de artefato.',
    sets: ['diamonds', 'diamonds', 'diamonds', 'diamonds', 'spades', 'spades', 'spades', 'spades'],
    coins: 14, artifactSlots: 4, consumableSlots: 3, consumables: [], roundCoins: 0, peek: 0,
  },
  spectral: {
    name: 'Espectral', text: 'Paus e copas. Começa com Transmutação, Escavação e 4 espaços de poder, mas com só 2 moedas.',
    sets: ['clubs', 'clubs', 'clubs', 'clubs', 'hearts', 'hearts', 'hearts', 'hearts'],
    coins: 2, artifactSlots: 5, consumableSlots: 4, consumables: ['transmute', 'dig'], roundCoins: 0, peek: 0,
  },
  oracle: {
    name: 'Oráculo', text: 'Espadas e paus. Cada rodada começa com duas cartas ocultas à mostra, mas cada vitória rende 2 moedas a menos.',
    sets: ['spades', 'spades', 'spades', 'spades', 'clubs', 'clubs', 'clubs', 'clubs'],
    coins: 6, artifactSlots: 5, consumableSlots: 3, consumables: ['vision'], roundCoins: -2, peek: 2,
  },
}
export const DECK_IDS = Object.keys(DECKS) as ArcadeDeckId[]
