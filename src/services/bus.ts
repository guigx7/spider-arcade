import type { Timeline } from '../animation/timeline.ts'
import type { TagId } from '../modes/arcade/types.ts'
import type { Moment } from '../game/moments.ts'

/** Canal de mão única do estado para os efeitos: a store não conhece áudio nem partículas. */
export type Signal =
  | { readonly type: 'timeline'; readonly timeline: Timeline; readonly cause: 'action' | 'undo' | 'redo' | 'intro' }
  | { readonly type: 'invalid' }
  | { readonly type: 'select' }
  | { readonly type: 'hint' }
  | { readonly type: 'round-lost' }
  | { readonly type: 'skip'; readonly tag: TagId }
  /** Momentos do Clássico e o ritmo depois da jogada (`was` é o de antes). */
  | { readonly type: 'moments'; readonly moments: readonly Moment[]; readonly rhythm: number; readonly was: number; readonly at: number }
  /** Passou (ou ficou atrás) do tempo do recorde ao fechar a sequência `run`. */
  | { readonly type: 'ghost'; readonly run: number; readonly diff: number; readonly at: number }

type Listener = (signal: Signal) => void
const listeners = new Set<Listener>()

export const emit = (signal: Signal): void => { listeners.forEach((fn) => { fn(signal) }) }
export function listen(fn: Listener): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
