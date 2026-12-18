import { create } from 'zustand'
import { buildTimeline, currentPace, DUR, introTimeline, quickTimeline, setTimeline, type Timeline } from '../animation/timeline.ts'
import { canRedo, canUndo, createHistory, push, redo, undo } from '../game/history.ts'
import { randomSeed } from '../game/rng.ts'
import type { BaseSnapshot, CoreAction, CoreEvent, RuleError, SuitCount, TableState } from '../game/types.ts'
import { arcadeMode, undoLimit } from '../modes/arcade/mode.ts'
import { beginRound as beginRun, buy, canSkip, finishRound, leaveShop, reroll, roundConfig, sell, shift, skipRound as skipRun, startRun, tagFor } from '../modes/arcade/run.ts'
import type { ArcadeAction, ArcadeDifficulty, ArcadeEvent, ArcadeRun } from '../modes/arcade/types.ts'
import { classicMode, type ClassicConfig } from '../modes/classic.ts'
import { dailyConfig, dateKey } from '../modes/daily.ts'
import { emit } from '../services/bus.ts'
import { clearSession, loadRun, loadSession, saveRun, saveSession } from '../services/sessionStorage.ts'
import { useBoard } from './boardStore.ts'
import { tallyLength } from './tallyStore.ts'
import { BANNER_MS } from './bannerStore.ts'
import { arcadeSnapshotOf, snapshotOf, type Session, type SessionKind } from './session.ts'
import { dailyStreak, useStats, type GameResult, type Records } from './statsStore.ts'
import { readMoments } from '../game/moments.ts'
import { isStuck } from '../game/hints.ts'
import { starsFor, winAchievements, XP_ARCADE_ROUND, XP_STAR, XP_WIN, type Star } from '../modes/progress.ts'
import { useProgress, type Award } from './progressStore.ts'

export type Outcome =
  | { readonly kind: 'solitaire'; readonly result: GameResult; readonly records: Records; readonly stars: readonly Star[]; readonly award: Award; readonly dailyStreak: number | null }
  | { readonly kind: 'arcade'; readonly run: ArcadeRun; readonly roundScore: number; readonly best: boolean; readonly previousBest: number; readonly unlocked?: number | null; readonly stuck?: boolean }
  /** Partida clássica encerrada porque a mesa travou. */
  | { readonly kind: 'stuck'; readonly result: GameResult }

interface GameStore {
  readonly session: Session | null
  readonly elapsed: number
  readonly outcome: Outcome | null
  /** Quando a tela de resultado pode entrar, em ms após a última ação. */
  readonly outcomeDelay: number

  startClassic(suits: SuitCount, seed?: string): void
  startDaily(): void
  startArcade(seed?: string, difficulty?: ArcadeDifficulty, stake?: number): void
  /** Antes da rodada: jogar ou pular. */
  beginRound(): void
  skipRound(): void
  /** Retoma o save do modo; false se não houver nada aproveitável. */
  resume(kind: SessionKind): boolean
  restart(): void
  dispatch(action: ArcadeAction): RuleError | null
  undo(): boolean
  redo(): boolean
  countHint(): void
  tick(ms: number): void
  persist(): void
  /** Ações da loja entre rodadas. */
  shop(action: ShopAction): void
  giveUpRun(): void
  /** Encerra a partida de mesa travada: no Clássico conta derrota; no Arcade, perde a rodada. */
  endStuck(): void
  leave(): void
}

export type ShopAction =
  | { readonly t: 'buy'; readonly index: number }
  | { readonly t: 'sell'; readonly index: number }
  | { readonly t: 'shift'; readonly index: number; readonly by: -1 | 1 }
  | { readonly t: 'reroll' }
  | { readonly t: 'leave' }

const newMeta = () => ({ id: randomSeed(10), hints: 0, undos: 0, status: 'playing' as const })

function resultOf(session: Session, elapsed: number, won: boolean): GameResult {
  const s = snapshotOf(session)
  return { won, score: s.score, time: Math.round(elapsed), moves: s.moves, runs: s.table.completed.length, splits: session.splits ?? [] }
}

export const started = (session: Session): boolean => session.history.actions.length > 0

/** Ainda dá para desfazer: há jogada para voltar e, no Arcade, sobra desfazer. */
export const undoLeft = (session: Session): boolean =>
  canUndo<unknown, unknown>(session.history) && (session.kind !== 'arcade' || session.undos < undoLimit(session.run, session.config.boss))

/** Uma partida clássica trocada por outra conta como derrota, se chegou a ser jogada. */
function closeAbandonedClassic(): void {
  const saved = loadSession('classic')
  if (saved?.session.kind === 'classic' && started(saved.session)) {
    useStats.getState().recordClassic(saved.session.config.suits, resultOf(saved.session, saved.elapsed, false))
  }
}

