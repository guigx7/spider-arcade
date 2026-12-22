import type { SuitCount } from '../game/types.ts'
import { ACHIEVEMENT_IDS, achievementXp, isAchievement, type AchievementId } from './achievements.ts'
import { ARTIFACTS } from './arcade/artifacts.ts'
import { DECK_IDS, DIFFICULTY_IDS, MAIN_ROUNDS } from './arcade/balance.ts'
import { bossFor } from './arcade/run.ts'
import type { ArcadeDeckId, ArcadeRun, ArtifactId, BossId, DifficultyId } from './arcade/types.ts'
import { dateKey, isDateKey } from './daily.ts'
import { isBossAvatar, prizesBetween, type Prize } from './prizes.ts'
import { levelOf, starsFor, XP_ARCADE_ROUND, XP_DAILY, XP_RUN, XP_STAR, XP_WIN } from './progress.ts'

/**
 * A caderneta do jogador: recordes, experiência e conquistas somados a cada
 * partida. É tudo puro, e o navegador e o servidor usam esta mesma conta: o
 * jogo mostra o ganho na hora e o servidor confere refazendo.
 */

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

/* ---------- Partidas ---------- */

interface MatchBase {
  /** O mesmo id do jogo salvo: a mesma partida nunca conta duas vezes. */
  readonly id: string
  readonly at: number
  /** Dia e hora no relógio de quem jogou. */
  readonly day: string
  readonly hour: number
}
/** O que o servidor precisa para refazer a partida. */
export interface MatchLog { readonly seed: string; readonly actions: readonly unknown[]; readonly cursor: number }

export interface SolitaireMatch extends MatchBase {
  readonly kind: 'classic' | 'daily'
  readonly suits: SuitCount
  /** Dia do desafio. */
  readonly date?: string
  readonly result: GameResult
  readonly hints: number
  readonly undos: number
  readonly log: MatchLog
}

export interface ArcadeMatch extends MatchBase {
  readonly kind: 'arcade'
  readonly seed: string
  readonly deck: ArcadeDeckId
  readonly difficulty: DifficultyId
  readonly won: boolean
  readonly round: number
  readonly endless: boolean
  readonly score: number
  readonly roundsWon: number
  readonly sequences: number
  readonly bestSequence: number
  readonly bestCascade: number
  readonly time: number
  readonly build: readonly ArtifactId[]
}
export type Match = SolitaireMatch | ArcadeMatch

export function arcadeMatch(run: ArcadeRun, now: Date): ArcadeMatch {
  return {
    // No infinito a corrida já foi registrada na vitória: esta é a continuação, com id próprio.
    kind: 'arcade', id: run.endless ? `${run.id}+` : run.id, at: now.getTime(), day: dateKey(now), hour: now.getHours(),
    seed: run.seed, deck: run.deck, difficulty: run.difficulty, won: run.victory, round: run.round, endless: run.endless,
    score: Math.round(run.totalScore), roundsWon: run.stats.roundsWon, sequences: run.stats.sequences,
    bestSequence: Math.round(run.stats.bestSequence), bestCascade: run.stats.bestCascade, time: Math.round(run.stats.playMs),
    build: run.artifacts.map((a) => a.id),
  }
}

/** Uma linha das "Últimas partidas". */
export interface RecentMatch {
  readonly id: string
  readonly kind: Match['kind']
  readonly at: number
  readonly won: boolean
  readonly score: number
  readonly time: number
  readonly moves: number
  readonly xp: number
  /** Sequências fechadas, no Clássico e no desafio. */
  readonly runs: number
  readonly suits: SuitCount | 0
  readonly date: string | null
  readonly deck: ArcadeDeckId | null
  readonly round: number
}
const RECENT_SIZE = 12
/** Treze semanas de calendário, com folga. */
const ACTIVITY_DAYS = 100

export interface Ledger {
  readonly stats: StatsData
  readonly xp: number
  /** Conquista e quando foi ganha (0: antes de guardarmos a data). */
  readonly achievements: Readonly<Partial<Record<AchievementId, number>>>
  /** Partidas por dia. */
  readonly activity: Readonly<Record<string, number>>
  /** Chefes já vencidos: cada um dá o seu retrato. */
  readonly bosses: readonly BossId[]
  readonly recent: readonly RecentMatch[]
  readonly best: { readonly rhythm: number; readonly fourSuitRuns: number }
  /** Tempo e sequências fora do Clássico, que os recordes de cima não somam. */
  readonly extra: { readonly dailyTime: number; readonly dailyRuns: number; readonly arcadeTime: number; readonly arcadeRuns: number }
}

