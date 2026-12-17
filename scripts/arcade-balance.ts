/** Simula corridas com o bot guloso para calibrar metas e limites de `catalog.ts`. */
import { createBot } from '../src/game/bot.ts'
import type { ArcadeSnapshot } from '../src/modes/arcade/types.ts'
import { ROUNDS } from '../src/modes/arcade/catalog.ts'
import { arcadeMode } from '../src/modes/arcade/mode.ts'
import { classicMode } from '../src/modes/classic.ts'

const N = Number(process.argv[2] ?? 300)
const q = (xs: number[], p: number) => xs.toSorted((a, b) => a - b)[Math.floor((xs.length - 1) * p)]

ROUNDS.forEach((spec, r) => {
  const scores: number[] = []
  let wins = 0
  for (let i = 0; i < N; i++) {
    const config = {
      ...spec, target: Infinity, seed: `bal-${r}-${i}`, round: r + 1, modifier: 'none',
      objective: { id: 'combo', goal: 99 }, perks: [], powers: [],
    } as const
    const bot = createBot()
    let state: ArcadeSnapshot = arcadeMode.init(config)
    for (;;) {
      const action = bot(state.table)
      const result = action && arcadeMode.apply(config, state, action)
      if (!result?.ok) break
      state = result.state
    }
    scores.push(state.score)
    if (state.score >= spec.target) wins++
  }
  console.log(`rodada ${r + 1} (${spec.suits}n, ${spec.moveLimit} mov): bot p25=${q(scores, 0.25)} p50=${q(scores, 0.5)} p75=${q(scores, 0.75)} | meta ${spec.target} → ${Math.round((wins / N) * 100)}%`)
})

for (const suits of [1, 2, 4] as const) {
  let wins = 0
  const moves: number[] = []
  for (let i = 0; i < N; i++) {
    const config = { seed: `c-${i}`, suits }
    const bot = createBot()
    let state = classicMode.init(config)
    for (let k = 0; k < 2000; k++) {
      const action = bot(state.table)
      const result = action && classicMode.apply(config, state, action)
      if (!result?.ok) break
      state = result.state
    }
    if (state.table.completed.length === 8) { wins++; moves.push(state.moves) }
  }
  console.log(`clássico ${suits} naipe(s): bot vence ${((wins / N) * 100).toFixed(1)}%, mediana ${q(moves, 0.5)} movimentos`)
}
