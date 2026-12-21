import { isStuck } from '../../game/hints.ts'
import { createRng, pickOne } from '../../game/rng.ts'
import { canDrop, dealRow, dealSize, isCleared, movableStart, moveCards, settle } from '../../game/rules.ts'
import type { Card, Column, CoreEvent, GameMode, MoveAction, Result, RuleError, Suit, TableState } from '../../game/types.ts'
import { POINTS } from './balance.ts'
import { owns } from './artifacts.ts'
import { buildTable } from './board.ts'
import { CONSUMABLES, CONSUMABLE_IDS, TOLL } from './content.ts'
import { resolve, scoreCascade, scoreColumn, scoreReveal, scoreSequence, type BossFilter } from './scoring.ts'
import type {
  CardEnchant, ConsumableId, HeldConsumable, RoundAction, RoundConfig, RoundData, RoundEvent, RoundSnapshot, ScoreBreakdown, UseAction,
} from './types.ts'

/**
 * Uma rodada do Arcade como `GameMode`. Cada ação é atômica: valida, mexe na
 * mesa, detecta eventos, resolve artefatos e registra pontos e moedas no
 * próprio estado. Desfazer é voltar ao estado anterior, com tudo junto.
 */

const has = (config: RoundConfig, rule: RoundConfig['rules'][number]) => config.rules.includes(rule)
const hiddenCount = (column: Column) => column.filter((c) => !c.faceUp).length

/** Encantamento em vigor numa carta, contando o que já foi purificado nesta rodada. */
export function enchantOf(config: RoundConfig, data: RoundData, cardId: number): CardEnchant | null {
  if (data.purified.includes(cardId)) return null
  const own = config.enchants[cardId]
  if (own) return own
  return config.bossCursed.includes(cardId) && !data.lifted ? { id: 'cursed', uses: 0 } : null
}

/** Cartas amaldiçoadas (por encantamento) abertas na mesa ou ainda fechadas. */
function cursesOnBoard(config: RoundConfig, data: RoundData, table: TableState, except: readonly number[]): number {
  const ids = [...table.columns.flat(), ...table.stock].map((c) => c.id)
  return ids.filter((id) => !except.includes(id) && !data.purified.includes(id) && config.enchants[id]?.id === 'cursed').length
}

/** Oculta mais alta (a próxima a abrir) das colunas com mais ocultas. */
function topHidden(table: TableState, count: number, skip: readonly number[] = []): number[] {
  const picks = table.columns
    .map((column, c) => ({ c, hidden: hiddenCount(column), id: column.findLast((k) => !k.faceUp && !skip.includes(k.id))?.id }))
    .filter((x): x is { c: number; hidden: number; id: number } => x.id !== undefined)
    .toSorted((a, b) => b.hidden - a.hidden || a.c - b.c)
  return picks.slice(0, count).map((x) => x.id)
}

/** Revela uma carta oculta no lugar, sem mexer nas outras. */
function flipInPlace(table: TableState, cardId: number): { table: TableState; event: CoreEvent } | null {
  for (const [c, column] of table.columns.entries()) {
    const i = column.findIndex((k) => k.id === cardId)
    if (i < 0) continue
    if (column[i]?.faceUp) return null
    const columns = table.columns.map((k, j) => (j === c ? k.map((card, n) => (n === i ? { ...card, faceUp: true } : card)) : k))
    return { table: { ...table, columns }, event: { type: 'flip', column: c, cardId } }
  }
  return null
}

const emptyData = (hand: readonly HeldConsumable[]): RoundData => ({
  revealed: [], freed: [], deals: 0, cascade: 0, bestCascade: 0, coins: 0, hand, used: 0, usedKinds: [],
  known: [], stash: null, modified: [], objectiveDone: false, clearedPaid: false, bestSequence: 0, maxMult: 1,
  once: [], vaultCoins: 0, lifted: false, purified: [], evolved: [], teleport: false,
})