export const emptyLedger = (): Ledger => ({
  stats: emptyStats(), xp: 0, achievements: {}, activity: {}, bosses: [], recent: [],
  best: { rhythm: 0, fourSuitRuns: 0 }, extra: { dailyTime: 0, dailyRuns: 0, arcadeTime: 0, arcadeRuns: 0 },
})

/* ---------- Contas ---------- */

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

function addDaily(daily: StatsData['daily'], date: string, suits: SuitCount, result: GameResult): { daily: StatsData['daily']; records: Records } {
  const old = daily[date]
  const best = !old || betterDaily(result, old)
  const oldWin = old?.won ? old : null
  return {
    daily: { ...daily, [date]: { ...(best ? result : old), suits, attempts: (old?.attempts ?? 0) + 1 } },
    records: {
      score: result.won && (!oldWin || result.score > oldWin.score),
      time: result.won && (!oldWin || result.time < oldWin.time),
      moves: result.won && (!oldWin || result.moves < oldWin.moves),
      previousBest: oldWin?.score ?? null,
    },
  }
}

function addArcade(stats: StatsData, m: ArcadeMatch): StatsData {
  const add = (a: ArcadeStats): ArcadeStats => ({
    played: a.played + (m.endless ? 0 : 1), cleared: a.cleared + (m.won && !m.endless ? 1 : 0),
    bestRound: Math.max(a.bestRound, m.round), bestScore: Math.max(a.bestScore, m.score),
    bestSequence: Math.max(a.bestSequence, m.bestSequence), bestCascade: Math.max(a.bestCascade, m.bestCascade),
    bestEndless: Math.max(a.bestEndless, m.endless ? m.round - MAIN_ROUNDS : 0),
  })
  const key = arcadeKey(m.deck, m.difficulty)
  const record: RunRecord = { seed: m.seed, deck: m.deck, difficulty: m.difficulty, won: m.won, round: m.round, score: m.score, build: m.build, at: m.at }
  return {
    ...stats, arcade: add(stats.arcade), arcadeBy: { ...stats.arcadeBy, [key]: add(stats.arcadeBy[key] ?? EMPTY_ARCADE) },
    arcadeLog: [record, ...stats.arcadeLog].slice(0, HISTORY_SIZE),
  }
}

/** Dias vencidos em sequência até hoje (hoje ainda em aberto não quebra). */
export function dailyStreak(daily: StatsData['daily'], today: Date, keyOf: (d: Date) => string = dateKey): number {
  const day = new Date(today)
  if (!daily[keyOf(day)]?.won) day.setDate(day.getDate() - 1)
  let streak = 0
  while (daily[keyOf(day)]?.won) {
    streak++
    day.setDate(day.getDate() - 1)
  }
  return streak
}

/** A maior sequência de dias vencidos que já houve. */
export function bestDailyStreak(daily: StatsData['daily']): number {
  let best = 0
  let run = 0
  let last = 0
  for (const key of Object.keys(daily).filter((k) => daily[k]?.won).toSorted()) {
    const day = Math.round(Date.parse(`${key}T00:00:00Z`) / 86_400_000)
    run = day === last + 1 ? run + 1 : 1
    last = day
    best = Math.max(best, run)
  }
  return best
}

export interface Totals { readonly played: number; readonly won: number; readonly runs: number; readonly time: number }
export function totalsOf({ stats, extra }: Pick<Ledger, 'stats' | 'extra'>): Totals {
  const classic = Object.values(stats.classic)
  const daily = Object.values(stats.daily)
  const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
  return {
    played: sum(classic.map((c) => c.played)) + sum(daily.map((d) => d.attempts)) + stats.arcade.played,
    won: sum(classic.map((c) => c.won)) + daily.filter((d) => d.won).length + stats.arcade.cleared,
    runs: sum(classic.map((c) => c.runs)) + extra.dailyRuns + extra.arcadeRuns,
    time: sum(classic.map((c) => c.time)) + extra.dailyTime + extra.arcadeTime,
  }
}

/** Chefes derrubados numa corrida, só pela seed e pelas rodadas vencidas. */
export function bossesBeaten(m: Pick<ArcadeMatch, 'seed' | 'roundsWon'>): BossId[] {
  const list = new Set<BossId>()
  for (let i = 3; i <= m.roundsWon; i += 3) {
    const boss = bossFor(m, i)
    if (boss) list.add(boss)
  }
  return [...list]
}