/** Momentos, ritmo e fantasma do Clássico: só efeitos, nada disso entra no save. */
function readPlay(session: Session, before: TableState, after: TableState, events: readonly ArcadeEvent[], timeline: Timeline, elapsed: number): void {
  const reading = readMoments(before, after, events.filter((e): e is CoreEvent => e.type !== 'combo' && e.type !== 'tally' && e.type !== 'power' && e.type !== 'reward' && e.type !== 'objective'), session.config.suits)
  const board = useBoard.getState()
  const was = board.rhythm
  const rhythm = reading.good ? was + 1 : reading.broke ? 0 : was
  const frees = board.frees + reading.moments.filter((m) => m.kind === 'free').length
  board.patch({ rhythm, frees })
  const progress = useProgress.getState()
  if (reading.moments.some((m) => m.kind === 'all-revealed')) progress.unlock('all-revealed')
  if (frees >= 3) progress.unlock('free-three')
  if (rhythm >= 15) progress.unlock('trance')
  if (session.config.suits > 1 && reading.moments.some((m) => m.kind === 'suited' && m.length >= 10)) progress.unlock('suited-ten')
  const landing = timeline.fx.find((cue) => cue.event.type === 'flip')?.at ?? timeline.fx.find((cue) => cue.event.type === 'move')?.at ?? 0
  if (reading.moments.length > 0 || rhythm !== was) emit({ type: 'moments', moments: reading.moments, rhythm, was, at: landing + 120 })
  // Fantasma: compara com a vitória mais rápida na mesma dificuldade.
  if (session.kind === 'classic' && after.completed.length > before.completed.length) {
    const ghost = useStats.getState().classic[session.config.suits].splits
    const run = after.completed.length
    const mark = ghost?.[run - 1]
    if (mark !== undefined) {
      const complete = timeline.fx.find((cue) => cue.event.type === 'complete')?.at ?? 0
      emit({ type: 'ghost', run, diff: mark - elapsed, at: complete + (13 * (DUR.cheerStep + DUR.runStep) + DUR.run) * currentPace().scale + 500 })
    }
  }
}

