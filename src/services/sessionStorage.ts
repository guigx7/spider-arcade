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
import { isRecord, load, remove, save } from './storage.ts'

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

export interface SavedHeader { readonly kind: SessionKind; readonly savedAt: number }

export function saveSession(session: Session, elapsed: number): void {
  const log: SavedLog = {
    id: session.id, actions: session.history.actions, cursor: session.history.cursor, elapsed: Math.round(elapsed),
    hints: session.hints, undos: session.undos, splits: session.splits ?? [],
  }
  const head = { v: versionOf(session.kind), kind: session.kind, savedAt: Date.now() }
  switch (session.kind) {
    case 'classic': save(keyFor('classic'), { ...head, config: session.config, log }); break
    case 'daily': save(keyFor('daily'), { ...head, date: session.date, log }); break
    case 'arcade': save(keyFor('arcade'), { ...head, run: session.run, log: session.run.phase === 'round' ? log : null, spent: session.spent }); break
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

export const clearSession = (kind: SessionKind): void => { remove(keyFor(kind)) }

function readEnvelope(kind: SessionKind): Record<string, unknown> | null {
  const raw = load(keyFor(kind))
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

export function loadSession(kind: SessionKind): Restored | null {
  const raw = readEnvelope(kind)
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
  const kinds: SessionKind[] = ['classic', 'daily', 'arcade']
  return kinds.flatMap((kind) => {
    const raw = readEnvelope(kind)
    if (!raw || typeof raw['savedAt'] !== 'number') return []
    // O desafio de ontem não vale mais para o recorde: deixa de ser oferecido.
    if (kind === 'daily' && raw['date'] !== today) return []
    return [{ kind, savedAt: raw['savedAt'] }]
  }).toSorted((a, b) => b.savedAt - a.savedAt)
}