/* ---------- Conquistas ---------- */

/** Só o jogo aberto sabe destas: o navegador avisa. As outras saem da própria partida. */
export const CLAIMABLE: readonly AchievementId[] = [
  'free-three', 'all-revealed', 'suited-ten', 'trance', 'pouch-full', 'cascade', 'comeback', 'two-devices', 'boss-first', 'king-down',
]

/** Junta conquistas novas, com a experiência delas; a Rainha vem sozinha quando todas as outras estão ganhas. */
export function grant(ledger: Ledger, ids: readonly AchievementId[], at: number): { ledger: Ledger; fresh: AchievementId[] } {
  const fresh = [...new Set(ids)].filter((id) => !(id in ledger.achievements))
  const has = (id: AchievementId) => id in ledger.achievements || fresh.includes(id)
  if (fresh.length > 0 && !has('queen') && ACHIEVEMENT_IDS.every((id) => id === 'queen' || has(id))) fresh.push('queen')
  if (fresh.length === 0) return { ledger, fresh }
  return {
    fresh,
    ledger: {
      ...ledger,
      xp: ledger.xp + fresh.reduce((sum, id) => sum + achievementXp(id), 0),
      achievements: { ...ledger.achievements, ...Object.fromEntries(fresh.map((id) => [id, at])) },
    },
  }
}

export interface AwardLine { readonly label: string; readonly xp: number }
/** O que uma partida rendeu: a tela de fim anima de `before` até `after`. */
export interface Award {
  readonly gained: number
  readonly before: number
  readonly after: number
  readonly lines: readonly AwardLine[]
  readonly achievements: readonly AchievementId[]
  readonly prizes: readonly Prize[]
}

export interface Applied { readonly ledger: Ledger; readonly records: Records; readonly award: Award }

const NO_RECORDS: Records = { score: false, time: false, moves: false, previousBest: null }

/** Rodadas que ainda não pagaram: no infinito, as nove primeiras já contaram na vitória. */
const newRounds = (m: ArcadeMatch) => Math.max(0, m.roundsWon - (m.endless ? MAIN_ROUNDS : 0))

function xpLines(m: Match, firstDaily: boolean): AwardLine[] {
  if (m.kind === 'arcade') {
    const rounds = newRounds(m)
    return rounds > 0 ? [{ label: rounds === 1 ? '1 rodada vencida' : `${rounds} rodadas vencidas`, xp: rounds * XP_ARCADE_ROUND }] : []
  }
  const { result, suits } = m
  if (!result.won) return result.runs > 0 ? [{ label: result.runs === 1 ? '1 sequência completa' : `${result.runs} sequências completas`, xp: result.runs * XP_RUN }] : []
  const stars = starsFor(suits, result.time, result.moves).filter((s) => s.earned).length
  return [
    { label: `Vitória com ${suits === 1 ? '1 naipe' : `${suits} naipes`}`, xp: XP_WIN[suits] },
    { label: ['', 'Uma estrela', 'Duas estrelas', 'Três estrelas'][stars] ?? '', xp: stars * XP_STAR },
    ...(m.kind === 'daily' && firstDaily ? [{ label: 'Desafio do dia', xp: XP_DAILY }] : []),
  ]
}

