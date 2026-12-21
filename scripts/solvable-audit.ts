/**
 * Auditoria em massa: sorteia rodadas do Arcade com baralho, dificuldade, artefatos e
 * encantamentos variados e refaz a prova de cada uma no motor, do começo ao fim.
 * Uso: `npm run audit:solvable -- [rodadas] [semente]`.
 */
import { createRng, pickOne, shuffled } from '../src/game/rng.ts'
import { ARTIFACT_IDS } from '../src/modes/arcade/artifacts.ts'
import { DECK_IDS, DIFFICULTY_IDS } from '../src/modes/arcade/balance.ts'
import { GOOD_ENCHANTS } from '../src/modes/arcade/content.ts'
import { prepareRound, proveRound, roundConfig, specFor, startRun } from '../src/modes/arcade/run.ts'
import type { CardEnchant } from '../src/modes/arcade/types.ts'

const N = Number(process.argv[2] ?? 300)
const NAME = process.argv[3] ?? 'a'
const LAST_ROUND = 15
let failed = 0, capped = 0, jailed = 0
const times: number[] = []
for (let i = 0; i < N; i++) {
  const rng = createRng(`audit:${NAME}:${i}`)
  const round = (i % LAST_ROUND) + 1
  const start = startRun(`audit-${NAME}-${i}`, pickOne(DECK_IDS, rng), pickOne(DIFFICULTY_IDS, rng), 'x')
  const artifacts = shuffled(ARTIFACT_IDS, rng).slice(0, Math.floor(rng() * 6)).map((id, k) => ({ uid: k + 1, id, paid: 5, level: 1 as const }))
  const enchants: Record<number, CardEnchant> = { ...start.enchants }
  for (let k = Math.floor(rng() * 6); k > 0; k--) enchants[Math.floor(rng() * 104)] = { id: rng() < 0.2 ? 'cursed' : pickOne(GOOD_ENCHANTS, rng), uses: 0 }
  const began = performance.now()
  const run = prepareRound({ ...start, round, artifacts, enchants })
  times.push(performance.now() - began)
  const config = roundConfig(run)
  const score = proveRound(config)
  if (score === null || score < config.target) {
    failed++
    console.log(`FALHOU rodada ${round}, seed ${run.seed}: solução ${score}, meta ${config.target}`)
  }
  if (config.target < specFor(run, round).target) capped++
  if (config.blocked !== null) jailed++
}
times.sort((a, b) => a - b)
const at = (q: number) => Math.round(times[Math.floor((times.length - 1) * q)] ?? 0)
console.log(`${N} rodadas, ${failed} sem solução ou com meta inalcançável; meta ajustada em ${capped}; coluna presa em ${jailed}; preparo ${at(0.5)} ms (mediana), ${at(0.99)} ms (p99), ${at(1)} ms (máx.)`)
process.exitCode = failed > 0 ? 1 : 0
