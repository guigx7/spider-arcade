import { replay } from '../game/history.ts'
import type { CoreAction, SuitCount } from '../game/types.ts'
import { ARTIFACTS } from '../modes/arcade/artifacts.ts'
import { DECKS, DIFFICULTIES, MAX_ARTIFACT_SLOTS, MAX_CONSUMABLE_SLOTS, SCHEMA_VERSION } from '../modes/arcade/balance.ts'
import { CONSUMABLES, ENCHANTS } from '../modes/arcade/content.ts'
import { roundMode } from '../modes/arcade/round.ts'
import { roundConfig } from '../modes/arcade/run.ts'
import type { ArcadeRun, RoundAction } from '../modes/arcade/types.ts'
import { classicMode } from '../modes/classic.ts'
import { dailyConfig, isDateKey } from '../modes/daily.ts'
import type { Session, SessionKind } from '../store/session.ts'
import { isRecord, load, loadGuest, remove, removeGuest, save, storageOwner } from './storage.ts'

/**
 * O save guarda só seed + log de ações + cursor. Restaurar é reaplicar o log
 * pelo motor, então um save sempre produz um estado legal, com desfazer e
 * refazer intactos, ou é descartado.
 */
const VERSION = 1
/** O Arcade segue a versão do esquema da corrida: corridas de outro esquema não voltam. */
const versionOf = (kind: SessionKind) => (kind === 'arcade' ? SCHEMA_VERSION : VERSION)
const keyFor = (kind: SessionKind) => `session:${kind}`

interface SavedLog {
  readonly id: string
  readonly actions: readonly unknown[]
  readonly cursor: number
  readonly elapsed: number
  readonly hints: number
  readonly undos: number
  readonly splits?: readonly number[]
}

export const KINDS: readonly SessionKind[] = ['classic', 'daily', 'arcade']
/** O jogo salvo como fica gravado: é isto que viaja entre aparelhos. */
export type SavedGame = Readonly<Record<string, unknown>>
export interface Device { readonly name: string; readonly kind: 'pc' | 'cel' }

/** Situação de cada modo com o servidor. Só existe com uma conta aberta. */
interface SyncMark {
  /** Última revisão do servidor que este aparelho conhece. */
  readonly rev: number
  /** Mudou aqui e ainda não foi enviado. */
  readonly dirty: boolean
  /** Partida que saiu do save (acabou ou foi trocada), para avisar os outros aparelhos. */
  readonly gone?: string | undefined
  /** Aparelho de onde veio, enquanto nada for jogado aqui. */
  readonly from?: Device | undefined
}
const CLEAN: SyncMark = { rev: 0, dirty: false }
export function syncMark(kind: SessionKind): SyncMark {
  const raw = load('sync')
  const mark = isRecord(raw) ? raw[kind] : null
  return isRecord(mark) && typeof mark['rev'] === 'number' ? (mark as unknown as SyncMark) : CLEAN
}
export function setSyncMark(kind: SessionKind, mark: SyncMark): void {
  const raw = load('sync')
  save('sync', { ...(isRecord(raw) ? raw : {}), [kind]: mark })
}
export const sessionOrigin = (kind: SessionKind): Device | null => syncMark(kind).from ?? null

type Listener = (kind: SessionKind) => void
const listeners = new Set<Listener>()
/** Avisa quando um jogo salvo muda de verdade (o relógio andando não conta). */
export function onSessionChange(fn: Listener): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function savedGame(kind: SessionKind): SavedGame | null {
  const raw = load(keyFor(kind))
  return isRecord(raw) ? raw : null
}
export const guestGame = (kind: SessionKind): SavedGame | null => {
  const raw = loadGuest(keyFor(kind))
  if (!isRecord(raw)) return null
  // Só vale o que dá para abrir: uma partida ilegível não é progresso.
  const readable = kind === 'arcade' ? readRun(raw['run']) : readSavedGame(kind, raw)
  return raw['v'] === versionOf(kind) && readable ? raw : null
}
export const forgetGuestGame = (kind: SessionKind): void => { removeGuest(keyFor(kind)) }

/** O id da partida: o mesmo com que ela será registrada quando acabar. */
export function gameIdOf(game: SavedGame | null): string {
  if (!game) return ''
  const run = game['run']
  if (isRecord(run)) return `${String(run['id'])}${run['endless'] === true ? '+' : ''}`
  const log = game['log']
  return isRecord(log) ? String(log['id']) : ''
}

