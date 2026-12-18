import type { Timeline } from '../animation/timeline.ts'
import type { TagId } from '../modes/arcade/types.ts'

/** Canal de mão única do estado para os efeitos: a store não conhece áudio nem partículas. */
export type Signal =
  | { readonly type: 'timeline'; readonly timeline: Timeline; readonly cause: 'action' | 'undo' | 'redo' | 'intro' }
  | { readonly type: 'invalid' }
  | { readonly type: 'select' }
  | { readonly type: 'hint' }
  | { readonly type: 'round-lost' }
  | { readonly type: 'skip'; readonly tag: TagId }

type Listener = (signal: Signal) => void
const listeners = new Set<Listener>()

export const emit = (signal: Signal): void => { listeners.forEach((fn) => { fn(signal) }) }
export function listen(fn: Listener): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