export const useGame = create<GameStore>()((set, get) => {
  const open = (session: Session, elapsed: number, fresh: boolean) => {
    const timeline = introTimeline(snapshotOf(session).table, fresh, currentPace())
    setTimeline(timeline)
    useBoard.getState().reset()
    set({ session, elapsed, outcome: null, outcomeDelay: 0 })
    saveSession(session, elapsed)
    emit({ type: 'timeline', timeline, cause: 'intro' })
  }
  const solitaire = (config: ClassicConfig) => createHistory<BaseSnapshot, CoreAction>(classicMode.init(config))
  const openRound = (run: ArcadeRun) => {
    const config = roundConfig(run)
    open({ ...newMeta(), kind: 'arcade', run, config, history: createHistory(arcadeMode.init(config)) }, 0, true)
  }

  /** Aplica a ação no modo certo, sem misturar os tipos de cada um. */
  const advance = (session: Session, action: ArcadeAction):
    { session: Session; events: readonly ArcadeEvent[] } | { error: RuleError } => {
    if (session.kind === 'arcade') {
      const r = arcadeMode.apply(session.config, arcadeSnapshotOf(session), action)
      if (!r.ok) return { error: r.error }
      const status = arcadeMode.status(session.config, r.state)
      return { session: { ...session, history: push(session.history, action, r.state), status }, events: r.events }
    }
    if (action.t === 'power') return { error: 'not-available' }
    const r = classicMode.apply(session.config, snapshotOf(session), action)
    if (!r.ok) return { error: r.error }
    const status = classicMode.status(session.config, r.state)
    return { session: { ...session, history: push(session.history, action, r.state), status }, events: r.events }
  }

  const conclude = (session: Session, elapsed: number): Outcome => {
    const stats = useStats.getState()
    if (session.kind === 'arcade') {
      const won = session.status === 'won'
      const final = arcadeSnapshotOf(session)
      const run = finishRound(session.run, session.config, final, won)
      if (run.phase === 'shop') saveRun(run)
      else clearSession('arcade')
      const tally = run.phase === 'shop' ? { best: false, previousBest: stats.arcadeBy[run.difficulty].bestScore } : stats.recordArcade(run)
      if (won) useProgress.getState().award(XP_ARCADE_ROUND)
      return { kind: 'arcade', run, roundScore: final.score, ...tally }
    }
    const result = resultOf(session, elapsed, true)
    const records = session.kind === 'daily'
      ? stats.recordDaily(session.date, session.config.suits, result)
      : stats.recordClassic(session.config.suits, result)
    clearSession(session.kind)
    const { suits } = session.config
    const stars = starsFor(suits, result.time, result.moves)
    const earned = stars.filter((s) => s.earned).length
    const streak = session.kind === 'daily' ? dailyStreak(useStats.getState().daily, new Date(), dateKey) : null
    const award = useProgress.getState().award(XP_WIN[suits] + earned * XP_STAR, winAchievements({
      suits, time: result.time, moves: result.moves, hints: session.hints, undos: session.undos, stars: earned,
      record: records.score && records.previousBest !== null, dailyStreak: streak,
    }))
    return { kind: 'solitaire', result, records, stars, award, dailyStreak: streak }
  }

  const travel = (cause: 'undo' | 'redo'): boolean => {
    const { session, elapsed } = get()
    if (!session || session.status !== 'playing') return false
    if (cause === 'undo' && session.kind === 'arcade' && session.undos >= undoLimit(session.run, session.config.boss)) return false
    const can = cause === 'undo' ? canUndo<unknown, unknown>(session.history) : canRedo<unknown, unknown>(session.history)
    if (!can) return false
    const step = cause === 'undo' ? undo : redo
    const undos = session.undos + (cause === 'undo' ? 1 : 0)
    const moved: Session = session.kind === 'arcade'
      ? { ...session, undos, history: step(session.history) }
      : { ...session, undos, history: step(session.history) }
    const next: Session = { ...moved, splits: (session.splits ?? []).slice(0, snapshotOf(moved).table.completed.length) }
    const timeline = quickTimeline(currentPace())
    setTimeline(timeline)
    useBoard.getState().patch({ selection: null, hint: null, hintStep: 0, targeting: null, ...(cause === 'undo' ? { rhythm: 0 } : {}) })
    set({ session: next })
    saveSession(next, elapsed)
    emit({ type: 'timeline', timeline, cause })
    return true
  }

  return {
    session: null,
    elapsed: 0,
    outcome: null,
    outcomeDelay: 0,

    startClassic(suits, seed = randomSeed()) {
      closeAbandonedClassic()
      const config = { suits, seed }
      open({ ...newMeta(), kind: 'classic', config, history: solitaire(config) }, 0, true)
    },
    startDaily() {
      const date = dateKey()
      const config = dailyConfig(date)
      open({ ...newMeta(), kind: 'daily', date, config, history: solitaire(config) }, 0, true)
    },
    startArcade(seed = randomSeed(), difficulty = 'normal', stake = 0) { openRound(startRun(seed, difficulty, stake)) },
    beginRound() {
      const { session, elapsed } = get()
      if (session?.kind !== 'arcade' || session.run.phase !== 'choose') return
      const next: Session = { ...session, run: beginRun(session.run) }
      set({ session: next })
      saveSession(next, elapsed)
    },
    skipRound() {
      const { session } = get()
      if (session?.kind !== 'arcade' || !canSkip(session.run)) return
      const run = skipRun(session.run)
      emit({ type: 'skip', tag: tagFor(session.run) })
      openRound(run)
    },

    resume(kind) {
      const saved = loadSession(kind)
      if (saved) {
        open(saved.session, saved.elapsed, false)
        return true
      }
      const run = kind === 'arcade' ? loadRun() : null
      if (run?.phase !== 'shop') return false
      // Parou na loja: mostra a mesa da rodada atrás do painel.
      const config = roundConfig(run)
      const session: Session = {
        ...newMeta(), kind: 'arcade', run, config, status: 'won', history: createHistory(arcadeMode.init(config)),
      }
      setTimeline(introTimeline(snapshotOf(session).table, false, currentPace()))
      useBoard.getState().reset()
      set({ session, elapsed: 0, outcomeDelay: 0, outcome: { kind: 'arcade', run, roundScore: 0, best: false, previousBest: 0 } })
      return true
    },

    restart() {
      const { session } = get()
      if (!session) return
      if (session.kind === 'arcade') {
        // Reiniciar a rodada seria desfazer infinito: no Arcade, recomeça a corrida.
        openRound(startRun(randomSeed(), session.run.difficulty, session.run.stake))
        return
      }
      open({ ...session, ...newMeta(), history: solitaire(session.config) }, 0, true)
    },

    dispatch(action) {
      const { session, elapsed } = get()
      if (!session || session.status !== 'playing') return 'finished'
      if (session.kind === 'arcade' && session.run.phase === 'choose') return 'finished'
      const before = snapshotOf(session).table
      const advanced = advance(session, action)
      if ('error' in advanced) return advanced.error
      const after = snapshotOf(advanced.session).table
      // Cada sequência nova guarda o tempo em que fechou: é o que o fantasma do recorde compara.
      const fresh = after.completed.length - before.completed.length
      const splits = fresh > 0 ? [...(session.splits ?? []).slice(0, before.completed.length), ...Array<number>(fresh).fill(Math.round(elapsed))] : session.splits
      const step = { ...advanced, session: { ...advanced.session, splits } as Session }
      const timeline = buildTimeline(before, step.events, currentPace())
      setTimeline(timeline)
      useBoard.getState().patch({ selection: null, hint: null, hintStep: 0, dropColumn: null, dragging: false, targeting: null })
      const over = step.session.status !== 'playing'
      if (over) {
        // Se a última jogada fechou uma sequência, a loja espera a conta terminar.
        const tally = timeline.fx.findLast((cue) => cue.event.type === 'tally')
        const counting = tally?.event.type === 'tally' && currentPace().scale > 0 ? tally.at + tallyLength(tally.event.steps.length) + 250 : 0
        // E a faixa de vitória ou derrota passa antes do resultado.
        const banner = currentPace().scale > 0 ? BANNER_MS - 250 : 0
        set({ session: step.session, outcome: conclude(step.session, elapsed), outcomeDelay: Math.max(timeline.end + 900 * currentPace().scale + 200, counting) + banner })
      } else {
        set({ session: step.session })
        saveSession(step.session, elapsed)
        // Mesa travada e sem desfazer: a partida acaba de vez, depois que as cartas assentam.
        if (isStuck(after) && !undoLeft(step.session)) {
          const id = step.session.id
          setTimeout(() => { if (get().session?.id === id) get().endStuck() }, timeline.end + 500)
        }
      }
      emit({ type: 'timeline', timeline, cause: 'action' })
      if (session.kind !== 'arcade') readPlay(session, before, after, step.events, timeline, elapsed)
      if (step.session.status === 'lost') emit({ type: 'round-lost' })
      return null
    },

    undo: () => travel('undo'),
    redo: () => travel('redo'),

    countHint() {
      const { session } = get()
      if (session) set({ session: { ...session, hints: session.hints + 1 } })
    },
    tick(ms) {
      const { session, elapsed } = get()
      if (session?.status === 'playing' && started(session)) set({ elapsed: elapsed + ms })
    },
    persist() {
      const { session, elapsed } = get()
      if (session?.status === 'playing') saveSession(session, elapsed)
    },

    shop(action) {
      const { session, outcome } = get()
      if (session?.kind !== 'arcade' || outcome?.kind !== 'arcade' || outcome.run.phase !== 'shop') return
      const was = outcome.run
      const run = action.t === 'buy' ? buy(was, action.index)
        : action.t === 'sell' ? sell(was, action.index)
          : action.t === 'shift' ? shift(was, action.index, action.by)
            : action.t === 'reroll' ? reroll(was) : leaveShop(was)
      if (run === was) return
      if (run.phase === 'choose') openRound(run)
      else {
        saveRun(run)
        set({ outcome: { ...outcome, run } })
      }
    },
    giveUpRun() {
      const { session } = get()
      const run = session?.kind === 'arcade'
        ? finishRound(session.run, session.config, arcadeSnapshotOf(session), false)
        : loadRun()
      if (run) useStats.getState().recordArcade({ ...run, phase: 'lost' })
      clearSession('arcade')
      set({ session: null, outcome: null })
    },
    endStuck() {
      const { session, elapsed } = get()
      if (!session || session.status !== 'playing') return
      const ended = { ...session, status: 'lost' } as Session
      const delay = currentPace().scale > 0 ? BANNER_MS - 250 : 0
      if (session.kind === 'arcade') {
        const outcome = conclude(ended, elapsed)
        set({ session: ended, outcome: outcome.kind === 'arcade' ? { ...outcome, stuck: true } : outcome, outcomeDelay: delay })
      } else {
        const result = resultOf(session, elapsed, false)
        if (session.kind === 'daily') useStats.getState().recordDaily(session.date, session.config.suits, result)
        else useStats.getState().recordClassic(session.config.suits, result)
        clearSession(session.kind)
        set({ session: ended, outcome: { kind: 'stuck', result }, outcomeDelay: delay })
      }
      // A mesa esfria: o fogo da moldura apaga com o fim.
      useBoard.getState().patch({ rhythm: 0 })
      emit({ type: 'round-lost' })
    },
    leave() {
      get().persist()
      set({ session: null, outcome: null })
    },
  }
})
