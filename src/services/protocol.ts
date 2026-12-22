import type { AchievementId } from '../modes/achievements.ts'
import type { Ledger, Match } from '../modes/ledger.ts'
import type { AvatarId } from '../modes/prizes.ts'
import type { SessionKind } from '../store/session.ts'
import type { SavedGame } from './sessionStorage.ts'

/** O que o jogo e o servidor trocam. */
export interface User {
  readonly id: string
  readonly name: string
  readonly email: string
  readonly avatar: AvatarId
  /** Título escolhido; nulo usa o mais alto. */
  readonly title: string | null
  readonly google: boolean
  readonly password: boolean
  readonly passwordAt: number | null
  readonly createdAt: number
}

export interface Me {
  /** O servidor está configurado e as contas funcionam. */
  readonly ready: boolean
  readonly google: boolean
  readonly user: User | null
}

export interface TicketReply { readonly ticket: string; readonly email: string; readonly wait: number }

export interface DeviceInfo {
  readonly id: string
  readonly name: string
  readonly kind: 'pc' | 'cel'
  readonly here: boolean
  readonly seenAt: number
}

export interface SaveUpload {
  readonly kind: SessionKind
  /** Revisão em que esta mudança se baseou. */
  readonly base: number
  readonly gameId: string
  readonly game: SavedGame | null
  readonly at: number
}
export interface SyncRequest {
  readonly matches: readonly Match[]
  readonly claims: readonly { readonly id: AchievementId; readonly at: number }[]
  readonly rhythm: number
  readonly saves: readonly SaveUpload[]
  readonly known: Readonly<Record<SessionKind, number>>
}
export interface ServerSave {
  readonly kind: SessionKind
  readonly rev: number
  readonly gameId: string
  readonly game: SavedGame | null
  readonly at: number
  readonly device: { readonly name: string; readonly kind: 'pc' | 'cel'; readonly mine: boolean }
  /** Esta chamada gravou a mudança que mandamos. */
  readonly accepted: boolean
}
export interface SyncReply { readonly ledger: Ledger; readonly saves: readonly ServerSave[]; readonly user: User }

export interface ApiError { readonly error: string; readonly field?: string; readonly wait?: number }

/** Pelo menos 8 caracteres; o teto existe só para não calcular o resumo de um livro. */
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 200
export const NAME_MAX = 16

/** Força de 0 a 4: tamanho pesa mais que símbolos. */
export function passwordForce(password: string): number {
  if (password.length < PASSWORD_MIN) return password.length > 0 ? 1 : 0
  const kinds = [/[a-zà-ÿ]/, /[A-ZÀ-Ý]/, /\d/, /[^\da-zà-ÿ]/i].filter((k) => k.test(password)).length
  if (new Set(password).size < 5) return 1
  return Math.min(4, 1 + (password.length >= 10 ? 1 : 0) + (password.length >= 14 ? 1 : 0) + (kinds >= 2 ? 1 : 0) + (kinds >= 3 ? 1 : 0))
}
