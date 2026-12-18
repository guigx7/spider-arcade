import { dealTable } from '../../game/deck.ts'
import { createRng, pickOne } from '../../game/rng.ts'
import { dealRow, isCleared, linksTo, moveCards, settle } from '../../game/rules.ts'
import type { Card, Column, CoreEvent, GameMode, MoveAction, Suit, TableState } from '../../game/types.ts'
import {
  BASE_MULT_CAP, BASE_POWER_SLOTS, COMBO_STEP, DIFFICULTIES, POINTS, POWERS, POWER_IDS, REWINDER_UNDOS, RUN_BONUS_MOVES, RUN_CHIPS,
} from './catalog.ts'
import type {
  ArcadeAction, ArcadeEvent, ArcadeRoundConfig, ArcadeRun, ArcadeSnapshot, ArcadeState, PerkId, PowerAction, TallyEvent, TallyStep,
} from './types.ts'

const has = (config: ArcadeRoundConfig, perk: PerkId) => config.perks.includes(perk)

export const powerSlots = (perks: readonly PerkId[]): number => BASE_POWER_SLOTS + (perks.includes('silkPouch') ? 1 : 0)
export const undoLimit = (run: Pick<ArcadeRun, 'perks' | 'difficulty'>, boss: ArcadeRoundConfig['boss'] = null): number =>
  boss === 'cocoon' ? 0 : DIFFICULTIES[run.difficulty].undos + (run.perks.includes('rewinder') ? REWINDER_UNDOS : 0)

export function multiplierCap(config: ArcadeRoundConfig): number {
  if (config.modifier === 'thinLace') return 2
  return BASE_MULT_CAP + (has(config, 'highCeiling') ? 2 : 0)
}

export const multiplier = (config: ArcadeRoundConfig, combo: number): number =>
  Math.min(multiplierCap(config), 1 + combo * COMBO_STEP)

export interface ObjectiveProgress { readonly value: number; readonly goal: number; readonly done: boolean; readonly failed: boolean }

export function objectiveProgress(config: ArcadeRoundConfig, state: ArcadeSnapshot): ObjectiveProgress {
  const { id, goal } = config.objective
  const a = state.arcade
  const finished = arcadeMode.status(config, state) === 'won'
  const upTo = (value: number) => ({ value: Math.min(value, goal), goal, done: value >= goal, failed: false })
  switch (id) {
    case 'combo': return upTo(a.bestCombo)
    case 'reveal': return upTo(a.reveals)
    case 'empty': return upTo(a.emptied.length)
    case 'spare': return { value: a.movesLeft, goal, done: finished && a.movesLeft >= goal, failed: a.movesLeft < goal }
    case 'purist': return { value: finished && a.powersUsed === 0 ? 1 : 0, goal: 1, done: finished && a.powersUsed === 0, failed: a.powersUsed > 0 }
    case 'patient': {
      const done = a.dealsAtFirstRun !== null && a.dealsAtFirstRun <= goal
      return { value: done ? 1 : 0, goal: 1, done, failed: !done && (a.dealsAtFirstRun !== null || a.deals > goal) }
    }
  }
}

/** O que cada talento faz na conta de uma sequência; null quando não entra nela. */
interface TallyContext {
  readonly suit: Suit
  readonly movesLeft: number
  /** Sequências já completadas nesta corrida antes desta. */
  readonly before: number
  readonly firstOfRound: boolean
}
function perkStep(config: ArcadeRoundConfig, perk: PerkId, ctx: TallyContext): Pick<TallyStep, 'op' | 'value'> | null {
  const red = ctx.suit === 'hearts' || ctx.suit === 'diamonds'
  switch (perk) {
    case 'heavyBody': return { op: 'chips', value: 120 }
    case 'patience': return ctx.movesLeft > 0 ? { op: 'chips', value: 4 * ctx.movesLeft } : null
    case 'venom': return { op: 'mult', value: 5 }
    case 'trophy': return ctx.before > 0 ? { op: 'mult', value: ctx.before } : null
    case 'miser': return config.coins >= 2 ? { op: 'mult', value: Math.floor(config.coins / 2) } : null
    case 'goldenThread': return { op: 'times', value: 1.5 }
    case 'redWidow': return red ? { op: 'times', value: 2 } : null
    case 'nightSpinner': return red ? null : { op: 'times', value: 1.5 }
    case 'firstBite': return ctx.firstOfRound ? { op: 'times', value: 3 } : null
    case 'queenOfWebs': return { op: 'times', value: 1 + 0.25 * config.perks.length }
    default: return null
  }
}