export function initRound(config: RoundConfig): RoundSnapshot {
  const table = buildTable(config, config.deck, config.candidate)
  const fog = has(config, 'fog')
  const peeks = fog ? 0 : (owns(config.artifacts, 'hidden-map') ? 2 : 0) + config.innatePeek
  return { table, score: 0, moves: 0, round: { ...emptyData(config.consumables), known: topHidden(table, peeks) }, prev: null }
}

export const isEligible = (config: RoundConfig, state: RoundSnapshot): boolean =>
  state.score >= config.target && state.table.completed.length >= config.minSequences

/** Mesa limpa de verdade: nada nas colunas, no monte nem guardado. */
export const isBoardCleared = (state: RoundSnapshot): boolean => isCleared(state.table) && state.round.stash === null

/* ---------- Poderes ---------- */

/** O que o Pedágio cobraria agora por este poder. */
export const tollFor = (config: RoundConfig, data: RoundData, id: ConsumableId): number =>
  has(config, 'tollkeeper') && !data.usedKinds.includes(id) ? TOLL : 0

export const coinsNow = (config: RoundConfig, data: RoundData): number => config.coins + data.coins

interface Effect { readonly table: TableState; readonly events: CoreEvent[]; readonly data: RoundData; readonly modified: readonly number[] }

/** Efeito de um poder na mesa; null quando não faria nada (e então não gasta). */
function effectOf(config: RoundConfig, state: RoundSnapshot, id: ConsumableId, column: number | undefined): Effect | null {
  const { table, round: data } = state
  const plain = { table, events: [] as CoreEvent[], data, modified: [] as number[] }
  const target = column === undefined ? undefined : table.columns[column]
  switch (id) {
    case 'vision': {
      if (has(config, 'fog')) return null
      const ids = topHidden(table, 3, data.known)
      return ids.length > 0 ? { ...plain, data: { ...data, known: [...data.known, ...ids] } } : null
    }
    case 'dig': {
      const card = target?.findLast((k) => !k.faceUp)
      const flipped = card && flipInPlace(table, card.id)
      return flipped ? { ...plain, table: flipped.table, events: [flipped.event] } : null
    }
    case 'transmute': {
      const top = target?.at(-1)
      const above = target?.at(-2)
      if (!top?.faceUp || !above?.faceUp || above.rank !== top.rank + 1 || above.suit === top.suit || column === undefined) return null
      const changed = { ...top, suit: above.suit }
      const next = settle({ ...table, columns: table.columns.map((k, j) => (j === column ? [...k.slice(0, -1), changed] : k)) }, [column])
      return { table: next.table, events: next.events, data, modified: [top.id] }
    }
    case 'storage': {
      const top = target?.at(-1)
      if (!top?.faceUp || data.stash || column === undefined) return null
      const next = settle({ ...table, columns: table.columns.map((k, j) => (j === column ? k.slice(0, -1) : k)) }, [column])
      return { ...plain, table: next.table, events: next.events, data: { ...data, stash: top } }
    }
    case 'second-chance': return state.prev ? plain : null
    case 'reorganize': {
      const size = dealSize(table)
      if (table.stock.length < size || table.columns.some((k) => k.length === 0)) return null
      const row = table.stock.slice(-size).reverse()
      const placed = arrangeRow(table.columns, row)
      if (placed.every((card, i) => card.id === row[i]?.id)) return null
      return { ...plain, table: { ...table, stock: [...table.stock.slice(0, -size), ...placed.toReversed()] } }
    }
    case 'teleport': return data.teleport ? null : { ...plain, data: { ...data, teleport: true } }
    case 'purify': {
      const card = target?.findLast((k) => k.faceUp && enchantOf(config, data, k.id)?.id === 'cursed')
      if (!card) return null
      const lifted = config.bossCursed.includes(card.id) && !config.enchants[card.id]
      return { ...plain, data: lifted ? { ...data, lifted: true } : { ...data, purified: [...data.purified, card.id] } }
    }
  }
}

