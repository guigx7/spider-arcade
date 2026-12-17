import { INITIAL_SCORE, MOVE_COST, RUN_REWARD } from '../game/constants.ts'
import { dealTable } from '../game/deck.ts'
import { dealRow, isCleared, moveCards } from '../game/rules.ts'
import type { BaseSnapshot, CoreAction, CoreEvent, GameMode, SuitCount } from '../game/types.ts'

export interface ClassicConfig {
  readonly seed: string
  readonly suits: SuitCount
}

/**
 * Spider tradicional. Cada movimento entre colunas custa 1 ponto; distribuir
 * não é movimento. A pontuação nunca fica negativa.
 */
export const classicMode: GameMode<ClassicConfig, BaseSnapshot, CoreAction, CoreEvent> = {
  init: ({ seed, suits }) => ({ table: dealTable(seed, suits), score: INITIAL_SCORE, moves: 0 }),

  apply(_config, state, action) {
    if (isCleared(state.table)) return { ok: false, error: 'finished' }
    const result = action.t === 'move' ? moveCards(state.table, action) : dealRow(state.table)
    if (!result.ok) return result

    const events: CoreEvent[] = []
    let score = state.score
    const change = (delta: number, column?: number) => {
      const next = Math.max(0, score + delta)
      if (next !== score) events.push({ type: 'score', delta: next - score, ...(column === undefined ? {} : { column }) })
      score = next
    }
    if (action.t === 'move') change(-MOVE_COST, action.to)
    for (const event of result.events) {
      events.push(event)
      if (event.type === 'complete') change(RUN_REWARD, event.column)
    }
    if (isCleared(result.state)) events.push({ type: 'win' })
    return {
      ok: true,
      state: { table: result.state, score, moves: state.moves + (action.t === 'move' ? 1 : 0) },
      events,
    }
  },

  status: (_config, state) => (isCleared(state.table) ? 'won' : 'playing'),
}