/** Fichas × mult: começa no combo e passa pelos talentos na ordem da fileira. */
export function tallyRun(config: ArcadeRoundConfig, combo: number, spark: boolean, column: number, ctx: TallyContext): TallyEvent {
  let chips = RUN_CHIPS
  let mult = multiplier(config, combo)
  const steps: TallyStep[] = []
  const apply = (source: TallyStep['source'], op: TallyStep['op'], value: number) => {
    if (op === 'chips') chips += value
    else if (op === 'mult') mult += value
    else mult *= value
    steps.push({ source, op, value, chips, mult })
  }
  const start = { chips, mult }
  if (config.modifier === 'rush') apply('rush', 'times', 1.3)
  if (spark) apply('spark', 'times', 2)
  for (const perk of config.perks) {
    const step = perkStep(config, perk, ctx)
    if (step) apply(perk, step.op, step.value)
  }
  return { type: 'tally', column, suit: ctx.suit, chips: start.chips, mult: start.mult, steps, total: Math.round(chips * mult) }
}

/** Início da sequência decrescente do topo, ignorando naipe. */
export function descendingStart(column: Column): number {
  let i = column.length - 1
  while (i > 0) {
    const upper = column[i - 1] as Card
    const lower = column[i] as Card
    if (!upper.faceUp || upper.rank !== lower.rank + 1) break
    i--
  }
  return Math.max(0, i)
}

/** Aplica o efeito de um poder sobre a mesa; null quando não teria efeito. */
function powerOnTable(table: TableState, action: PowerAction): { table: TableState; events: CoreEvent[] } | null {
  if (action.power === 'lantern') {
    const events: CoreEvent[] = []
    const columns = table.columns.map((column, c) => {
      const i = column.findLastIndex((card) => !card.faceUp)
      if (i < 0) return column
      events.push({ type: 'flip', column: c, cardId: (column[i] as Card).id })
      return column.map((card, k) => (k === i ? { ...card, faceUp: true } : card))
    })
    return events.length > 0 ? { table: { ...table, columns }, events } : null
  }

  const c = action.column ?? -1
  const column = table.columns[c]
  if (!column || column.length === 0) return null
  let next: Column
  if (action.power === 'dye') {
    const start = descendingStart(column)
    const suit = (column[start] as Card).suit
    if (column.slice(start).every((card) => card.suit === suit)) return null
    next = column.map((card, i) => (i >= start ? { ...card, suit } : card))
  } else {
    const start = column.findLastIndex((card) => !card.faceUp) + 1
    const open = column.slice(start)
    const sorted = open.toSorted((a, b) => b.rank - a.rank || a.suit.localeCompare(b.suit))
    if (sorted.every((card, i) => card.id === open[i]?.id)) return null
    next = [...column.slice(0, start), ...sorted]
  }
  return settle({ ...table, columns: table.columns.map((k, i) => (i === c ? next : k)) }, [c])
}

/** O poder faria algo agora? A interface usa isto para habilitar o botão e as colunas-alvo. */
export function canUsePower(config: ArcadeRoundConfig, state: ArcadeSnapshot, action: PowerAction): boolean {
  if (config.modifier === 'eclipse' || config.boss === 'cocoon' || !state.arcade.powers.includes(action.power)) return false
  if (arcadeMode.status(config, state) !== 'playing') return false
  switch (action.power) {
    case 'hourglass': return true
    case 'leap': return !state.arcade.wild
    case 'spark': return state.arcade.spark === 0
    default: return powerOnTable(state.table, action) !== null
  }
}

export const powerTargets = (config: ArcadeRoundConfig, state: ArcadeSnapshot, power: PowerAction['power']): number[] =>
  POWERS[power].targeted
    ? state.table.columns.flatMap((_, column) => (canUsePower(config, state, { t: 'power', power, column }) ? [column] : []))
    : []

