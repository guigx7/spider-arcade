import type { AchievementId } from '../modes/achievements.ts'
import type { Match } from '../modes/ledger.ts'
import { isRecord, load, save, storageOwner } from '../services/storage.ts'

/**
 * O que ainda não chegou ao servidor. Fica gravado: dá para jogar sem internet,
 * fechar o jogo e enviar depois. Sem conta, não guarda nada.
 */
export interface Claim { readonly id: AchievementId; readonly at: number }
export interface Outbox { readonly matches: readonly Match[]; readonly claims: readonly Claim[]; readonly rhythm: number }

const EMPTY: Outbox = { matches: [], claims: [], rhythm: 0 }
type Listener = () => void
const listeners = new Set<Listener>()

export function outbox(): Outbox {
  const raw = load('outbox')
  if (!isRecord(raw)) return EMPTY
  return {
    matches: Array.isArray(raw['matches']) ? (raw['matches'] as Match[]) : [],
    claims: Array.isArray(raw['claims']) ? (raw['claims'] as Claim[]) : [],
    rhythm: typeof raw['rhythm'] === 'number' ? raw['rhythm'] : 0,
  }
}

function put(next: Outbox): void {
  if (!storageOwner()) return
  save('outbox', next)
  listeners.forEach((fn) => { fn() })
}
export const sendMatch = (match: Match): void => { const o = outbox(); put({ ...o, matches: [...o.matches, match] }) }
export const sendClaims = (claims: readonly Claim[]): void => { const o = outbox(); put({ ...o, claims: [...o.claims, ...claims] }) }
export const sendRhythm = (rhythm: number): void => { const o = outbox(); if (rhythm > o.rhythm) put({ ...o, rhythm }) }

/** Tira da fila o que o servidor já recebeu. O que entrou enquanto enviava continua. */
export function acknowledge(sent: Outbox): void {
  const now = outbox()
  const matches = new Set(sent.matches.map((m) => m.id))
  const claims = new Set(sent.claims.map((c) => c.id))
  save('outbox', {
    matches: now.matches.filter((m) => !matches.has(m.id)), claims: now.claims.filter((c) => !claims.has(c.id)),
    rhythm: now.rhythm > sent.rhythm ? now.rhythm : 0,
  } satisfies Outbox)
}
export const isEmptyOutbox = (o: Outbox): boolean => o.matches.length === 0 && o.claims.length === 0 && o.rhythm === 0

export function onOutbox(fn: Listener): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
