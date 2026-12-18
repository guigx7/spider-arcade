import type { DeckId } from '../art/cardArt.ts'
import type { SuitCount } from '../game/types.ts'

/** Estrelas, experiência, níveis e conquistas: tudo puro, a store só guarda. */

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

/** Baralhos que se ganham subindo de nível; os demais vêm liberados. */
/**
 * Níveis, experiência e conquistas ficam desligados até o jogo ter backend:
 * a lógica continua aqui, mas nada disso aparece nem tranca baralho.
 */
export const PROGRESSION = false

export const DECK_LEVEL: Partial<Record<DeckId, number>> = { abissal: 2, floresta: 3, celeste: 5, relogio: 7 }

export const deckOpen = (deck: DeckId, level: number): boolean => !PROGRESSION || level >= (DECK_LEVEL[deck] ?? 1)

export function decksBetween(from: number, to: number): DeckId[] {
  return (Object.entries(DECK_LEVEL) as [DeckId, number][]).filter(([, l]) => l > from && l <= to).map(([d]) => d)
}

export type AchievementId =
  | 'first-win' | 'two-suits' | 'four-suits' | 'no-undo' | 'no-hint' | 'three-stars' | 'lightning'
  | 'free-three' | 'all-revealed' | 'trance' | 'suited-ten' | 'daily-three' | 'daily-seven' | 'record'

export const ACHIEVEMENTS: Record<AchievementId, { readonly name: string; readonly text: string }> = {
  'first-win': { name: 'Primeira teia', text: 'Vencer uma partida' },
  'two-suits': { name: 'Dois naipes', text: 'Vencer com 2 naipes' },
  'four-suits': { name: 'Mestre aranha', text: 'Vencer com 4 naipes' },
  'no-undo': { name: 'Sem volta', text: 'Vencer sem desfazer' },
  'no-hint': { name: 'Por conta própria', text: 'Vencer sem dicas' },
  'three-stars': { name: 'Três estrelas', text: 'Ganhar as 3 estrelas numa partida' },
  lightning: { name: 'Relâmpago', text: 'Vencer em menos de 5 minutos' },
  'free-three': { name: 'Espaço de sobra', text: 'Liberar 3 colunas numa partida' },
  'all-revealed': { name: 'Nada escondido', text: 'Deixar todas as cartas à mostra' },
  trance: { name: 'Em transe', text: 'Chegar a ritmo 15' },
  'suited-ten': { name: 'Naipe em ordem', text: 'Juntar 10 cartas do mesmo naipe com 2 ou 4 naipes' },
  'daily-three': { name: 'Três dias', text: 'Vencer o desafio 3 dias seguidos' },
  'daily-seven': { name: 'Semana cheia', text: 'Vencer o desafio 7 dias seguidos' },
  record: { name: 'Novo recorde', text: 'Bater seu recorde de pontos' },
}

export interface WinFacts {
  readonly suits: SuitCount
  readonly time: number
  readonly moves: number
  readonly hints: number
  readonly undos: number
  readonly stars: number
  readonly record: boolean
  readonly dailyStreak: number | null
}

export function winAchievements(f: WinFacts): AchievementId[] {
  const list: AchievementId[] = ['first-win']
  if (f.suits === 2) list.push('two-suits')
  if (f.suits === 4) list.push('four-suits')
  if (f.undos === 0) list.push('no-undo')
  if (f.hints === 0) list.push('no-hint')
  if (f.stars === 3) list.push('three-stars')
  if (f.time < 5 * 60_000) list.push('lightning')
  if (f.record) list.push('record')
  if ((f.dailyStreak ?? 0) >= 3) list.push('daily-three')
  if ((f.dailyStreak ?? 0) >= 7) list.push('daily-seven')
  return list
}