/** Distribui a fileira para cada carta cair sobre um valor acima, de preferência do mesmo naipe. */
export function arrangeRow(columns: readonly Column[], row: readonly Card[]): Card[] {
  const free = new Set(columns.map((_, i) => i))
  const placed: (Card | undefined)[] = Array.from({ length: columns.length })
  const fit = (card: Card, c: number) => {
    const top = columns[c]?.at(-1)
    if (!top?.faceUp || top.rank !== card.rank + 1) return 0
    return top.suit === card.suit ? 2 : 1
  }
  for (const card of row.toSorted((a, b) => b.rank - a.rank || a.id - b.id)) {
    const best = [...free].toSorted((a, b) => fit(card, b) - fit(card, a) || a - b)[0] as number
    placed[best] = card
    free.delete(best)
  }
  return placed as Card[]
}

/** O poder faria algo agora? A interface usa isto para habilitar botão e colunas-alvo. */
export function canUse(config: RoundConfig, state: RoundSnapshot, action: UseAction): boolean {
  const held = state.round.hand.find((h) => h.key === action.key)
  if (!held || isBoardCleared(state)) return false
  if (CONSUMABLES[held.id].info && has(config, 'fog')) return false
  if (coinsNow(config, state.round) < tollFor(config, state.round, held.id)) return false
  if (CONSUMABLES[held.id].targeted && action.column === undefined) return targetsFor(config, state, held).length > 0
  return effectOf(config, state, held.id, action.column) !== null
}

export const targetsFor = (config: RoundConfig, state: RoundSnapshot, held: HeldConsumable): number[] =>
  CONSUMABLES[held.id].targeted
    ? state.table.columns.flatMap((_, column) => (effectOf(config, state, held.id, column) ? [column] : []))
    : []

/* ---------- Pontuação dos eventos da mesa ---------- */

interface Scored { readonly state: RoundSnapshot; readonly events: RoundEvent[] }

function bossFilter(config: RoundConfig, data: RoundData, sequencesBefore: number): BossFilter {
  return { rules: config.rules, sequencesBefore, reveals: data.revealed.length }
}

/**
 * Lê os eventos da mesa e paga cada um uma vez: revelação por carta, coluna
 * vazia por coluna, sequência pelo seu lugar. Mover cartas nunca paga.
 */