/** Soma uma partida encerrada à caderneta. */
export function applyMatch(before: Ledger, m: Match): Applied {
  let stats = before.stats
  let records = NO_RECORDS
  let { extra, best } = before
  const earned: AchievementId[] = []
  let firstDaily = false

  if (m.kind === 'arcade') {
    stats = addArcade(stats, m)
    if (!m.endless) extra = { ...extra, arcadeTime: extra.arcadeTime + m.time, arcadeRuns: extra.arcadeRuns + m.sequences }
    earned.push('arcade-first')
    const beaten = bossesBeaten(m)
    if (beaten.length > 0) earned.push('boss-first')
    if (beaten.includes('cursed-king')) earned.push('king-down')
    if (m.bestCascade >= 3) earned.push('cascade')
  } else {
    const { suits, result } = m
    if (m.kind === 'daily') {
      const date = m.date ?? m.day
      firstDaily = result.won && !stats.daily[date]?.won
      const added = addDaily(stats.daily, date, suits, result)
      stats = { ...stats, daily: added.daily }
      records = added.records
      extra = { ...extra, dailyTime: extra.dailyTime + result.time, dailyRuns: extra.dailyRuns + result.runs }
    } else {
      const added = addClassic(stats.classic[suits], result)
      stats = { ...stats, classic: { ...stats.classic, [suits]: added.next } }
      records = added.records
    }
    if (suits === 4) best = { ...best, fourSuitRuns: Math.max(best.fourSuitRuns, result.runs) }
    if (result.won) {
      earned.push('first-win')
      if (suits === 2) earned.push('two-suits')
      if (suits === 4) earned.push('four-suits')
      if (m.undos === 0) earned.push('no-undo')
      if (m.hints === 0) earned.push('no-hint')
      if (starsFor(suits, result.time, result.moves).every((s) => s.earned)) earned.push('three-stars')
      if (result.time < 5 * 60_000) earned.push('lightning')
      if (records.score && records.previousBest !== null) earned.push('record')
      if (m.hour < 5) earned.push('night-owl')
    }
  }
  const streak = bestDailyStreak(stats.daily)
  if (streak >= 3) earned.push('daily-three')
  if (streak >= 7) earned.push('daily-seven')

  const lines = xpLines(m, firstDaily)
  const base = lines.reduce((sum, l) => sum + l.xp, 0)
  const bosses = m.kind === 'arcade' ? [...new Set([...before.bosses, ...bossesBeaten(m)])] : before.bosses
  const summed: Ledger = {
    ...before, stats, extra, best, bosses, xp: before.xp + base,
    activity: prune({ ...before.activity, [m.day]: (before.activity[m.day] ?? 0) + 1 }),
  }
  if (totalsOf(summed).won >= 100) earned.push('hundred')
  const { ledger, fresh } = grant(summed, earned, m.at)
  const gained = ledger.xp - before.xp
  const recent: RecentMatch = m.kind === 'arcade'
    ? { id: m.id, kind: m.kind, at: m.at, won: m.won, score: m.score, time: m.time, moves: 0, xp: gained, runs: m.sequences, suits: 0, date: null, deck: m.deck, round: m.round }
    : { id: m.id, kind: m.kind, at: m.at, won: m.result.won, score: m.result.score, time: m.result.time, moves: m.result.moves, xp: gained, runs: m.result.runs, suits: m.suits, date: m.date ?? null, deck: null, round: 0 }
  return {
    records,
    ledger: { ...ledger, recent: sortRecent([recent, ...ledger.recent]) },
    award: {
      gained, before: before.xp, after: ledger.xp, lines, achievements: fresh,
      prizes: prizesBetween(levelOf(before.xp).level, levelOf(ledger.xp).level),
    },
  }
}

const sortRecent = (list: readonly RecentMatch[]): RecentMatch[] => list.toSorted((a, b) => b.at - a.at).slice(0, RECENT_SIZE)
const prune = (activity: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(activity).toSorted(([a], [b]) => (a < b ? 1 : -1)).slice(0, ACTIVITY_DAYS))

/* ---------- Juntar duas cadernetas ---------- */

const most = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.max(a, b))
const least = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b))

function mergeTier(a: DifficultyStats, b: DifficultyStats): DifficultyStats {
  const fastest = b.bestTime !== null && (a.bestTime === null || b.bestTime < a.bestTime) ? b : a
  return {
    played: a.played + b.played, won: a.won + b.won, streak: Math.max(a.streak, b.streak), bestStreak: Math.max(a.bestStreak, b.bestStreak),
    runs: a.runs + b.runs, time: a.time + b.time, bestScore: most(a.bestScore, b.bestScore), bestTime: least(a.bestTime, b.bestTime),
    fewestMoves: least(a.fewestMoves, b.fewestMoves), splits: fastest.splits,
  }
}
function mergeArcade(a: ArcadeStats, b: ArcadeStats): ArcadeStats {
  return {
    played: a.played + b.played, cleared: a.cleared + b.cleared, bestRound: Math.max(a.bestRound, b.bestRound), bestScore: Math.max(a.bestScore, b.bestScore),
    bestSequence: Math.max(a.bestSequence, b.bestSequence), bestCascade: Math.max(a.bestCascade, b.bestCascade), bestEndless: Math.max(a.bestEndless, b.bestEndless),
  }
}
const mergeMaps = <T,>(a: Readonly<Record<string, T>>, b: Readonly<Record<string, T>>, join: (x: T, y: T) => T): Record<string, T> => {
  const out: Record<string, T> = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = out[k] === undefined ? v : join(out[k], v)
  return out
}