/** Pontua os eventos da mesa e atualiza os contadores da rodada. */
function scoreEvents(
  config: ArcadeRoundConfig,
  before: ArcadeSnapshot,
  table: TableState,
  tableEvents: readonly CoreEvent[],
  move: MoveAction | null,
  base: ArcadeState,
): ArcadeSnapshot & { events: ArcadeEvent[] } {
  const events: ArcadeEvent[] = []
  let arcade = base
  const gains: { points: number; column?: number }[] = []
  const runs: Extract<CoreEvent, { type: 'complete' }>[] = []
  let progressed = false
  let keeps = move === null

  if (move) {
    const source = before.table.columns[move.from] as Column
    const card = source[move.index] as Card
    const top = before.table.columns[move.to]?.at(-1)
    if (top && linksTo(top, card) && !arcade.linked.includes(card.id)) {
      arcade = { ...arcade, linked: [...arcade.linked, card.id] }
      gains.push({ points: POINTS.link * (config.modifier === 'doubleSilk' ? 2 : 1), column: move.to })
      progressed = true
    }
    if (move.index === 0 && top && !arcade.emptied.includes(move.from)) {
      arcade = { ...arcade, emptied: [...arcade.emptied, move.from] }
      progressed = true
    }
    if (!top && card.rank === 13 && move.index > 0 && has(config, 'kingsWeb')) {
      gains.push({ points: POINTS.kingToEmpty, column: move.to })
      keeps = true
    }
  }

  for (const event of tableEvents) {
    events.push(event)
    if (event.type === 'flip') {
      arcade = { ...arcade, reveals: arcade.reveals + 1, movesLeft: config.boss === 'moth' ? Math.max(0, arcade.movesLeft - 1) : arcade.movesLeft }
      progressed = true
      const value = config.modifier === 'darkNight' ? 0 : POINTS.reveal * (has(config, 'compoundEye') ? 3 : 1)
      if (value > 0) gains.push({ points: value, column: event.column })
    }
    if (event.type === 'complete') {
      progressed = true
      runs.push(event)
      arcade = {
        ...arcade,
        movesLeft: arcade.movesLeft + RUN_BONUS_MOVES * (config.boss === 'sandglass' ? 2 : 1),
        dealsAtFirstRun: arcade.dealsAtFirstRun ?? arcade.deals,
      }
      if (arcade.powers.length < powerSlots(config.perks)) {
        const power = pickOne(POWER_IDS, createRng(`${config.seed}:reward:${event.slot}`))
        arcade = { ...arcade, powers: [...arcade.powers, power] }
        events.push({ type: 'reward', power })
      }
    }
  }

  const previous = arcade.combo
  // Poderes e distribuições não avançam o combo, mas também não o quebram.
  const combo = move === null
    ? previous
    : progressed ? previous + 1 : keeps ? previous : has(config, 'elasticSilk') ? Math.floor(previous / 2) : 0
  if (combo !== previous) events.push({ type: 'combo', value: combo, broken: combo < previous, previous })
  arcade = { ...arcade, combo, bestCombo: Math.max(arcade.bestCombo, combo) }
  // A Viúva cobra a jogada que não fez nada.
  if (move && !progressed && !keeps && config.boss === 'widow') arcade = { ...arcade, movesLeft: Math.max(0, arcade.movesLeft - 3) }

  const factor = multiplier(config, combo) * (config.modifier === 'rush' ? 1.3 : 1) * (base.spark > 0 ? 2 : 1)
  let score = before.score
  for (const { points, column } of gains) {
    const delta = Math.round(points * factor)
    score += delta
    events.push({ type: 'score', delta, ...(column === undefined ? {} : { column }) })
  }
  runs.forEach((run, i) => {
    const done = before.table.completed.length + i
    const tally = tallyRun(config, combo, base.spark > 0, run.column, {
      suit: run.suit, movesLeft: arcade.movesLeft, before: config.runsBefore + done, firstOfRound: done === 0,
    })
    score += tally.total
    events.push(tally, { type: 'score', delta: tally.total, column: run.column })
  })
  if (move && base.spark > 0) arcade = { ...arcade, spark: base.spark - 1 }
  return { table, score, moves: before.moves + (move ? 1 : 0), arcade, events }
}

