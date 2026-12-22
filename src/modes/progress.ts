import type { SuitCount } from '../game/types.ts'

/** Estrelas, experiência e níveis: tudo puro. Quem soma é o ledger. */

/** Metas de tempo (ms) e movimentos para as estrelas de cada dificuldade. */
export const PAR: Record<SuitCount, { readonly time: number; readonly moves: number }> = {
  1: { time: 8 * 60_000, moves: 140 },
  2: { time: 13 * 60_000, moves: 180 },
  4: { time: 22 * 60_000, moves: 240 },
}

export interface Star { readonly earned: boolean; readonly label: string }

export function starsFor(suits: SuitCount, time: number, moves: number): readonly Star[] {
  const par = PAR[suits]
  return [
    { earned: true, label: 'Vitória' },
    { earned: time <= par.time, label: `Até ${Math.round(par.time / 60_000)} min` },
    { earned: moves <= par.moves, label: `Até ${par.moves} movimentos` },
  ]
}

export const XP_WIN: Record<SuitCount, number> = { 1: 100, 2: 180, 4: 300 }
export const XP_STAR = 40
export const XP_ARCADE_ROUND = 70
/** Cada sequência fechada numa partida sem vitória. */
export const XP_RUN = 10

/** Experiência que falta do nível n para o n+1. */
export const xpToNext = (level: number): number => 250 + 100 * (level - 1)

export interface Level { readonly level: number; readonly into: number; readonly need: number }

export function levelOf(xp: number): Level {
  let level = 1
  let rest = Math.max(0, Math.floor(xp))
  while (rest >= xpToNext(level)) {
    rest -= xpToNext(level)
    level++
  }
  return { level, into: rest, need: xpToNext(level) }
}

/** Extra por vencer o desafio do dia pela primeira vez. */
export const XP_DAILY = 50

/** Experiência total para chegar ao nível n. */
export const xpAt = (level: number): number => {
  let sum = 0
  for (let l = 1; l < level; l++) sum += xpToNext(l)
  return sum
}
