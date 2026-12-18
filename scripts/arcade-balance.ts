/** Simula corridas com o bot guloso para calibrar metas e limites de `catalog.ts`. */
import { createBot } from '../src/game/bot.ts'
import type { ArcadeDifficulty, ArcadeRoundConfig, ArcadeSnapshot, PerkId } from '../src/modes/arcade/types.ts'
import { ROUNDS } from '../src/modes/arcade/catalog.ts'
import { arcadeMode } from '../src/modes/arcade/mode.ts'
import { roundSpec } from '../src/modes/arcade/run.ts'
import { classicMode } from '../src/modes/classic.ts'

const N = Number(process.argv[2] ?? 300)
/** Talentos para simular uma montagem, ex.: `npm run balance -- 200 venom,heavyBody`. */
const PERKS = (process.argv[3]?.split(',').filter(Boolean) ?? []) as PerkId[]
/** Dificuldade: easy, normal ou hard. */
const LEVEL = (process.argv[4] ?? 'normal') as ArcadeDifficulty
const STAKE = Number(process.argv[5] ?? 0)
const q = (xs: number[], p: number) => xs.toSorted((a, b) => a - b)[Math.floor((xs.length - 1) * p)]

ROUNDS.forEach((_, r) => {
  const spec = roundSpec(r + 1, LEVEL, STAKE)
  const scores: number[] = []
  let wins = 0
  for (let i = 0; i < N; i++) {
    const config: ArcadeRoundConfig = {
      ...spec, target: Infinity, seed: `bal-${r}-${i}`, round: r + 1, modifier: 'none',
      objective: { id: 'combo', goal: 99 }, perks: PERKS, powers: [], runsBefore: r * 2, coins: 6, boss: null, stolen: null,
    }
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