function scoreTable(config: RoundConfig, before: RoundSnapshot, table0: TableState, tableEvents: readonly CoreEvent[], data0: RoundData): Scored {
  let table = table0
  let data = data0
  let score = before.score
  const events: RoundEvent[] = []
  const queue = [...tableEvents]
  const sequencesAtStart = before.table.completed.length
  let done = sequencesAtStart
  const pay = (b: ScoreBreakdown, column?: number, suit?: Suit) => {
    score += b.total
    if (b.coins !== 0) {
      data = { ...data, coins: data.coins + b.coins }
      events.push({ type: 'coins', delta: b.coins, source: b.kind })
    }
    events.push(suit ? { type: 'tally', column: column ?? 0, suit, breakdown: b } : { type: 'points', breakdown: b, ...(column === undefined ? {} : { column }) })
  }

  while (queue.length > 0) {
    const event = queue.shift() as CoreEvent
    events.push(event)
    if (event.type === 'flip') {
      data = { ...data, known: data.known.filter((id) => id !== event.cardId) }
      if (data.revealed.includes(event.cardId)) continue
      data = { ...data, revealed: [...data.revealed, event.cardId] }
      pay(scoreReveal(`reveal:${event.cardId}`, POINTS.reveal, config.artifacts, { cardId: event.cardId }, bossFilter(config, data, done)), event.column)
    }
    if (event.type === 'complete') {
      const inRound = done + 1
      const cascade = data.cascade + 1
      data = { ...data, cascade, bestCascade: Math.max(data.bestCascade, cascade) }
      const cards = event.cardIds.flatMap((id) => {
        const enchant = enchantOf(config, data, id)
        return enchant ? [{ id, enchant }] : []
      })
      const breaksKing = cards.some((c) => config.bossCursed.includes(c.id) && c.enchant.id === 'cursed')
      const breakdown = scoreSequence(`seq:${event.slot}`, POINTS.sequence, {
        ctx: {
          suit: event.suit, cardIds: event.cardIds, cascade, inRound, runBefore: config.runSequences + done,
          emptyColumns: table.columns.filter((k) => k.length === 0).length,
          revealsOnRemoval: queue[0]?.type === 'flip' && queue[0].column === event.column,
          deals: data.deals, consumablesUsed: data.used,
          modified: event.cardIds.some((id) => data.modified.includes(id) || (config.enchants[id] && config.enchants[id].id !== 'cursed')),
          enchants: cards.map((c) => c.enchant), once: data.once,
        },
        artifacts: config.artifacts,
        filter: bossFilter(config, data, done),
        cards,
        cursesOnBoard: cursesOnBoard(config, data, table, event.cardIds),
        kingCurse: config.bossCursed.length > 0 && !data.lifted && !breaksKing,
      })
      done++
      pay(breakdown, event.column, event.suit)
      if (breakdown.entries.some((e) => e.source === 'open-gate' && !e.blocked)) data = { ...data, once: [...data.once, 'open-gate'] }
      data = {
        ...data,
        bestSequence: Math.max(data.bestSequence, breakdown.total),
        maxMult: Math.max(data.maxMult, breakdown.add * breakdown.final),
        evolved: [...data.evolved, ...cards.filter((c) => c.enchant.id !== 'cursed').map((c) => c.id)],
        purified: [...data.purified, ...cards.filter((c) => c.enchant.id === 'cursed' && config.enchants[c.id]).map((c) => c.id)],
      }
      if (breaksKing && !data.lifted) {
        data = { ...data, lifted: true }
        events.push({ type: 'lifted' })
      }
      if (cascade >= 2) pay(scoreCascade(`cascade:${event.slot}`, POINTS.cascade, bossFilter(config, data, done)), event.column)
      // Olho de Vidro: mais uma oculta, depois que a coluna assenta.
      if (owns(config.artifacts, 'glass-eye')) {
        const id = topHidden(table, 1)[0]
        const flipped = id === undefined ? null : flipInPlace(table, id)
        if (flipped) {
          table = flipped.table
          queue.unshift(flipped.event)
        }
      }
      // Reserva Profunda: um poder na segunda sequência da rodada.
      if (inRound === 2 && owns(config.artifacts, 'deep-reserve') && data.hand.length < config.consumableSlots) {
        const id = pickOne(CONSUMABLE_IDS.filter((c) => c !== 'purify'), createRng(`${config.runSeed}:deep:${config.index}`))
        data = { ...data, hand: [...data.hand, { key: `deep-${config.index}`, id }] }
        events.push({ type: 'gained', id })
      }
    }
  }

  // Colunas que esta ação esvaziou, pela primeira vez na rodada.
  table.columns.forEach((column, c) => {
    if (column.length > 0 || (before.table.columns[c]?.length ?? 0) === 0 || data.freed.includes(c)) return
    data = { ...data, freed: [...data.freed, c] }
    const b = scoreColumn(`column:${c}`, POINTS.column, config.artifacts, { column: c, vaultCoins: data.vaultCoins }, bossFilter(config, data, done))
    const vault = b.entries.filter((e) => e.source === 'vault-key' && !e.blocked).reduce((n, e) => n + e.value, 0)
    data = { ...data, vaultCoins: data.vaultCoins + vault }
    pay(b, c)
  })

  // Objetivo secundário, na primeira vez que se cumpre.
  if (config.objective && !data.objectiveDone && objectiveMet(config, { table, round: data })) {
    data = { ...data, objectiveDone: true }
    pay(resolve('objective', 'objective', POINTS.objective, []))
    events.push({ type: 'objective' })
  }
  if (isCleared(table) && !data.stash && !data.clearedPaid) {
    data = { ...data, clearedPaid: true }
    pay(resolve('clear', 'clear', POINTS.clear, []))
  }
  return { state: { table, score, moves: before.moves, round: data, prev: before.prev }, events }
}

