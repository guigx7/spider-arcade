import { create } from 'zustand'
import { buildTimeline, currentPace, DUR, introTimeline, quickTimeline, setTimeline, type Timeline } from '../animation/timeline.ts'
import { canRedo, canUndo, createHistory, push, redo, undo } from '../game/history.ts'
import { createRng, randomSeed } from '../game/rng.ts'
import { pickVerified } from '../game/verifiedDeals.ts'
import type { BaseSnapshot, CoreAction, CoreEvent, RuleError, SuitCount, TableState } from '../game/types.ts'
import { DIFFICULTIES } from '../modes/arcade/balance.ts'
import { isEligible, roundMode, roundStuck } from '../modes/arcade/round.ts'
import {
  buy, chooseReward, continueEndless, finishRound, heldNow, leaveShop, prepareRound, reroll, resolveEncounter, roundConfig, sell, shift,
  startRun, stopRun, type Choice, type EncounterChoice, type Refusal, type RoundResult,
} from '../modes/arcade/run.ts'
import type { ArcadeDeckId, ArcadeRun, DifficultyId, RoundAction, RoundEvent } from '../modes/arcade/types.ts'
import { classicMode, type ClassicConfig } from '../modes/classic.ts'
import { dailyConfig, dateKey } from '../modes/daily.ts'
import { emit } from '../services/bus.ts'
import { clearSession, loadRun, loadSession, retireLegacyArcade, saveSession, sessionOrigin } from '../services/sessionStorage.ts'
import { useBoard } from './boardStore.ts'
import { useStage } from './stageStore.ts'

/** Quando as cartas da última jogada assentam. Letreiros e conta têm a fila própria (stageStore). */
let busyUntil = 0
/** Respiro entre a última carta e o "Sem movimentos". */
const LOSS_PAUSE = 350
/** Folga para o último letreiro entrar na fila antes de a tela de resultado olhar para ela. */
const CURTAIN_CALL = 80
import { arcadeSnapshotOf, snapshotOf, type ArcadeSession, type ClassicSession, type DailySession, type Session, type SessionKind } from './session.ts'
import { arcadeMatch, type SolitaireMatch } from '../modes/ledger.ts'
import { arcadeKey, dailyStreak, useStats, type GameResult, type Records } from './statsStore.ts'
import { readMoments } from '../game/moments.ts'
import { isStuck } from '../game/hints.ts'
import { starsFor, type Star } from '../modes/progress.ts'
import { useProgress, type Award } from './progressStore.ts'

export type Outcome =
  | { readonly kind: 'solitaire'; readonly result: GameResult; readonly records: Records; readonly stars: readonly Star[]; readonly award: Award; readonly dailyStreak: number | null }
  /** Rodada do Arcade encerrada: o que vem a seguir sai da fase da corrida, na sessão. */
  | { readonly kind: 'arcade'; readonly best: boolean; readonly previousBest: number; readonly award: Award | null; readonly stuck?: boolean }
  /** Partida clássica encerrada porque a mesa travou. */
  | { readonly kind: 'stuck'; readonly result: GameResult; readonly award: Award }

interface GameStore {
  readonly session: Session | null
  /** Briefing da rodada do Arcade aberto: a mesa espera. */
  readonly briefing: boolean
  readonly elapsed: number
  readonly outcome: Outcome | null
  /** Quando a tela de resultado pode entrar, em ms após a última ação. */
  readonly outcomeDelay: number

  startClassic(suits: SuitCount, seed?: string): void
  startDaily(): void
  startArcade(seed?: string, deck?: ArcadeDeckId, difficulty?: DifficultyId): void
  /** Fecha o briefing da rodada e libera a mesa. */
  beginRound(): void
  /** Meta batida: encerra a rodada como vitória e segue para a recompensa. */
  advanceRound(): void
  /** Retoma o save do modo; false se não houver nada aproveitável. */
  resume(kind: SessionKind): boolean
  restart(): void
  dispatch(action: RoundAction): RuleError | null
  undo(): boolean
  redo(): boolean
  countHint(): void
  tick(ms: number): void
  persist(): void
  /** Escolha da recompensa (ou nenhuma, com null). */
  reward(index: number | null, choice?: Choice): Refusal | null
  /** Ações da loja entre rodadas. */
  shop(action: ShopAction): Refusal | null
  /** Aceita ou recusa o evento. */
  encounter(accept: boolean, choice?: EncounterChoice): Refusal | null
  /** Depois do chefe final: segue no infinito. */
  endless(): void
  /** Desiste no meio da rodada: perde e vai ao resumo da corrida. */
  giveUpRound(): void
  /** Encerra a corrida (entre rodadas ou desistindo da rodada) e registra, sem resumo. */
  giveUpRun(): void
  /** Encerra a partida de mesa travada: no Clássico conta derrota; no Arcade, perde a rodada. */
  endStuck(): void
  leave(): void
}

