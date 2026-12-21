import { create } from 'zustand'
import type { Hint } from '../game/hints.ts'

/** Estado efêmero da mesa: nada daqui é salvo nem entra no histórico. */
export interface Spot { readonly column: number; readonly index: number }

interface BoardStore {
  readonly selection: Spot | null
  readonly dragging: boolean
  readonly dropColumn: number | null
  readonly hint: Hint | null
  readonly hintStep: number
  /** Cursor do teclado; só aparece depois do primeiro uso das setas. */
  readonly focus: Spot
  readonly focusVisible: boolean
  /** Poder (pela chave) ou carta guardada mirando uma coluna. */
  readonly targeting: string | null
  readonly shake: { readonly ids: readonly number[]; readonly key: number } | null
  /** Espaços de sequência acesos: só acendem quando a última carta pousa. */
  readonly lit: number
  /** Ritmo do Clássico: jogadas boas seguidas, sem desfazer. */
  readonly rhythm: number
  /** Colunas liberadas nesta partida (para a conquista). */
  readonly frees: number
  patch(patch: Partial<Omit<BoardStore, 'patch' | 'reset' | 'reject'>>): void
  reject(ids: readonly number[]): void
  reset(): void
}

const INITIAL = {
  selection: null, dragging: false, dropColumn: null, hint: null, hintStep: 0,
  focus: { column: 0, index: 0 }, focusVisible: false, targeting: null, shake: null, lit: 0, rhythm: 0, frees: 0,
} as const

let shakes = 0

export const useBoard = create<BoardStore>()((set) => ({
  ...INITIAL,
  patch: (patch) => { set(patch) },
  reject: (ids) => { set({ shake: { ids, key: ++shakes } }) },
  reset: () => { set(INITIAL) },
}))