/** Objetivos que se cumprem durante a rodada; "sem poderes" só se confere ao avançar. */
export function objectiveMet(config: RoundConfig, state: Pick<RoundSnapshot, 'table' | 'round'>): boolean {
  const o = config.objective
  if (!o) return false
  const { round: data, table } = state
  switch (o.id) {
    case 'free-three': return data.freed.length >= 3
    case 'early-sequence': return table.completed.length > 0 && data.cascade >= 1 && data.deals === 0
    case 'double-cascade': return data.bestCascade >= 2
    case 'reveal': return data.revealed.length >= o.goal
    case 'clear-board': return isCleared(table) && !data.stash
    case 'no-consumables': return false
  }
}

/* ---------- Camaleão e Kit Alquímico ---------- */

/** O Camaleão que pousou sobre um valor acima assume o naipe dele. */
function adaptChameleon(config: RoundConfig, table: TableState, data: RoundData, move: MoveAction): { table: TableState; data: RoundData } {
  const column = table.columns[move.to] as Column
  for (let i = 1; i < column.length; i++) {
    const card = column[i] as Card
    const above = column[i - 1] as Card
    if (config.enchants[card.id]?.id !== 'chameleon' || data.modified.includes(card.id)) continue
    if (!above.faceUp || !card.faceUp || above.rank !== card.rank + 1 || above.suit === card.suit) continue
    const columns = table.columns.map((k, j) => (j === move.to ? k.map((x, n) => (n === i ? { ...x, suit: above.suit } : x)) : k))
    table = { ...table, columns }
    data = { ...data, modified: [...data.modified, card.id] }
  }
  return { table, data }
}

function alchemy(config: RoundConfig, data: RoundData, fresh: readonly number[], events: RoundEvent[]): RoundData {
  if (fresh.length === 0 || !owns(config.artifacts, 'alchemy-kit') || data.once.includes('alchemy-kit')) return data
  events.push({ type: 'coins', delta: 2, source: 'alchemy-kit' })
  return { ...data, coins: data.coins + 2, once: [...data.once, 'alchemy-kit'] }
}

/* ---------- O modo ---------- */

function finish(config: RoundConfig, before: RoundSnapshot, scored: Scored, moved: boolean, prev: boolean): Result<RoundSnapshot, RoundEvent> {
  const state: RoundSnapshot = {
    ...scored.state, moves: before.moves + (moved ? 1 : 0), prev: prev ? { ...before, prev: null } : null,
  }
  const events = [...scored.events]
  if (!isEligible(config, before) && isEligible(config, state)) events.push({ type: 'eligible' })
  if (roundMode.status(config, state) === 'won') events.push({ type: 'win' })
  return { ok: true, state, events }
}

const fail = (error: RuleError): Result<RoundSnapshot, RoundEvent> => ({ ok: false, error })

