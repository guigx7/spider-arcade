import { create } from 'zustand'
import type { SuitCount } from '../game/types.ts'
import { MAX_STAKE, TOTAL_ROUNDS } from '../modes/arcade/catalog.ts'
import type { ArcadeDifficulty, ArcadeRun } from '../modes/arcade/types.ts'
import { isRecord, load, save } from '../services/storage.ts'

export interface DifficultyStats {
  readonly played: number
  readonly won: number
  readonly streak: number
  readonly bestStreak: number
  readonly runs: number
  readonly time: number
  readonly bestScore: number | null
  readonly bestTime: number | null
  readonly fewestMoves: number | null
  /** Quando cada sequência fechou na vitória mais rápida: o fantasma. */
  readonly splits: readonly number[] | null
}

export interface GameResult {
  readonly won: boolean
  readonly score: number
  readonly time: number
  readonly moves: number
  readonly runs: number
  readonly splits?: readonly number[]
}

export interface DailyResult extends GameResult { readonly suits: SuitCount; readonly attempts: number }

export interface ArcadeStats {
  readonly played: number
  readonly cleared: number
  readonly bestRound: number
  readonly bestScore: number
  readonly bestCombo: number
}

export interface StatsData {
  readonly classic: Record<SuitCount, DifficultyStats>
  readonly daily: Readonly<Record<string, DailyResult>>
  readonly arcade: ArcadeStats
  /** O mesmo, separado por dificuldade. O total acima soma todas. */
  readonly arcadeBy: Record<ArcadeDifficulty, ArcadeStats>
  /** Maior aposta liberada no Difícil. */
  readonly stake: number
}

export interface Records { readonly score: boolean; readonly time: boolean; readonly moves: boolean; readonly previousBest: number | null }

const EMPTY: DifficultyStats = {
  played: 0, won: 0, streak: 0, bestStreak: 0, runs: 0, time: 0, bestScore: null, bestTime: null, fewestMoves: null, splits: null,
}
const EMPTY_ARCADE: ArcadeStats = { played: 0, cleared: 0, bestRound: 0, bestScore: 0, bestCombo: 0 }
export const emptyStats = (): StatsData => ({
  classic: { 1: EMPTY, 2: EMPTY, 4: EMPTY }, daily: {}, arcade: EMPTY_ARCADE,
  arcadeBy: { easy: EMPTY_ARCADE, normal: EMPTY_ARCADE, hard: EMPTY_ARCADE }, stake: 0,
})

/** Copia só os campos conhecidos e com o tipo certo. */
function merge<T extends object>(base: T, raw: unknown): T {
  if (!isRecord(raw)) return base
  return Object.fromEntries(Object.entries(base).map(([k, v]) => {
    const r = raw[k]
    const ok = typeof r === 'number' && Number.isFinite(r) && r >= 0
    return [k, ok ? r : v]
  })) as T
}

const isDaily = (v: unknown): v is DailyResult =>
  isRecord(v) && typeof v['won'] === 'boolean' && ['score', 'time', 'moves', 'runs', 'suits', 'attempts'].every((k) => typeof v[k] === 'number')

const isSplits = (v: unknown): v is number[] => Array.isArray(v) && v.length === 8 && v.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
const tier = (raw: unknown): DifficultyStats => ({ ...merge(EMPTY, raw), splits: isRecord(raw) && isSplits(raw['splits']) ? raw['splits'] : null })

function restore(): StatsData {
  const raw = load('stats')
  if (!isRecord(raw)) return emptyStats()
  const c = isRecord(raw['classic']) ? raw['classic'] : {}
  const by = isRecord(raw['arcadeBy']) ? raw['arcadeBy'] : {}
  const daily = isRecord(raw['daily']) ? Object.entries(raw['daily']).filter((e): e is [string, DailyResult] => isDaily(e[1])) : []
  return {
    classic: { 1: tier(c['1']), 2: tier(c['2']), 4: tier(c['4']) },
    daily: Object.fromEntries(daily),
    arcade: merge(EMPTY_ARCADE, raw['arcade']),
    // Recordes de antes das dificuldades contam como Normal.
    arcadeBy: {
      easy: merge(EMPTY_ARCADE, by['easy']),
      normal: merge(EMPTY_ARCADE, isRecord(raw['arcadeBy']) ? by['normal'] : raw['arcade']),
      hard: merge(EMPTY_ARCADE, by['hard']),
    },
    stake: typeof raw['stake'] === 'number' && Number.isInteger(raw['stake']) ? Math.max(0, Math.min(MAX_STAKE, raw['stake'])) : 0,
  }
}

