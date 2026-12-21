import { createRng } from '../game/rng.ts'
import type { SuitCount } from '../game/types.ts'
import { pickVerified } from '../game/verifiedDeals.ts'
import type { ClassicConfig } from './classic.ts'

/** AAAA-MM-DD no fuso do jogador. */
export function dateKey(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const isDateKey = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value)

/**
 * O mesmo dia gera o mesmo baralho e a mesma dificuldade para todo mundo.
 * A mesa sai da lista com solução provada. Um e dois naipes aparecem mais; quatro naipes é o dia raro.
 */
export function dailyConfig(key: string): ClassicConfig {
  if (!isDateKey(key)) throw new Error(`Data inválida: ${key}`)
  const roll = createRng(`spidercade:daily-suits:${key}`)()
  const suits: SuitCount = roll < 0.45 ? 1 : roll < 0.85 ? 2 : 4
  return { seed: pickVerified(suits, createRng(`spidercade:daily:${key}`)), suits }
}