function finish(config: ArcadeRoundConfig, before: ArcadeSnapshot, scored: ArcadeSnapshot & { events: ArcadeEvent[] }) {
  const { events, ...state } = scored
  if (!objectiveProgress(config, before).done && objectiveProgress(config, state).done) events.push({ type: 'objective' })
  if (arcadeMode.status(config, state) === 'won') events.push({ type: 'win' })
  return { ok: true, state, events } as const
}

export const arcadeMode: GameMode<ArcadeRoundConfig, ArcadeSnapshot, ArcadeAction, ArcadeEvent> = {
  init(config) {
    let table = dealTable(config.seed, config.suits)
    if (config.modifier === 'openWindow') {
      table = {
        ...table,
        columns: table.columns.map((column) =>
          column.map((card, i) => (i === column.length - 2 ? { ...card, faceUp: true } : card))),
      }
    }
    const limit = Math.round(config.moveLimit * (config.modifier === 'rush' ? 0.8 : 1)) + (has(config, 'eightLegs') ? 15 : 0)
    const combo = has(config, 'hotStart') ? 4 : 0
    let powers = config.powers.slice(0, powerSlots(config.perks))
    if (has(config, 'forager') && powers.length < powerSlots(config.perks)) {
      powers = [...powers, pickOne(POWER_IDS, createRng(`${config.seed}:forager`))]
    }
    return {
      table, score: 0, moves: 0,
      arcade: {
        movesLeft: limit, combo, bestCombo: combo, linked: [], reveals: 0, emptied: [], deals: 0,
        dealsAtFirstRun: null, powersUsed: 0, powers, wild: false, spark: 0,
      },
    }
  },

  apply(config, state, action) {
    if (arcadeMode.status(config, state) !== 'playing') return { ok: false, error: 'finished' }
    const a = state.arcade

    if (action.t === 'power') {
      if (!canUsePower(config, state, action)) return { ok: false, error: 'not-available' }
      const slot = a.powers.indexOf(action.power)
      let arcade: ArcadeState = {
        ...a, powers: a.powers.filter((_, i) => i !== slot), powersUsed: a.powersUsed + 1,
      }
      let table = state.table
      let tableEvents: readonly CoreEvent[] = []
      if (action.power === 'hourglass') arcade = { ...arcade, movesLeft: arcade.movesLeft + 12 }
      else if (action.power === 'leap') arcade = { ...arcade, wild: true }
      else if (action.power === 'spark') arcade = { ...arcade, spark: 6 }
      else {
        const effect = powerOnTable(state.table, action)
        if (!effect) return { ok: false, error: 'not-available' }
        table = effect.table
        tableEvents = effect.events
      }
      const scored = scoreEvents(config, state, table, tableEvents, null, arcade)
      scored.events.unshift({ type: 'power', power: action.power, ...(action.column === undefined ? {} : { column: action.column }) })
      return finish(config, state, scored)
    }

    if (action.t === 'deal') {
      const result = dealRow(state.table)
      if (!result.ok) return result
      const weaver = config.boss === 'weaver'
      const cost = weaver ? 5 : config.modifier === 'headwind' ? 4 : 1
      const scored = scoreEvents(config, state, result.state, result.events, null, {
        ...a, movesLeft: Math.max(0, a.movesLeft - cost), deals: a.deals + 1, combo: weaver ? 0 : a.combo,
      })
      if (weaver && a.combo > 0) scored.events.unshift({ type: 'combo', value: 0, broken: true, previous: a.combo })
      return finish(config, state, scored)
    }

    const result = moveCards(state.table, action, { ignoreRank: a.wild })
    if (!result.ok) return result
    return finish(config, state, scoreEvents(config, state, result.state, result.events, action, {
      ...a, movesLeft: a.movesLeft - 1, wild: false,
    }))
  },

  status(config, state) {
    if (state.score >= config.target || isCleared(state.table)) return 'won'
    return state.arcade.movesLeft <= 0 ? 'lost' : 'playing'
  },
}