/** O que importa numa partida, sem os relógios. */
export function signatureOf(game: SavedGame | null): string {
  if (!game) return ''
  const log = isRecord(game['log']) ? { ...game['log'], elapsed: 0 } : null
  return JSON.stringify({ ...game, savedAt: 0, log })
}

function write(kind: SessionKind, game: SavedGame | null): void {
  const before = storageOwner() ? savedGame(kind) : null
  if (game) save(keyFor(kind), game)
  else remove(keyFor(kind))
  if (!storageOwner() || signatureOf(before) === signatureOf(game)) return
  setSyncMark(kind, { rev: syncMark(kind).rev, dirty: true, gone: game ? undefined : gameIdOf(before) })
  listeners.forEach((fn) => { fn(kind) })
}

/** Guarda a partida que veio do servidor (ou apaga, se lá ela já acabou). */
export function adoptGame(kind: SessionKind, game: SavedGame | null, rev: number, from: Device | null): void {
  if (game) save(keyFor(kind), game)
  else remove(keyFor(kind))
  setSyncMark(kind, { rev, dirty: false, from: game ? (from ?? undefined) : undefined })
}
/** Traz para a conta uma partida aberta de quem jogava sem ela. */
export const importGame = (kind: SessionKind, game: SavedGame): void => { write(kind, game) }

export interface SavedHeader { readonly kind: SessionKind; readonly savedAt: number }

export function saveSession(session: Session, elapsed: number): void {
  const log: SavedLog = {
    id: session.id, actions: session.history.actions, cursor: session.history.cursor, elapsed: Math.round(elapsed),
    hints: session.hints, undos: session.undos, splits: session.splits ?? [],
  }
  const head = { v: versionOf(session.kind), kind: session.kind, savedAt: Date.now() }
  switch (session.kind) {
    case 'classic': write('classic', { ...head, config: session.config, log }); break
    case 'daily': write('daily', { ...head, date: session.date, log }); break
    case 'arcade': write('arcade', { ...head, run: session.run, log: session.run.phase === 'round' ? log : null, spent: session.spent }); break
  }
}

/**
 * Corrida de um Arcade antigo (outro esquema): sai do save. Devolve true se
 * havia uma, para as estatísticas contarem a corrida como jogada.
 */
export function retireLegacyArcade(): boolean {
  const raw = load(keyFor('arcade'))
  if (!isRecord(raw) || raw['v'] === versionOf('arcade')) return false
  remove(keyFor('arcade'))
  return typeof raw['v'] === 'number'
}

export const clearSession = (kind: SessionKind): void => { if (savedGame(kind)) write(kind, null) }

function readEnvelope(kind: SessionKind, raw: unknown = load(keyFor(kind))): Record<string, unknown> | null {
  return isRecord(raw) && raw['v'] === versionOf(kind) && raw['kind'] === kind ? raw : null
}

function readLog(raw: unknown): SavedLog | null {
  if (!isRecord(raw)) return null
  const { id, actions, cursor, elapsed, hints, undos } = raw
  if (typeof id !== 'string' || !Array.isArray(actions) || !actions.every(isAction)) return null
  const numbers = [cursor, elapsed, hints, undos]
  if (!numbers.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return null
  const splits = Array.isArray(raw['splits']) ? raw['splits'].filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0) : []
  return { id, actions, cursor: cursor as number, elapsed: elapsed as number, hints: hints as number, undos: undos as number, splits }
}

function isAction(a: unknown): boolean {
  if (!isRecord(a)) return false
  if (a['t'] === 'deal') return true
  if (a['t'] === 'use') return typeof a['key'] === 'string' && (a['column'] === undefined || Number.isInteger(a['column']))
  if (a['t'] === 'unstash') return Number.isInteger(a['to'])
  return a['t'] === 'move' && [a['from'], a['index'], a['to']].every(Number.isInteger)
}

export interface Restored { readonly session: Session; readonly elapsed: number }

export const loadSession = (kind: SessionKind): Restored | null => readSavedGame(kind)

