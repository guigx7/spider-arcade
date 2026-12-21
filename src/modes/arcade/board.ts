import { rateMove } from '../../game/hints.ts'
import { RANKS, RUN_LENGTH } from '../../game/constants.ts'
import { createRng, shuffled, type Rng } from '../../game/rng.ts'
import { dealRow, legalMoves, moveCards, validateDeal } from '../../game/rules.ts'
import type { Card, CoreAction, MoveAction, Suit, TableState } from '../../game/types.ts'
import { BOARD_BOT_BUDGET, BOARD_CANDIDATES_MAX, BOARD_NOISE, BOARD_PLAYOUTS } from './balance.ts'
import type { CardEnchant } from './types.ts'

/**
 * Tabuleiro da rodada. O baralho da corrida tem 8 conjuntos K–A com IDs fixos
 * (carta = conjunto × 13 + valor − 1); cada rodada usa só alguns conjuntos
 * inteiros, então as cartas que ficam de fora continuam existindo.
 */

export const cardIdOf = (set: number, rank: number): number => set * RUN_LENGTH + rank - 1
export const setOf = (cardId: number): number => Math.floor(cardId / RUN_LENGTH)
export const rankOf = (cardId: number): number => (cardId % RUN_LENGTH) + 1

/** Carta do baralho da corrida pelo ID. */
export const runCard = (deck: readonly Suit[], cardId: number): Card =>
  ({ id: cardId, suit: deck[setOf(cardId)] as Suit, rank: rankOf(cardId) as Card['rank'], faceUp: false })

/**
 * Escolhe `count` conjuntos com no máximo `maxSuits` naipes, quando o baralho
 * permite. Conjuntos com carta encantada vêm primeiro: o investimento do
 * jogador aparece na mesa sem mudar a solução.
 */
export function selectSets(
  deck: readonly Suit[], count: number, maxSuits: number, enchants: Readonly<Record<number, CardEnchant>>, rng: Rng,
): number[] {
  const all = deck.map((_, set) => set)
  const enchanted = (set: number) => RANKS.filter((r) => enchants[cardIdOf(set, r)] !== undefined).length
  const bySuit = new Map<Suit, number[]>()
  for (const set of shuffled(all, rng)) bySuit.set(deck[set] as Suit, [...(bySuit.get(deck[set] as Suit) ?? []), set])
  const score = (suit: Suit) => (bySuit.get(suit) ?? []).reduce((n, set) => n + enchanted(set), 0)
  const suits = [...bySuit.keys()].toSorted((a, b) => score(b) - score(a) || (bySuit.get(b)?.length ?? 0) - (bySuit.get(a)?.length ?? 0))
  const chosen: Suit[] = []
  let room = 0
  for (const suit of suits) {
    if (room >= count && chosen.length >= 1) break
    if (chosen.length >= maxSuits && room >= count) break
    chosen.push(suit)
    room += bySuit.get(suit)?.length ?? 0
  }
  const pool = chosen.flatMap((suit) => bySuit.get(suit) ?? []).toSorted((a, b) => enchanted(b) - enchanted(a))
  return pool.slice(0, count).toSorted((a, b) => a - b)
}

export interface BoardShape {
  readonly runSeed: string
  readonly index: number
  readonly columns: number
  readonly sets: readonly number[]
  readonly deals: number
}

/** Embaralha os conjuntos escolhidos e distribui: o resto vira um monte de `deals` distribuições. */
export function buildTable(shape: BoardShape, deck: readonly Suit[], candidate: number): TableState {
  const cards = shape.sets.flatMap((set) => RANKS.map((rank) => runCard(deck, cardIdOf(set, rank))))
  const order = shuffled(cards, createRng(`${shape.runSeed}:board:${shape.index}:${candidate}`))
  const stockSize = shape.deals * shape.columns
  const tableau = order.length - stockSize
  if (tableau < shape.columns) throw new Error('Mesa sem cartas para todas as colunas')
  const columns: Card[][] = Array.from({ length: shape.columns }, () => [])
  order.slice(0, tableau).forEach((card, i) => {
    columns[i % shape.columns]?.push({ ...card, faceUp: i >= tableau - shape.columns })
  })
  return { columns, stock: order.slice(tableau), completed: [] }
}

