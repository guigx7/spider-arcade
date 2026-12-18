import { create } from 'zustand'
import { buildTimeline, currentPace, introTimeline, quickTimeline, setTimeline } from '../animation/timeline.ts'
import { canRedo, canUndo, createHistory, push, redo, undo } from '../game/history.ts'
import { randomSeed } from '../game/rng.ts'
import type { BaseSnapshot, CoreAction, RuleError, SuitCount } from '../game/types.ts'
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
import { useStats, type GameResult, type Records } from './statsStore.ts'

export type Outcome =
  | { readonly kind: 'solitaire'; readonly result: GameResult; readonly records: Records }
  | { readonly kind: 'arcade'; readonly run: ArcadeRun; readonly roundScore: number; readonly best: boolean; readonly previousBest: number; readonly unlocked?: number | null }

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
  return { won, score: s.score, time: Math.round(elapsed), moves: s.moves, runs: s.table.completed.length }
}

export const started = (session: Session): boolean => session.history.actions.length > 0

/** Uma partida clássica trocada por outra conta como derrota, se chegou a ser jogada. */
function closeAbandonedClassic(): void {
  const saved = loadSession('classic')
  if (saved?.session.kind === 'classic' && started(saved.session)) {
    useStats.getState().recordClassic(saved.session.config.suits, resultOf(saved.session, saved.elapsed, false))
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
      return { kind: 'arcade', run, roundScore: final.score, ...tally }
    }
    const result = resultOf(session, elapsed, true)
    const records = session.kind === 'daily'
      ? stats.recordDaily(session.date, session.config.suits, result)
      : stats.recordClassic(session.config.suits, result)
    clearSession(session.kind)
    return { kind: 'solitaire', result, records }
  }

  const travel = (cause: 'undo' | 'redo'): boolean => {
    const { session, elapsed } = get()
    if (!session || session.status !== 'playing') return false
    if (cause === 'undo' && session.kind === 'arcade' && session.undos >= undoLimit(session.run, session.config.boss)) return false
    const can = cause === 'undo' ? canUndo<unknown, unknown>(session.history) : canRedo<unknown, unknown>(session.history)
    if (!can) return false
    const step = cause === 'undo' ? undo : redo
    const undos = session.undos + (cause === 'undo' ? 1 : 0)
    const next: Session = session.kind === 'arcade'
      ? { ...session, undos, history: step(session.history) }
      : { ...session, undos, history: step(session.history) }
    const timeline = quickTimeline(currentPace())
    setTimeline(timeline)
    useBoard.getState().patch({ selection: null, hint: null, hintStep: 0, targeting: null })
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
      const step = advance(session, action)
      if ('error' in step) return step.error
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
      }
      emit({ type: 'timeline', timeline, cause: 'action' })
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
    leave() {
      get().persist()
      set({ session: null, outcome: null })
    },
  }
})