export type ShopAction =
  | { readonly t: 'buy'; readonly index: number; readonly replace?: number }
  | { readonly t: 'sell'; readonly uid: number }
  | { readonly t: 'shift'; readonly uid: number; readonly by: -1 | 1 }
  | { readonly t: 'reroll' }
  | { readonly t: 'leave' }

const newMeta = () => ({ id: randomSeed(10), hints: 0, undos: 0, status: 'playing' as const })

function resultOf(session: Session, elapsed: number, won: boolean): GameResult {
  const s = snapshotOf(session)
  return { won, score: s.score, time: Math.round(elapsed), moves: s.moves, runs: s.table.completed.length, splits: session.splits ?? [] }
}

/** A partida encerrada, com as jogadas, para somar ao progresso. */
function matchOf(session: ClassicSession | DailySession, elapsed: number, won: boolean): SolitaireMatch {
  const now = new Date()
  const { suits, seed } = session.config
  return {
    kind: session.kind, id: session.id, at: now.getTime(), day: dateKey(now), hour: now.getHours(), suits,
    ...(session.kind === 'daily' ? { date: session.date } : {}),
    result: resultOf(session, elapsed, won), hints: session.hints, undos: session.undos,
    log: { seed, actions: session.history.actions.slice(0, session.history.cursor), cursor: session.history.cursor },
  }
}
const recordRun = (run: ArcadeRun): { best: boolean; previousBest: number; award: Award } => {
  const previousBest = useStats.getState().arcadeBy[arcadeKey(run.deck, run.difficulty)]?.bestScore ?? 0
  const { award } = useProgress.getState().record(arcadeMatch(run, new Date()))
  return { best: run.totalScore > previousBest, previousBest, award }
}

export const started = (session: Session): boolean => session.history.actions.length > 0

/** Desfazeres por rodada no Arcade, pela dificuldade. */
export const undoLimit = (session: ArcadeSession): number => DIFFICULTIES[session.run.difficulty].undos

/** Ainda dá para desfazer: há jogada para voltar e, no Arcade, sobra desfazer. */
export const undoLeft = (session: Session): boolean =>
  canUndo<unknown, unknown>(session.history) && (session.kind !== 'arcade' || session.undos < undoLimit(session))

/** Mesa do Arcade sem saída: nem jogada, nem carta guardada, nem poder que ajude. */
export const arcadeStuck = (session: ArcadeSession): boolean => {
  const state = arcadeSnapshotOf(session)
  return roundStuck(session.config, state, heldNow(state, session.spent))
}

// Corrida do Arcade antigo: sai do save e conta como jogada, sem apagar estatística nenhuma.
if (retireLegacyArcade()) useStats.getState().recordLegacyArcade()

/** Uma partida clássica trocada por outra conta como derrota, se chegou a ser jogada. */
function closeAbandonedClassic(): void {
  const saved = loadSession('classic')
  if (saved?.session.kind === 'classic' && started(saved.session)) {
    useProgress.getState().record(matchOf(saved.session, saved.elapsed, false))
  }
}

/** Conquistas que acontecem no meio de uma rodada do Arcade. */
function watchRound(session: ArcadeSession): void {
  const state = arcadeSnapshotOf(session)
  const { unlock } = useProgress.getState()
  if (state.round.cascade >= 3) unlock('cascade')
  if (heldNow(state, session.spent).length >= 5) unlock('pouch-full')
}

