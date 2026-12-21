import { describe, expect, it } from 'vitest'
import { dailyConfig, dateKey } from '../../modes/daily'
import { dealTable } from '../deck'
import { provesClear, solve } from '../solver'
import type { SuitCount } from '../types'
import { verifiedSeeds } from '../verifiedDeals'
import { table } from './helpers'

const EFFORT = { 1: { nodes: 600, keep: 80 }, 2: { nodes: 2000, keep: 200 }, 4: { nodes: 1500, keep: 150 } } as const

const solvable = (seed: string, suits: SuitCount): boolean => {
  const t = dealTable(seed, suits)
  const path = solve(t, EFFORT[suits])
  return path !== null && provesClear(t, path)
}

describe('solucionador', () => {
  it('não inventa solução para mesa travada', () => {
    // Dez colunas com a mesma carta no topo, sem vazia nem monte: não há jogada nenhuma.
    const t = table(Array.from({ length: 10 }, () => '#3s #4h 5s'))
    expect(solve(t, { nodes: 2000, keep: 100 })).toBeNull()
  })

  it.each([[1, 60], [2, 30], [4, 30]] as const)('mesas do Clássico de %i naipe(s) têm solução até o fim', (suits, sample) => {
    const seeds = verifiedSeeds(suits)
    expect(new Set(seeds).size).toBe(seeds.length)
    expect(seeds.length).toBeGreaterThanOrEqual(1000)
    const step = Math.floor(seeds.length / sample)
    for (let i = 0; i < sample; i++) expect(solvable(seeds[i * step] as string, suits), seeds[i * step]).toBe(true)
  }, 60_000)

  it('o Desafio diário sempre sai da lista provada', () => {
    for (let day = 0; day < 400; day++) {
      const { seed, suits } = dailyConfig(dateKey(new Date(2026, 11, 1 + day)))
      expect(verifiedSeeds(suits)).toContain(seed)
    }
  })
})
