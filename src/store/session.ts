import type { History } from '../game/history.ts'
import { present } from '../game/history.ts'
import type { BaseSnapshot, CoreAction, PlayStatus } from '../game/types.ts'
import type { ArcadeRun, RoundAction, RoundConfig, RoundSnapshot } from '../modes/arcade/types.ts'
import type { ClassicConfig } from '../modes/classic.ts'

export type SessionKind = 'classic' | 'daily' | 'arcade'

interface SessionMeta {
  readonly id: string
  readonly hints: number
  readonly undos: number
  readonly status: PlayStatus
  /** Tempo de partida (ms) em que cada sequência fechou: o fantasma do recorde. */
  readonly splits?: readonly number[]
}

export interface ClassicSession extends SessionMeta {
  readonly kind: 'classic'
  readonly config: ClassicConfig
  readonly history: History<BaseSnapshot, CoreAction>
}

export interface DailySession extends SessionMeta {
  readonly kind: 'daily'
  readonly date: string
  readonly config: ClassicConfig
  readonly history: History<BaseSnapshot, CoreAction>
}

export interface ArcadeSession extends SessionMeta {
  readonly kind: 'arcade'
  readonly run: ArcadeRun
  readonly config: RoundConfig
  readonly history: History<RoundSnapshot, RoundAction>
  /** Poderes já usados: o custo é definitivo, desfazer não devolve. */
  readonly spent: readonly string[]
}

export type Session = ClassicSession | DailySession | ArcadeSession

export const snapshotOf = (session: Session): BaseSnapshot => present<BaseSnapshot, unknown>(session.history)
export const arcadeSnapshotOf = (session: ArcadeSession): RoundSnapshot => present(session.history)