export const roundMode: GameMode<RoundConfig, RoundSnapshot, RoundAction, RoundEvent> = {
  init: initRound,

  apply(config, state, action) {
    if (roundMode.status(config, state) !== 'playing') return fail('finished')
    const data = state.round

    if (action.t === 'move') {
      const blocked = config.blocked
      if (blocked !== null && state.table.completed.length === 0 && (action.from === blocked || action.to === blocked)) return fail('not-available')
      const result = moveCards(state.table, action, { ignoreRank: data.teleport })
      if (!result.ok) return result
      const adapted = adaptChameleon(config, result.state, { ...data, teleport: false }, action)
      const fresh = adapted.data.modified.filter((id) => !data.modified.includes(id))
      const events: RoundEvent[] = []
      const scored = scoreTable(config, state, adapted.table, result.events, alchemy(config, adapted.data, fresh, events))
      return finish(config, state, { ...scored, events: [...events, ...scored.events] }, true, true)
    }

    if (action.t === 'deal') {
      const result = dealRow(state.table)
      if (!result.ok) return result
      return finish(config, state, scoreTable(config, state, result.state, result.events, { ...data, deals: data.deals + 1, cascade: 0 }), false, true)
    }

    if (action.t === 'unstash') {
      const card = data.stash
      const target = state.table.columns[action.to]
      if (!card || !target) return fail('not-available')
      if (!canDrop(card, target)) return fail('rank-mismatch')
      const columns = state.table.columns.map((k, j) => (j === action.to ? [...k, { ...card, faceUp: true }] : k))
      const settled = settle({ ...state.table, columns }, [action.to])
      const scored = scoreTable(config, state, settled.table, settled.events, { ...data, stash: null })
      return finish(config, state, { ...scored, events: [{ type: 'unstash', card: { ...card, faceUp: true }, to: action.to }, ...scored.events] }, true, true)
    }

    // Poder.
    if (!canUse(config, state, action)) return fail('not-available')
    const held = data.hand.find((h) => h.key === action.key) as HeldConsumable
    const toll = tollFor(config, data, held.id)
    const spend = (d: RoundData): RoundData => ({
      ...d,
      hand: d.hand.filter((h) => h.key !== held.key),
      used: data.used + 1,
      usedKinds: data.usedKinds.includes(held.id) ? data.usedKinds : [...data.usedKinds, held.id],
      coins: d.coins - toll,
    })
    const head: RoundEvent[] = [{ type: 'used', id: held.id, ...(action.column === undefined ? {} : { column: action.column }) }]
    if (toll > 0) head.push({ type: 'coins', delta: -toll, source: 'boss:tollkeeper' })

    if (held.id === 'second-chance') {
      // Volta ao estado de antes da última jogada; o poder e o pedágio continuam gastos.
      const prev = state.prev as RoundSnapshot
      const back: RoundSnapshot = { ...prev, round: spend({ ...prev.round, hand: prev.round.hand.filter((h) => h.key !== held.key), coins: prev.round.coins }), prev: null }
      return { ok: true, state: back, events: head }
    }

    const effect = effectOf(config, state, held.id, action.column)
    if (!effect) return fail('not-available')
    const events: RoundEvent[] = [...head]
    let next = spend({ ...effect.data, modified: [...effect.data.modified, ...effect.modified] })
    next = alchemy(config, next, effect.modified, events)
    if (held.id === 'vision') events.push({ type: 'peek', cardIds: next.known.filter((id) => !data.known.includes(id)) })
    if (held.id === 'storage' && next.stash) events.push({ type: 'stash', cardId: next.stash.id, from: action.column ?? 0 })
    const scored = scoreTable(config, state, effect.table, effect.events, next)
    return finish(config, state, { ...scored, events: [...events, ...scored.events] }, false, false)
  },

  /** Ganha ao limpar a mesa com a meta batida; perde ao limpar sem ela. O resto decide o jogador. */
  status(config, state) {
    if (!isBoardCleared(state)) return 'playing'
    return isEligible(config, state) ? 'won' : 'lost'
  },
}

/**
 * Mesa sem saída de verdade: nenhuma jogada leva a progresso, nada guardado
 * cabe em coluna nenhuma e nenhum poder na mão faz efeito.
 */
export function roundStuck(config: RoundConfig, state: RoundSnapshot, available: readonly HeldConsumable[]): boolean {
  const { stash } = state.round
  if (stash && state.table.columns.some((column) => canDrop(stash, column))) return false
  if (available.some((h) => h.id !== 'vision' && canUse(config, state, { t: 'use', key: h.key }))) return false
  // Teleporte já ativo: qualquer pouso numa coluna livre é jogada. Depois dele a mesa é julgada de novo.
  if (state.round.teleport && teleportMoves(config, state).length > 0) return false
  return isStuck(state.table)
}

/** Jogadas que o Teleporte ativo libera, respeitando a coluna presa do Carcereiro. */
export function teleportMoves(config: RoundConfig, state: RoundSnapshot): MoveAction[] {
  const { columns } = state.table
  const blocked = state.table.completed.length === 0 ? config.blocked : null
  return columns.flatMap((column, from) => {
    if (from === blocked) return []
    return column.flatMap((card, index) => {
      if (!card.faceUp || index < movableStart(column)) return []
      return columns.flatMap((_, to) => (to === from || to === blocked ? [] : [{ t: 'move' as const, from, index, to }]))
    })
  })
}