/** Refaz uma partida a partir do que foi gravado: a deste aparelho ou a que veio de outro. */
export function readSavedGame(kind: SessionKind, game?: SavedGame): Restored | null {
  const raw = readEnvelope(kind, game)
  const log = raw && readLog(raw['log'])
  if (!raw || !log) return null
  const meta = { id: log.id, hints: log.hints, undos: log.undos, status: 'playing' as const, splits: log.splits ?? [] }

  if (kind === 'arcade') {
    const run = readRun(raw['run'])
    if (run?.phase !== 'round') return null
    try {
      const config = roundConfig(run)
      const history = replay(roundMode, config, log.actions as RoundAction[], log.cursor)
      return history && { session: { ...meta, kind, run, config, history, spent: readSpent(raw['spent']) }, elapsed: log.elapsed }
    } catch {
      return null
    }
  }

  const actions = log.actions as CoreAction[]
  if (kind === 'daily') {
    const date = raw['date']
    if (typeof date !== 'string' || !isDateKey(date)) return null
    const config = dailyConfig(date)
    const history = replay(classicMode, config, actions, log.cursor)
    return history && { session: { ...meta, kind, date, config, history }, elapsed: log.elapsed }
  }

  const config = raw['config']
  if (!isRecord(config) || typeof config['seed'] !== 'string' || ![1, 2, 4].includes(config['suits'] as number)) return null
  const valid = { seed: config['seed'], suits: config['suits'] as SuitCount }
  const history = replay(classicMode, valid, actions, log.cursor)
  return history && { session: { ...meta, kind, config: valid, history }, elapsed: log.elapsed }
}

const readSpent = (v: unknown): string[] => (Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : [])

const count = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const ids = (v: unknown, table: object) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x in table)
const isArtifact = (a: unknown) =>
  isRecord(a) && Number.isInteger(a['uid']) && typeof a['id'] === 'string' && a['id'] in ARTIFACTS && count(a['paid']) && (a['level'] === 1 || a['level'] === 2)
const isEnchants = (v: unknown) =>
  isRecord(v) && Object.entries(v).every(([k, e]) => Number.isInteger(Number(k)) && isRecord(e) && typeof e['id'] === 'string' && e['id'] in ENCHANTS && count(e['uses']))

/** Confere o essencial da corrida; o resto o motor recalcula a partir da seed. */
export function readRun(input: unknown): ArcadeRun | null {
  if (!isRecord(input)) return null
  const r = input as Partial<Record<keyof ArcadeRun, unknown>>
  const ok = r.schema === SCHEMA_VERSION && typeof r.seed === 'string' && typeof r.id === 'string'
    && typeof r.deck === 'string' && r.deck in DECKS && typeof r.difficulty === 'number' && r.difficulty in DIFFICULTIES
    && Number.isInteger(r.round) && (r.round as number) >= 1
    && ['round', 'reward', 'shop', 'event', 'summary'].includes(r.phase as string)
    && [r.coins, r.totalScore, r.nextUid, r.lastRoundScore, r.nextTargetBoost].every(count)
    && Array.isArray(r.artifacts) && r.artifacts.every(isArtifact) && ids(r.consumables, CONSUMABLES)
    && Number.isInteger(r.artifactSlots) && (r.artifactSlots as number) <= MAX_ARTIFACT_SLOTS
    && Number.isInteger(r.consumableSlots) && (r.consumableSlots as number) <= MAX_CONSUMABLE_SLOTS
    && isEnchants(r.enchants) && isRecord(r.candidates) && isRecord(r.stats)
    && (r.phase !== 'reward' || isRecord(r.reward)) && (r.phase !== 'shop' || isRecord(r.shop)) && (r.phase !== 'event' || isRecord(r.event))
  return ok ? (input as unknown as ArcadeRun) : null
}

/** Corrida salva, em qualquer fase. */
export function loadRun(): ArcadeRun | null {
  const raw = readEnvelope('arcade')
  return raw && readRun(raw['run'])
}

/** Sessões continuáveis, da mais recente para a mais antiga. */
export function savedSessions(today: string): SavedHeader[] {
  return KINDS.flatMap((kind) => {
    const raw = readEnvelope(kind)
    if (!raw || typeof raw['savedAt'] !== 'number') return []
    // O desafio de ontem não vale mais para o recorde: deixa de ser oferecido.
    if (kind === 'daily' && raw['date'] !== today) return []
    return [{ kind, savedAt: raw['savedAt'] }]
  }).toSorted((a, b) => b.savedAt - a.savedAt)
}