export type Verdict = 'solvable' | 'unknown'

const tableKey = (t: TableState): string => t.columns.map((c) => c.map((k) => k.id).join(',')).join('|')

/**
 * Uma partida do bot guloso, com um pouco de ruído na escolha. O ruído faz
 * cada tentativa explorar um caminho diferente.
 */
export function playout(
  table: TableState, minSequences: number, allow: (move: MoveAction, now: TableState) => boolean, rng: Rng, noise: number,
): { reached: number; path: CoreAction[] } {
  const seen = new Set<string>()
  const path: CoreAction[] = []
  let state = table
  for (let i = 0; i < BOARD_BOT_BUDGET && state.completed.length < minSequences; i++) {
    seen.add(tableKey(state))
    let best: { state: TableState; value: number; move: MoveAction } | null = null
    for (const move of legalMoves(state)) {
      if (!allow(move, state)) continue
      const value = rateMove(state, move) + rng() * noise
      if (best && value <= best.value) continue
      const result = moveCards(state, move)
      if (result.ok && !seen.has(tableKey(result.state))) best = { state: result.state, value, move }
    }
    const canDeal = validateDeal(state) === null
    if (best && (best.value > 0 || !canDeal)) {
      state = best.state
      path.push(best.move)
    } else if (canDeal) {
      const dealt = dealRow(state)
      if (!dealt.ok) break
      state = dealt.state
      path.push({ t: 'deal' })
    } else break
  }
  return { reached: state.completed.length, path }
}

/**
 * Várias partidas do bot tentam alcançar o mínimo de sequências. Se uma
 * alcança, a mesa tem prova de que é jogável. Se nenhuma alcança, o resultado
 * é desconhecido: uma busca limitada não prova que a mesa é impossível.
 */
export function judge(table: TableState, minSequences: number, blocked: number | null, seed: string): { verdict: Verdict; reached: number; path: CoreAction[] } {
  const allow = (move: MoveAction, now: TableState) =>
    blocked === null || now.completed.length > 0 || (move.from !== blocked && move.to !== blocked)
  const rng = createRng(seed)
  let best = { reached: 0, path: [] as CoreAction[] }
  // Coluna presa estreita os caminhos: o bot precisa de mais tentativas para achar um.
  const playouts = blocked === null ? BOARD_PLAYOUTS : BOARD_PLAYOUTS * 4
  for (let k = 0; k < playouts; k++) {
    const tried = playout(table, minSequences, allow, rng, k === 0 ? 0 : BOARD_NOISE)
    if (tried.reached > best.reached) best = tried
    if (best.reached >= minSequences) return { verdict: 'solvable', ...best }
  }
  return { verdict: 'unknown', ...best }
}

/**
 * Primeiro candidato com prova de jogabilidade. A coluna presa do Carcereiro
 * depende do candidato, então cada tentativa muda a mesa e a coluna. A busca
 * vai até o limite rígido; mesa sem prova nunca é entregue enquanto houver
 * candidato a testar.
 */
export function pickCandidate(
  shape: BoardShape, deck: readonly Suit[], minSequences: number, blockedOf: (candidate: number) => number | null,
): { candidate: number; verdict: Verdict } {
  let best = { candidate: 0, reached: -1 }
  for (let candidate = 0; candidate < BOARD_CANDIDATES_MAX; candidate++) {
    const seed = `${shape.runSeed}:proof:${shape.index}:${candidate}`
    const result = judge(buildTable(shape, deck, candidate), minSequences, blockedOf(candidate), seed)
    if (result.verdict === 'solvable') return { candidate, verdict: 'solvable' }
    if (result.reached > best.reached) best = { candidate, reached: result.reached }
  }
  return { candidate: best.candidate, verdict: 'unknown' }
}
