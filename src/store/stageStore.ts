import { create } from 'zustand'
import type { ConsumableId, RoundEvent } from '../modes/arcade/types.ts'

export type TallyEvent = Extract<RoundEvent, { type: 'tally' }>
export type TitleTone = 'reward' | 'primary' | 'select' | 'danger'

export interface TitleAct {
  readonly kind: 'title'
  readonly text: string
  readonly sub?: string
  readonly tone?: TitleTone
  readonly big?: boolean
  /** Quanto fica na tela, em ms. */
  readonly ms?: number
  /** Som e partículas, no instante em que o letreiro entra em cena. */
  readonly onStart?: () => void
}
export interface CountAct { readonly kind: 'count'; readonly event: TallyEvent }
export interface PowerAct { readonly kind: 'power'; readonly id: ConsumableId }
export type Act = TitleAct | CountAct | PowerAct

/**
 * O palco: letreiros, conta e poder novo passam por uma fila só, um de cada
 * vez. Nada se sobrepõe, e a tela de resultado espera a fila esvaziar.
 */
interface StageStore {
  readonly current: { readonly id: number; readonly act: Act } | null
  readonly queue: readonly Act[]
  /** Pontos já ganhos que ainda não chegaram ao placar: a conta está levando. */
  readonly held: number
  /** Poder que ainda está a caminho do espaço dele. */
  readonly arriving: ConsumableId | null
  /** Uma jogada nova apressa o que está em cena, sem cortar. */
  readonly hurry: boolean
  push(act: Act): void
  done(id: number): void
  hold(points: number): void
  release(points: number): void
  expect(id: ConsumableId | null): void
  rush(): void
  clear(): void
}

let next = 1
const EMPTY = { current: null, queue: [], held: 0, arriving: null, hurry: false } as const

export const useStage = create<StageStore>()((set, get) => ({
  ...EMPTY,
  push(act) {
    const { current, queue } = get()
    if (current) set({ queue: [...queue, act] })
    else set({ current: { id: next++, act } })
  },
  done(id) {
    const { current, queue } = get()
    if (current?.id !== id) return
    const [first, ...rest] = queue
    set(first ? { current: { id: next++, act: first }, queue: rest } : { current: null, queue: [], hurry: false })
  },
  hold: (points) => { set((s) => ({ held: s.held + points })) },
  release: (points) => { set((s) => ({ held: Math.max(0, s.held - points) })) },
  expect: (arriving) => { set({ arriving }) },
  rush: () => { if (get().current) set({ hurry: true }) },
  clear: () => { set(EMPTY) },
}))

/** Tempos da conta, em ms: o número se monta, cada parcela bate, o total acende e voa ao placar. */
export const COUNT = { build: 460, total: 780, fly: 640 } as const
/** Com muitos artefatos, cada parcela passa mais depressa. */
export const countStep = (entries: number): number => (entries === 0 ? 0 : Math.max(230, Math.min(520, 2600 / entries)))
export const countLength = (entries: number): number => COUNT.build + entries * countStep(entries) + COUNT.total + COUNT.fly
