/**
 * Simula corridas inteiras do Arcade para calibrar metas, economia e artefatos.
 * Uso: `npm run balance -- [corridas] [políticas] [baralho] [dificuldade]`,
 * ex.: `npm run balance -- 20 none,any,cascade classic 1`.
 */
import { ARCHETYPES } from '../src/modes/arcade/artifacts.ts'
import { MAIN_ROUNDS } from '../src/modes/arcade/balance.ts'
import { simulateRun, type Policy, type RunLog } from '../src/modes/arcade/simulate.ts'
import type { ArcadeDeckId, DifficultyId } from '../src/modes/arcade/types.ts'

const N = Number(process.argv[2] ?? 12)
const POLICIES = (process.argv[3]?.split(',').filter(Boolean) ?? ['none', 'any', ...Object.keys(ARCHETYPES)]) as Policy[]
const DECK = (process.argv[4] ?? 'classic') as ArcadeDeckId
const LEVEL = Number(process.argv[5] ?? 1) as DifficultyId
/** Partidas exploratórias por rodada: o jogador simulado fica mais forte com mais tentativas. */
const TRIES = Number(process.argv[6] ?? 24)

const pct = (a: number, b: number) => `${b === 0 ? 0 : Math.round((a / b) * 100)}%`.padStart(5)
const med = (xs: number[]) => xs.toSorted((a, b) => a - b)[Math.floor((xs.length - 1) / 2)] ?? 0

console.log(`Arcade: ${N} corridas por política, baralho ${DECK}, dificuldade ${LEVEL}, ${TRIES} tentativas por rodada\n`)
const header = ['política'.padEnd(10), ...Array.from({ length: MAIN_ROUNDS }, (_, i) => `R${i + 1}`.padStart(5)), 'vitória'.padStart(8), 'total med.'.padStart(11), '  pontos/meta R7–9']
console.log(header.join(' '))
const ratios = new Map<Policy, number[]>()
for (const policy of POLICIES) {
  const started = performance.now()
  const logs: RunLog[] = Array.from({ length: N }, (_, i) => simulateRun(`bal-${i}`, policy, DECK, LEVEL, TRIES))
  const reach = Array.from({ length: MAIN_ROUNDS }, (_, r) => logs.filter((l) => l.rounds[r]?.won).length)
  const late = logs.flatMap((l) => l.rounds.filter((r) => r.round >= 7).map((r) => r.score / r.target))
  // Pontos sobre a meta em cada rodada jogada: mostra onde a curva aperta.
  const ratio = Array.from({ length: MAIN_ROUNDS }, (_, r) => med(logs.flatMap((l) => (l.rounds[r] ? [l.rounds[r].score / l.rounds[r].target] : []))))
  ratios.set(policy, ratio)
  const row = [
    policy.padEnd(10),
    ...reach.map((n) => pct(n, N)),
    pct(logs.filter((l) => l.victory).length, N).padStart(8),
    String(med(logs.map((l) => l.total))).padStart(11),
    `  ${late.length > 0 ? med(late).toFixed(2) : '—'}`,
    `  artefatos ${(logs.reduce((n, l) => n + l.build.length, 0) / N).toFixed(1)}`,
  ]
  console.log(row.join(' '), `  (${Math.round((performance.now() - started) / 1000)} s)`)
}

console.log('\nPontos sobre a meta (mediana por rodada jogada)')
for (const [policy, ratio] of ratios) console.log(policy.padEnd(10), ratio.map((r) => r.toFixed(2).padStart(5)).join(' '))
