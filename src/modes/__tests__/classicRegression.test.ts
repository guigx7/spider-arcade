import { describe, expect, it } from 'vitest'
import { createBot } from '../../game/bot'
import { findViolations } from '../../game/invariants'
import { dealSize, validateDeal } from '../../game/rules'
import type { SuitCount, TableState } from '../../game/types'
import { classicMode } from '../classic'

/**
 * Regressão do Clássico. As impressões digitais foram tiradas antes do motor
 * aceitar mesas de tamanho variável para o Arcade V2: a mesa inicial e uma
 * partida inteira do bot precisam continuar idênticas.
 */
const fingerprint = (t: TableState): string =>
  t.columns.map((c) => c.map((k) => `${k.id}${k.suit[0]}${k.rank}${k.faceUp ? '+' : '-'}`).join(',')).join('|') + '#' + t.stock.map((k) => k.id).join(',')

/** Hash cumulativo: o da mesa final continua do da inicial. */
function hash(text: string, from = 0): number {
  let h = from
  for (const ch of text) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0
  return h
}

const EXPECTED: Record<SuitCount, readonly number[]> = {
  1: [1623533768, 1500, 0, 1496, 4, -921339644],
  2: [1224345712, 1500, 0, 1495, 0, 112267657],
  4: [-1995606700, 62, 443, 57, 0, -185565281],
}

describe('Clássico: regressão', () => {
  for (const suits of [1, 2, 4] as const) {
    it(`mesa e partida do bot iguais às de antes, ${suits} naipe(s)`, () => {
      const config = { seed: 'regressao', suits }
      let state = classicMode.init(config)
      const start = hash(fingerprint(state.table))
      const bot = createBot()
      let n = 0
      for (; n < 1500; n++) {
        const action = bot(state.table)
        const result = action && classicMode.apply(config, state, action)
        if (!result?.ok) break
        state = result.state
        expect(findViolations(state.table)).toEqual([])
      }
      expect([start, n, state.score, state.moves, state.table.completed.length, hash(fingerprint(state.table), start)]).toEqual(EXPECTED[suits])
    })
  }

  it('distribui 10 cartas e continua com 10 colunas', () => {
    const state = classicMode.init({ seed: 'dez', suits: 1 })
    expect(state.table.columns).toHaveLength(10)
    expect(dealSize(state.table)).toBe(10)
    expect(validateDeal(state.table)).toBeNull()
    const dealt = classicMode.apply({ seed: 'dez', suits: 1 }, state, { t: 'deal' })
    expect(dealt.ok && dealt.state.table.stock.length).toBe(40)
  })
})