/** Leva o progresso de um aparelho sem conta para a conta. Conquista repetida não paga duas vezes. */
export function mergeLedgers(a: Ledger, b: Ledger): Ledger {
  const repeated = ACHIEVEMENT_IDS.filter((id) => id in a.achievements && id in b.achievements)
  const merged: Ledger = {
    stats: {
      classic: { 1: mergeTier(a.stats.classic[1], b.stats.classic[1]), 2: mergeTier(a.stats.classic[2], b.stats.classic[2]), 4: mergeTier(a.stats.classic[4], b.stats.classic[4]) },
      daily: mergeMaps(a.stats.daily, b.stats.daily, (x, y) => ({ ...(betterDaily(y, x) ? y : x), attempts: x.attempts + y.attempts })),
      arcade: mergeArcade(a.stats.arcade, b.stats.arcade),
      arcadeBy: mergeMaps(a.stats.arcadeBy, b.stats.arcadeBy, mergeArcade),
      arcadeLog: [...a.stats.arcadeLog, ...b.stats.arcadeLog].toSorted((x, y) => y.at - x.at).slice(0, HISTORY_SIZE),
    },
    xp: a.xp + b.xp - repeated.reduce((sum, id) => sum + achievementXp(id), 0),
    achievements: mergeMaps(a.achievements as Record<string, number>, b.achievements as Record<string, number>, Math.min) as Ledger['achievements'],
    activity: prune(mergeMaps(a.activity, b.activity, (x, y) => x + y)),
    bosses: [...new Set([...a.bosses, ...b.bosses])],
    recent: sortRecent([...a.recent, ...b.recent.filter((r) => !a.recent.some((x) => x.id === r.id))]),
    best: { rhythm: Math.max(a.best.rhythm, b.best.rhythm), fourSuitRuns: Math.max(a.best.fourSuitRuns, b.best.fourSuitRuns) },
    extra: {
      dailyTime: a.extra.dailyTime + b.extra.dailyTime, dailyRuns: a.extra.dailyRuns + b.extra.dailyRuns,
      arcadeTime: a.extra.arcadeTime + b.extra.arcadeTime, arcadeRuns: a.extra.arcadeRuns + b.extra.arcadeRuns,
    },
  }
  // Com as duas juntas, pode faltar só a Rainha.
  const complete = !('queen' in merged.achievements) && ACHIEVEMENT_IDS.every((id) => id === 'queen' || id in merged.achievements)
  return complete ? grant(merged, ['queen'], Date.now()).ledger : merged
}

/** O máximo de experiência que estes números permitem: trava de um progresso trazido de fora. */
export function xpCeiling({ stats, achievements, extra }: Ledger): number {
  const classic = ([1, 2, 4] as const).reduce((sum, s) => sum + stats.classic[s].won * (XP_WIN[s] + 3 * XP_STAR) + stats.classic[s].runs * XP_RUN, 0)
  const daily = Object.values(stats.daily).reduce((sum, d) => sum + (d.won ? XP_DAILY : 0) + d.attempts * (XP_WIN[d.suits] + 3 * XP_STAR), 0) + extra.dailyRuns * XP_RUN
  const arcade = stats.arcade.played * Math.max(0, stats.arcade.bestRound) * XP_ARCADE_ROUND
  return Math.min(1_000_000, classic + daily + arcade) + ACHIEVEMENT_IDS.reduce((sum, id) => sum + (id in achievements ? achievementXp(id) : 0), 0)
}

/* ---------- Leitura tolerante ---------- */

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e13

/** Copia só os campos conhecidos e com o tipo certo. */
function merge<T extends object>(base: T, raw: unknown): T {
  if (!isRecord(raw)) return base
  return Object.fromEntries(Object.entries(base).map(([k, v]) => [k, isCount(raw[k]) ? raw[k] : v])) as T
}

const isDaily = (v: unknown): v is DailyResult =>
  isRecord(v) && typeof v['won'] === 'boolean' && ['score', 'time', 'moves', 'runs', 'attempts'].every((k) => isCount(v[k])) && [1, 2, 4].includes(v['suits'] as number)
const isRunRecord = (v: unknown): v is RunRecord =>
  isRecord(v) && typeof v['seed'] === 'string' && v['seed'].length < 80 && typeof v['won'] === 'boolean' && DECK_IDS.includes(v['deck'] as ArcadeDeckId)
  && DIFFICULTY_IDS.includes(v['difficulty'] as DifficultyId) && ['round', 'score', 'at'].every((k) => isCount(v[k]))
  && Array.isArray(v['build']) && v['build'].length < 20 && v['build'].every((id) => typeof id === 'string' && Object.hasOwn(ARTIFACTS, id))