/** Momentos, ritmo e fantasma do Clássico: só efeitos, nada disso entra no save. */
const CORE = new Set(['move', 'flip', 'deal', 'complete', 'score', 'win'])
const coreOnly = (events: readonly RoundEvent[]): CoreEvent[] => events.filter((e): e is CoreEvent => CORE.has(e.type))

function readPlay(session: Session, before: TableState, after: TableState, events: readonly RoundEvent[], timeline: Timeline, elapsed: number): void {
  if (session.kind === 'arcade') return
  const reading = readMoments(before, after, coreOnly(events), session.config.suits)
  const board = useBoard.getState()
  const was = board.rhythm
  const rhythm = reading.good ? was + 1 : reading.broke ? 0 : was
  const frees = board.frees + reading.moments.filter((m) => m.kind === 'free').length
  board.patch({ rhythm, frees })
  const progress = useProgress.getState()
  if (reading.moments.some((m) => m.kind === 'all-revealed')) progress.unlock('all-revealed')
  if (frees >= 3) progress.unlock('free-three')
  progress.noteRhythm(rhythm)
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
  const openRound = (input: ArcadeRun) => {
    const run = prepareRound(input)
    const config = roundConfig(run)
    open({ ...newMeta(), kind: 'arcade', run, config, history: createHistory(roundMode.init(config)), spent: [] }, 0, true)
    set({ briefing: true })
  }

  /** Aplica a ação no modo certo, sem misturar os tipos de cada um. */
  const advance = (session: Session, action: RoundAction):
    { session: Session; events: readonly RoundEvent[] } | { error: RuleError } => {
    if (session.kind === 'arcade') {
      if (action.t === 'use' && session.spent.includes(action.key)) return { error: 'not-available' }
      const r = roundMode.apply(session.config, arcadeSnapshotOf(session), action)
      if (!r.ok) return { error: r.error }
      const status = roundMode.status(session.config, r.state)
      const used = action.t === 'use' ? [...session.spent, action.key] : session.spent
      return { session: { ...session, history: push(session.history, action, r.state), status, spent: used }, events: r.events }
    }
    if (action.t === 'use' || action.t === 'unstash') return { error: 'not-available' }
    const r = classicMode.apply(session.config, snapshotOf(session), action)
    if (!r.ok) return { error: r.error }
    const status = classicMode.status(session.config, r.state)
    return { session: { ...session, history: push(session.history, action, r.state), status }, events: r.events }
  }

  /** Grava a corrida depois de uma mudança de fase; no resumo, registra e limpa o save. */
  const settleRun = (session: ArcadeSession): { best: boolean; previousBest: number; award: Award | null } => {
    if (session.run.phase === 'summary') {
      clearSession('arcade')
      return recordRun(session.run)
    }
    saveSession(session, 0)
    return { best: false, previousBest: 0, award: null }
  }

  /** Fecha a rodada do Arcade, ganha ou perdida. */
  const closeRound = (session: ArcadeSession, result: Omit<RoundResult, 'spent' | 'playMs'>, elapsed: number): { session: ArcadeSession; outcome: Outcome } => {
    const final = arcadeSnapshotOf(session)
    const run = finishRound(session.run, session.config, final, { ...result, spent: session.spent, playMs: Math.round(elapsed) })
    const closed: ArcadeSession = { ...session, run, status: result.won ? 'won' : 'lost' }
    if (result.won) {
      const { boss } = session.config
      useProgress.getState().unlock(
        ...(boss ? ['boss-first' as const] : []), ...(boss === 'cursed-king' ? ['king-down' as const] : []),
        // Bateu a meta com a mesa já sem saída: foi na última jogada possível.
        ...(session.status !== 'won' && arcadeStuck(session) ? ['comeback' as const] : []),
      )
    }
    return { session: closed, outcome: { kind: 'arcade', ...settleRun(closed) } }
  }

  const conclude = (session: Session, elapsed: number): { session: Session; outcome: Outcome } => {
    // Mesa limpa no Arcade: vence com a meta batida, perde sem ela.
    if (session.kind === 'arcade') return closeRound(session, { won: session.status === 'won', reason: 'stuck' }, elapsed)
    const result = resultOf(session, elapsed, true)
    const { records, award } = useProgress.getState().record(matchOf(session, elapsed, true))
    clearSession(session.kind)
    const stars = starsFor(session.config.suits, result.time, result.moves)
    const streak = session.kind === 'daily' ? dailyStreak(useStats.getState().daily, new Date()) : null
    return { session, outcome: { kind: 'solitaire', result, records, stars, award, dailyStreak: streak } }
  }

  /** Um passo da corrida entre rodadas; abre a próxima rodada quando chega a vez dela. */
  const runStep = (step: (run: ArcadeRun) => ArcadeRun | Refusal): Refusal | null => {
    const { session, outcome } = get()
    if (session?.kind !== 'arcade' || session.run.phase === 'round') return 'phase'
    const run = step(session.run)
    if (typeof run === 'string') return run
    if (run.phase === 'round') {
      openRound(run)
      return null
    }
    const next: ArcadeSession = { ...session, run }
    const record = settleRun(next)
    set({ session: next, outcome: run.phase === 'summary' ? { kind: 'arcade', ...record } : outcome })
    return null
  }

  const travel = (cause: 'undo' | 'redo'): boolean => {
    const { session, elapsed } = get()
    if (!session || session.status !== 'playing') return false
    if (cause === 'undo' && session.kind === 'arcade' && session.undos >= undoLimit(session)) return false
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
    briefing: false,
    elapsed: 0,
    outcome: null,
    outcomeDelay: 0,

    startClassic(suits, seed = pickVerified(suits, createRng(randomSeed(12)))) {
      closeAbandonedClassic()
      const config = { suits, seed }
      open({ ...newMeta(), kind: 'classic', config, history: solitaire(config) }, 0, true)
    },
    startDaily() {
      const date = dateKey()
      const config = dailyConfig(date)
      open({ ...newMeta(), kind: 'daily', date, config, history: solitaire(config) }, 0, true)
    },
    startArcade(seed = randomSeed(), deck = 'classic', difficulty = 1) { openRound(startRun(seed, deck, difficulty, randomSeed(10))) },
    beginRound() { set({ briefing: false }) },
    advanceRound() {
      const { session, elapsed } = get()
      if (session?.kind !== 'arcade' || session.status !== 'playing' || session.run.phase !== 'round') return
      if (!isEligible(session.config, arcadeSnapshotOf(session))) return
      const closed = closeRound(session, { won: true }, elapsed)
      useBoard.getState().patch({ selection: null, hint: null, targeting: null })
      const at = Math.max(0, busyUntil - Date.now())
      set({ session: closed.session, outcome: closed.outcome, outcomeDelay: at + CURTAIN_CALL })
      emit({ type: 'round-won', at })
    },

    resume(kind) {
      if (sessionOrigin(kind)) useProgress.getState().unlock('two-devices')
      const saved = loadSession(kind)
      if (saved) {
        open(saved.session, saved.elapsed, false)
        return true
      }
      const run = kind === 'arcade' ? loadRun() : null
      if (!run || run.phase === 'round' || run.phase === 'summary') return false
      // Parou entre rodadas: mostra a mesa da rodada atrás do painel.
      const config = roundConfig(run)
      const session: Session = {
        ...newMeta(), kind: 'arcade', run, config, status: 'won', history: createHistory(roundMode.init(config)), spent: [],
      }
      setTimeline(introTimeline(snapshotOf(session).table, false, currentPace()))
      useBoard.getState().reset()
      set({ session, elapsed: 0, outcomeDelay: 0, briefing: false, outcome: { kind: 'arcade', best: false, previousBest: 0, award: null } })
      return true
    },

    restart() {
      const { session } = get()
      if (!session) return
      if (session.kind === 'arcade') {
        // Reiniciar a rodada seria desfazer infinito: no Arcade, recomeça a corrida.
        openRound(startRun(randomSeed(), session.run.deck, session.run.difficulty, randomSeed(10)))
        return
      }
      open({ ...session, ...newMeta(), history: solitaire(session.config) }, 0, true)
    },

    dispatch(action) {
      const { session, elapsed } = get()
      if (!session || session.status !== 'playing') return 'finished'
      if (session.kind === 'arcade' && (session.run.phase !== 'round' || get().briefing)) return 'finished'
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
      busyUntil = Date.now() + (currentPace().scale > 0 ? timeline.end : 0)
      useBoard.getState().patch({ selection: null, hint: null, hintStep: 0, dropColumn: null, dragging: false, targeting: null })
      const over = step.session.status !== 'playing'
      if (over) {
        // Até aqui tudo já entrou na fila do palco; a tela de resultado ainda espera a fila esvaziar.
        const last = Math.max(timeline.end, ...timeline.fx.map((cue) => cue.at))
        set({ ...conclude(step.session, elapsed), outcomeDelay: last + LOSS_PAUSE + CURTAIN_CALL })
      } else {
        set({ session: step.session })
        saveSession(step.session, elapsed)
        if (step.session.kind === 'arcade') watchRound(step.session)
        // Mesa travada e sem desfazer: a partida acaba de vez, depois que as cartas assentam.
        const stuck = step.session.kind === 'arcade' ? arcadeStuck(step.session) : isStuck(after)
        if (stuck && !undoLeft(step.session)) {
          const id = step.session.id
          setTimeout(() => { if (get().session?.id === id) get().endStuck() }, timeline.end + 500)
        }
      }
      emit({ type: 'timeline', timeline, cause: 'action' })
      if (session.kind !== 'arcade') readPlay(session, before, after, step.events, timeline, elapsed)
      if (step.session.status === 'lost') emit({ type: 'round-lost', at: timeline.end + LOSS_PAUSE })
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

    reward(index, choice) {
      return runStep((run) => chooseReward(run, index, choice))
    },
    shop(action) {
      return runStep((run) => {
        switch (action.t) {
          case 'buy': return buy(run, action.index, action.replace)
          case 'sell': return sell(run, action.uid)
          case 'shift': return shift(run, action.uid, action.by)
          case 'reroll': return reroll(run)
          case 'leave': return leaveShop(run)
        }
      })
    },
    encounter(accept, choice) {
      return runStep((run) => resolveEncounter(run, accept, choice))
    },
    endless() {
      runStep((run) => continueEndless(run))
    },
    giveUpRound() {
      const { session, elapsed } = get()
      if (session?.kind !== 'arcade' || session.status !== 'playing' || session.run.phase !== 'round') return
      const closed = closeRound(session, { won: false, reason: 'gave-up' }, elapsed)
      useBoard.getState().patch({ selection: null, hint: null, targeting: null })
      useStage.getState().clear()
      set({ session: closed.session, outcome: closed.outcome, outcomeDelay: 0 })
    },
    giveUpRun() {
      const { session } = get()
      if (session?.kind === 'arcade') {
        if (session.run.phase === 'round' && session.status === 'playing') closeRound(session, { won: false, reason: 'gave-up' }, get().elapsed)
        else if (session.run.phase !== 'summary') recordRun(stopRun(session.run))
      } else {
        const run = loadRun()
        if (run && run.phase !== 'summary') recordRun(stopRun(run))
      }
      clearSession('arcade')
      set({ session: null, outcome: null })
    },
    endStuck() {
      const { session, elapsed } = get()
      if (!session || session.status !== 'playing') return
      const ended = { ...session, status: 'lost' } as Session
      const delay = LOSS_PAUSE + CURTAIN_CALL
      if (session.kind === 'arcade') {
        const closed = closeRound(session, { won: false, reason: 'stuck' }, elapsed)
        set({ session: closed.session, outcome: { ...closed.outcome, stuck: true } as Outcome, outcomeDelay: delay })
      } else {
        const result = resultOf(session, elapsed, false)
        const { award } = useProgress.getState().record(matchOf(session, elapsed, false))
        clearSession(session.kind)
        set({ session: ended, outcome: { kind: 'stuck', result, award }, outcomeDelay: delay })
      }
      // A mesa esfria: o fogo da moldura apaga com o fim.
      useBoard.getState().patch({ rhythm: 0 })
      emit({ type: 'round-lost', at: LOSS_PAUSE })
    },
    leave() {
      get().persist()
      set({ session: null, outcome: null })
    },
  }
})