const lower = (a: number | null, b: number) => (a === null ? b : Math.min(a, b))

export function addClassic(s: DifficultyStats, r: GameResult): { next: DifficultyStats; records: Records } {
  const records: Records = {
    score: r.won && (s.bestScore === null || r.score > s.bestScore),
    time: r.won && (s.bestTime === null || r.time < s.bestTime),
    moves: r.won && (s.fewestMoves === null || r.moves < s.fewestMoves),
    previousBest: s.bestScore,
  }
  const streak = r.won ? s.streak + 1 : 0
  return {
    records,
    next: {
      played: s.played + 1, won: s.won + (r.won ? 1 : 0), streak, bestStreak: Math.max(s.bestStreak, streak),
      runs: s.runs + r.runs, time: s.time + r.time,
      // Recordes só valem em vitória: desistir cedo não pode ser "o melhor tempo".
      bestScore: r.won ? Math.max(s.bestScore ?? 0, r.score) : s.bestScore,
      bestTime: r.won ? lower(s.bestTime, r.time) : s.bestTime,
      fewestMoves: r.won ? lower(s.fewestMoves, r.moves) : s.fewestMoves,
      splits: records.time && r.splits?.length === 8 ? r.splits : s.splits,
    },
  }
}

/** Dia guarda a melhor tentativa: vitória vence derrota, depois pontos, depois tempo. */
export function betterDaily(a: GameResult, b: GameResult): boolean {
  if (a.won !== b.won) return a.won
  if (a.score !== b.score) return a.score > b.score
  return a.time < b.time
}

interface StatsStore extends StatsData {
  recordClassic(suits: SuitCount, result: GameResult): Records
  recordDaily(date: string, suits: SuitCount, result: GameResult): Records
  recordArcade(run: ArcadeRun): { best: boolean; previousBest: number; unlocked: number | null }
  clear(): void
}

export const useStats = create<StatsStore>()((set, get) => ({
  ...restore(),
  recordClassic(suits, result) {
    const { next, records } = addClassic(get().classic[suits], result)
    set((s) => ({ classic: { ...s.classic, [suits]: next } }))
    return records
  },
  recordDaily(date, suits, result) {
    const old = get().daily[date]
    const best = !old || betterDaily(result, old)
    set((s) => ({
      daily: { ...s.daily, [date]: { ...(best ? result : old), suits, attempts: (old?.attempts ?? 0) + 1 } },
    }))
    const oldWin = old?.won ? old : null
    return {
      score: result.won && (!oldWin || result.score > oldWin.score),
      time: result.won && (!oldWin || result.time < oldWin.time),
      moves: result.won && (!oldWin || result.moves < oldWin.moves),
      previousBest: oldWin?.score ?? null,
    }
  },
  recordArcade(run) {
    const add = (a: ArcadeStats): ArcadeStats => ({
      played: a.played + 1, cleared: a.cleared + (run.phase === 'cleared' ? 1 : 0),
      bestRound: Math.max(a.bestRound, Math.min(run.round, TOTAL_ROUNDS)),
      bestScore: Math.max(a.bestScore, run.totalScore), bestCombo: Math.max(a.bestCombo, run.bestCombo),
    })
    const { arcade, arcadeBy, stake } = get()
    const tier = arcadeBy[run.difficulty]
    // Vencer o Difícil na maior aposta liberada abre a próxima.
    const opens = run.phase === 'cleared' && run.difficulty === 'hard' && run.stake === stake && stake < MAX_STAKE
    set({ arcade: add(arcade), arcadeBy: { ...arcadeBy, [run.difficulty]: add(tier) }, stake: opens ? stake + 1 : stake })
    return { best: run.totalScore > tier.bestScore, previousBest: tier.bestScore, unlocked: opens ? stake + 1 : null }
  },
  clear: () => { set(emptyStats()) },
}))

useStats.subscribe(({ classic, daily, arcade, arcadeBy, stake }) => { save('stats', { classic, daily, arcade, arcadeBy, stake }) })

/** Dias vencidos em sequência até hoje (hoje ainda em aberto não quebra). */
export function dailyStreak(daily: StatsData['daily'], today: Date, keyOf: (d: Date) => string): number {
  const day = new Date(today)
  if (!daily[keyOf(day)]?.won) day.setDate(day.getDate() - 1)
  let streak = 0
  while (daily[keyOf(day)]?.won) {
    streak++
    day.setDate(day.getDate() - 1)
  }
  return streak
}