const isSplits = (v: unknown): v is number[] => Array.isArray(v) && v.length === 8 && v.every(isCount)
const tier = (raw: unknown): DifficultyStats => ({ ...merge(EMPTY, raw), splits: isRecord(raw) && isSplits(raw['splits']) ? raw['splits'] : null })

export function readStats(raw: unknown): StatsData {
  if (!isRecord(raw)) return emptyStats()
  const c = isRecord(raw['classic']) ? raw['classic'] : {}
  const by = isRecord(raw['arcadeBy']) ? raw['arcadeBy'] : {}
  // As chaves antigas (easy, normal, hard) eram do Arcade de antes: só o total sobrevive.
  const keys = DECK_IDS.flatMap((deck) => DIFFICULTY_IDS.map((d) => arcadeKey(deck, d)))
  const log = Array.isArray(raw['arcadeLog']) ? raw['arcadeLog'].filter(isRunRecord).slice(0, HISTORY_SIZE) : []
  const daily = isRecord(raw['daily']) ? Object.entries(raw['daily']).filter((e): e is [string, DailyResult] => isDateKey(e[0]) && isDaily(e[1])) : []
  return {
    classic: { 1: tier(c['1']), 2: tier(c['2']), 4: tier(c['4']) },
    daily: Object.fromEntries(daily.slice(-3000)),
    arcade: merge(EMPTY_ARCADE, raw['arcade']),
    arcadeBy: Object.fromEntries(keys.filter((k) => isRecord(by[k])).map((k) => [k, merge(EMPTY_ARCADE, by[k])])),
    arcadeLog: log,
  }
}

const isRecent = (v: unknown): v is RecentMatch =>
  isRecord(v) && typeof v['id'] === 'string' && v['id'].length < 80 && ['classic', 'daily', 'arcade'].includes(v['kind'] as string) && typeof v['won'] === 'boolean'
  && ['at', 'score', 'time', 'moves', 'xp', 'runs', 'suits', 'round'].every((k) => isCount(v[k]))
  && (v['date'] === null || (typeof v['date'] === 'string' && isDateKey(v['date']))) && (v['deck'] === null || DECK_IDS.includes(v['deck'] as ArcadeDeckId))

/** Lê o progresso guardado, sem as estatísticas. Aceita o formato antigo, de quando nada disso aparecia. */
export function readProgress(raw: unknown, stats: StatsData): Omit<Ledger, 'stats'> {
  const base = emptyLedger()
  if (!isRecord(raw)) return { ...base, activity: activityFrom(stats) }
  const old = Array.isArray(raw['achievements'])
  const held = old ? (raw['achievements'] as unknown[]).filter(isAchievement).map((id) => [id, 0] as const)
    : isRecord(raw['achievements']) ? Object.entries(raw['achievements']).filter((e): e is [AchievementId, number] => isAchievement(e[0]) && isCount(e[1])) : []
  const xp = isCount(raw['xp']) ? Math.floor(raw['xp']) : 0
  return {
    // Antes, conquista não dava experiência: quem já tinha recebe agora.
    xp: old ? xp + held.reduce((sum, [id]) => sum + achievementXp(id), 0) : xp,
    achievements: Object.fromEntries(held),
    activity: old ? activityFrom(stats) : prune(isRecord(raw['activity']) ? Object.fromEntries(Object.entries(raw['activity']).filter((e): e is [string, number] => isDateKey(e[0]) && isCount(e[1]))) : {}),
    bosses: Array.isArray(raw['bosses']) ? [...new Set(raw['bosses'].filter(isBossAvatar))] : [],
    recent: Array.isArray(raw['recent']) ? sortRecent(raw['recent'].filter(isRecent)) : [],
    best: merge(base.best, raw['best']),
    extra: merge(base.extra, raw['extra']),
  }
}
/** O calendário começa com os dias do desafio, que já tinham data. */
const activityFrom = (stats: StatsData) => prune(Object.fromEntries(Object.entries(stats.daily).map(([day, d]) => [day, d.attempts])))

export function readLedger(raw: unknown): Ledger {
  const source = isRecord(raw) ? raw : {}
  const stats = readStats(source['stats'])
  return { stats, ...readProgress(raw, stats) }
}

/** Ritmo mais alto já alcançado, para a barra de "Em transe". */
export const withRhythm = (ledger: Ledger, rhythm: number): Ledger =>
  (rhythm > ledger.best.rhythm ? { ...ledger, best: { ...ledger.best, rhythm } } : ledger)
