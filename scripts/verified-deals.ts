/**
 * Gera `src/game/verifiedDeals.ts`: as mesas do Clássico e do Desafio diário com solução provada.
 * Uso: `node scripts/verified-deals.ts` refaz a lista; os testes resolvem uma amostra dela de novo.
 * Cada processo cuida de uma fatia dos números; o resultado não depende de quantos são.
 */
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dealTable } from '../src/game/deck.ts'
import { provesClear, solve, type SolveOptions } from '../src/game/solver.ts'
import type { SuitCount } from '../src/game/types.ts'

const COUNT: Record<SuitCount, number> = { 1: 1000, 2: 1000, 4: 1000 }
const SEARCH: Record<SuitCount, SolveOptions> = {
  1: { nodes: 600, keep: 80 }, 2: { nodes: 2000, keep: 200 }, 4: { nodes: 1500, keep: 150 },
}
/** Números testados por fatia de cada vez. */
const BLOCK = 25
const seedOf = (suits: SuitCount, n: number) => `v${suits}-${n}`
/** A lista vira a distância entre um número e o seguinte, uma letra cada: ocupa um terço do espaço. */
const pack = (list: readonly number[]): string => list.map((n, i) => {
  const gap = n - (list[i - 1] ?? -1)
  if (gap > 35) throw new Error(`Distância ${gap} não cabe em uma letra`)
  return gap.toString(36)
}).join('')

const proven = (suits: SuitCount, n: number): boolean => {
  const table = dealTable(seedOf(suits, n), suits)
  const path = solve(table, SEARCH[suits])
  return path !== null && provesClear(table, path)
}

if (process.argv[2] === '--worker') {
  process.on('message', ({ suits, from }: { suits: SuitCount; from: number }) => {
    const found = Array.from({ length: BLOCK }, (_, i) => from + i).filter((n) => proven(suits, n))
    process.send?.({ from, found })
  })
} else {
  const self = fileURLToPath(import.meta.url)
  const workers = Array.from({ length: Math.max(1, availableParallelism() - 2) }, () =>
    spawn(process.execPath, [self, '--worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }))
  const lists: string[] = []
  for (const suits of [1, 2, 4] as const) {
    const blocks = new Map<number, number[]>()
    let next = 0, total = 0
    await Promise.all(workers.map((worker) => new Promise<void>((done) => {
      const ask = () => {
        if (total >= COUNT[suits]) { worker.off('message', take); done(); return }
        worker.send({ suits, from: next })
        next += BLOCK
      }
      const take = ({ from, found }: { from: number; found: number[] }) => {
        blocks.set(from, found)
        total += found.length
        ask()
      }
      worker.on('message', take)
      ask()
    })))
    const list = [...blocks].toSorted((a, b) => a[0] - b[0]).flatMap(([, found]) => found).slice(0, COUNT[suits])
    console.log(`${suits} naipe(s): ${list.length} provadas, ${next} testadas`)
    lists.push(`  ${suits}: '${pack(list)}',`)
  }
  for (const worker of workers) worker.kill()
  writeFileSync(new URL('../src/game/verifiedDeals.ts', import.meta.url), `import { pickOne, type Rng } from './rng.ts'
import type { SuitCount } from './types.ts'

/** Gerado por \`npm run deals\`: não edite à mão. Cada letra é a distância até a próxima mesa com solução provada. */
const GAPS: Record<SuitCount, string> = {
${lists.join('\n')}
}

/** Seeds das mesas provadas da dificuldade. */
export const verifiedSeeds = (suits: SuitCount): string[] => {
  let n = -1
  return Array.from(GAPS[suits], (gap) => \`v\${suits}-\${n += parseInt(gap, 36)}\`)
}

/** Uma mesa provada, sorteada pelo \`rng\`. */
export const pickVerified = (suits: SuitCount, rng: Rng): string => pickOne(verifiedSeeds(suits), rng)
`)
}
