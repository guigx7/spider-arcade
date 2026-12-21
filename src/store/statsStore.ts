import { create } from 'zustand'
import type { SuitCount } from '../game/types.ts'
import { DECK_IDS, DIFFICULTY_IDS } from '../modes/arcade/balance.ts'
import { ARTIFACTS } from '../modes/arcade/artifacts.ts'
import type { ArcadeDeckId, ArcadeRun, ArtifactId, DifficultyId } from '../modes/arcade/types.ts'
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
  /** Corridas com o chefe final derrotado. */
  readonly cleared: number
  readonly bestRound: number
  readonly bestScore: number
  readonly bestSequence: number
  readonly bestCascade: number
  /** Rodada mais alta no infinito, contada depois da nona. */
  readonly bestEndless: number
}

/** Uma corrida encerrada, para o histórico. */
export interface RunRecord {
  readonly seed: string
  readonly deck: ArcadeDeckId
  readonly difficulty: DifficultyId
  readonly won: boolean
  readonly round: number
  readonly score: number
  readonly build: readonly ArtifactId[]
  readonly at: number
}

export const arcadeKey = (deck: ArcadeDeckId, difficulty: DifficultyId): string => `${deck}:${difficulty}`
const HISTORY_SIZE = 20

export interface StatsData {
  readonly classic: Record<SuitCount, DifficultyStats>
  readonly daily: Readonly<Record<string, DailyResult>>
  readonly arcade: ArcadeStats
  /** O mesmo, por baralho e dificuldade (`arcadeKey`). O total acima soma todos. */
  readonly arcadeBy: Readonly<Record<string, ArcadeStats>>
  /** As últimas corridas, da mais recente para a mais antiga. */
  readonly arcadeLog: readonly RunRecord[]
}

export interface Records { readonly score: boolean; readonly time: boolean; readonly moves: boolean; readonly previousBest: number | null }

const EMPTY: DifficultyStats = {
  played: 0, won: 0, streak: 0, bestStreak: 0, runs: 0, time: 0, bestScore: null, bestTime: null, fewestMoves: null, splits: null,
}
export const EMPTY_ARCADE: ArcadeStats = { played: 0, cleared: 0, bestRound: 0, bestScore: 0, bestSequence: 0, bestCascade: 0, bestEndless: 0 }
export const emptyStats = (): StatsData => ({
  classic: { 1: EMPTY, 2: EMPTY, 4: EMPTY }, daily: {}, arcade: EMPTY_ARCADE, arcadeBy: {}, arcadeLog: [],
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

const isRunRecord = (v: unknown): v is RunRecord =>
  isRecord(v) && typeof v['seed'] === 'string' && typeof v['won'] === 'boolean' && DECK_IDS.includes(v['deck'] as ArcadeDeckId)
  && DIFFICULTY_IDS.includes(v['difficulty'] as DifficultyId) && ['round', 'score', 'at'].every((k) => typeof v[k] === 'number')
  && Array.isArray(v['build']) && v['build'].every((id) => typeof id === 'string' && id in ARTIFACTS)

const isSplits = (v: unknown): v is number[] => Array.isArray(v) && v.length === 8 && v.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
const tier = (raw: unknown): DifficultyStats => ({ ...merge(EMPTY, raw), splits: isRecord(raw) && isSplits(raw['splits']) ? raw['splits'] : null })

function restore(): StatsData {
  const raw = load('stats')
  if (!isRecord(raw)) return emptyStats()
  const c = isRecord(raw['classic']) ? raw['classic'] : {}
  const by = isRecord(raw['arcadeBy']) ? raw['arcadeBy'] : {}
  // As chaves antigas (easy, normal, hard) eram do Arcade de antes: só o total sobrevive.
  const keys = DECK_IDS.flatMap((deck) => DIFFICULTY_IDS.map((d) => arcadeKey(deck, d)))
  const log = Array.isArray(raw['arcadeLog']) ? raw['arcadeLog'].filter(isRunRecord).slice(0, HISTORY_SIZE) : []
  const daily = isRecord(raw['daily']) ? Object.entries(raw['daily']).filter((e): e is [string, DailyResult] => isDaily(e[1])) : []
  return {
    classic: { 1: tier(c['1']), 2: tier(c['2']), 4: tier(c['4']) },
    daily: Object.fromEntries(daily),
    arcade: merge(EMPTY_ARCADE, raw['arcade']),
    arcadeBy: Object.fromEntries(keys.filter((k) => isRecord(by[k])).map((k) => [k, merge(EMPTY_ARCADE, by[k])])),
    arcadeLog: log,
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
  /** Registra a corrida encerrada; devolve o recorde anterior no mesmo baralho e dificuldade. */
  recordArcade(run: ArcadeRun): { best: boolean; previousBest: number }
  /** Corrida de um Arcade antigo, descartada: conta só como jogada. */
  recordLegacyArcade(): void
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
    const won = run.victory
    const add = (a: ArcadeStats): ArcadeStats => ({
      played: a.played + 1, cleared: a.cleared + (won ? 1 : 0),
      bestRound: Math.max(a.bestRound, run.round), bestScore: Math.max(a.bestScore, run.totalScore),
      bestSequence: Math.max(a.bestSequence, run.stats.bestSequence), bestCascade: Math.max(a.bestCascade, run.stats.bestCascade),
      bestEndless: Math.max(a.bestEndless, run.endless ? run.round - 9 : 0),
    })
    const { arcade, arcadeBy, arcadeLog } = get()
    const key = arcadeKey(run.deck, run.difficulty)
    const tier = arcadeBy[key] ?? EMPTY_ARCADE
    const record: RunRecord = {
      seed: run.seed, deck: run.deck, difficulty: run.difficulty, won, round: run.round, score: run.totalScore,
      build: run.artifacts.map((a) => a.id), at: Date.now(),
    }
    set({ arcade: add(arcade), arcadeBy: { ...arcadeBy, [key]: add(tier) }, arcadeLog: [record, ...arcadeLog].slice(0, HISTORY_SIZE) })
    return { best: run.totalScore > tier.bestScore, previousBest: tier.bestScore }
  },
  recordLegacyArcade() {
    set((s) => ({ arcade: { ...s.arcade, played: s.arcade.played + 1 } }))
  },
  clear: () => { set(emptyStats()) },
}))

useStats.subscribe(({ classic, daily, arcade, arcadeBy, arcadeLog }) => { save('stats', { classic, daily, arcade, arcadeBy, arcadeLog }) })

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
