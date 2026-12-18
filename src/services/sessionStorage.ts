import { replay } from '../game/history.ts'
import type { CoreAction, SuitCount } from '../game/types.ts'
import { arcadeMode } from '../modes/arcade/mode.ts'
import { roundConfig } from '../modes/arcade/run.ts'
import { DIFFICULTIES, MAX_STAKE, PERK_SLOTS, PERKS, POWERS, TAGS, TOTAL_ROUNDS } from '../modes/arcade/catalog.ts'
import type { ArcadeAction, ArcadeRun, ShopItem } from '../modes/arcade/types.ts'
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
/** A corrida do Arcade ganhou loja e moedas na versão 2: corridas antigas são descartadas. */
const versionOf = (kind: SessionKind) => (kind === 'arcade' ? 2 : VERSION)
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
    case 'arcade': save(keyFor('arcade'), { ...head, run: session.run, log }); break
  }
}

/** Corrida de Arcade entre rodadas (na loja), sem partida aberta. */
export const saveRun = (run: ArcadeRun): void => {
  save(keyFor('arcade'), { v: versionOf('arcade'), kind: 'arcade', savedAt: Date.now(), run, log: null })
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
  if (a['t'] === 'power') return typeof a['power'] === 'string' && a['power'] in POWERS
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
    if (run?.phase !== 'playing' && run?.phase !== 'choose') return null
    const config = roundConfig(run)
    const history = replay(arcadeMode, config, log.actions as ArcadeAction[], log.cursor)
    return history && { session: { ...meta, kind, run, config, history }, elapsed: log.elapsed }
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

const isItem = (o: unknown): o is ShopItem =>
  isRecord(o) && typeof o['id'] === 'string' && typeof o['price'] === 'number' && typeof o['sold'] === 'boolean'
  && (o['kind'] === 'perk' ? o['id'] in PERKS : o['kind'] === 'power' && o['id'] in POWERS)

const isShop = (s: unknown): boolean =>
  isRecord(s) && Number.isInteger(s['rerolls']) && Array.isArray(s['items']) && s['items'].every(isItem)

function readRun(input: unknown): ArcadeRun | null {
  if (!isRecord(input)) return null
  // Corridas de antes das dificuldades eram todas normais.
  const raw = { difficulty: 'normal', stake: 0, tags: [], ...input }
  const r = raw as Partial<Record<keyof ArcadeRun, unknown>>
  const ids = (v: unknown, table: object) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x in table)
  const ok = typeof r.seed === 'string' && typeof r.difficulty === 'string' && r.difficulty in DIFFICULTIES
    && Number.isInteger(r.stake) && (r.stake as number) >= 0 && (r.stake as number) <= MAX_STAKE && ids(r.tags, TAGS)
    && Number.isInteger(r.round) && (r.round as number) >= 1 && (r.round as number) <= TOTAL_ROUNDS
    && ids(r.perks, PERKS) && ids(r.powers, POWERS) && (r.perks as unknown[]).length <= PERK_SLOTS
    && [r.coins, r.totalScore, r.bestCombo, r.runsCompleted].every((n) => typeof n === 'number' && n >= 0)
    && (r.phase === 'playing' || r.phase === 'choose' ? r.shop === null : r.phase === 'shop' && isShop(r.shop) && isRecord(r.earnings))
  return ok ? (raw as unknown as ArcadeRun) : null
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

