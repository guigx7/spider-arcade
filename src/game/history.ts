import type { BaseSnapshot, GameMode, Result } from './types.ts'

/**
 * Histórico linear. `states[0]` é o início; `actions[i]` leva de `states[i]` a
 * `states[i + 1]`. Os estados são imutáveis e compartilham estrutura, então
 * desfazer é só mover o cursor.
 */
export interface History<S, A> {
  readonly states: readonly S[]
  readonly actions: readonly A[]
  readonly cursor: number
}

export const createHistory = <S, A>(initial: S): History<S, A> => ({ states: [initial], actions: [], cursor: 0 })

export function present<S, A>(h: History<S, A>): S {
  return h.states[h.cursor] as S
}

export const canUndo = <S, A>(h: History<S, A>): boolean => h.cursor > 0
export const canRedo = <S, A>(h: History<S, A>): boolean => h.cursor < h.actions.length

/** Nova ação descarta o futuro desfeito. */
export const push = <S, A>(h: History<S, A>, action: A, state: S): History<S, A> => ({
  states: [...h.states.slice(0, h.cursor + 1), state],
  actions: [...h.actions.slice(0, h.cursor), action],
  cursor: h.cursor + 1,
})

export const undo = <S, A>(h: History<S, A>): History<S, A> => (canUndo(h) ? { ...h, cursor: h.cursor - 1 } : h)
export const redo = <S, A>(h: History<S, A>): History<S, A> => (canRedo(h) ? { ...h, cursor: h.cursor + 1 } : h)

/**
 * Reconstrói o histórico reaplicando o log. Devolve null se qualquer ação for
 * ilegal, o que denuncia um save corrompido ou de regras antigas.
 */
export function replay<C, S extends BaseSnapshot, A, E>(
  mode: GameMode<C, S, A, E>,
  config: C,
  actions: readonly A[],
  cursor: number,
): History<S, A> | null {
  const states: S[] = [mode.init(config)]
  for (const action of actions) {
    const result: Result<S, E> = mode.apply(config, states.at(-1) as S, action)
    if (!result.ok) return null
    states.push(result.state)
  }
  if (!Number.isInteger(cursor) || cursor < 0 || cursor > actions.length) return null
  return { states, actions: [...actions], cursor }
}
