import { create } from 'zustand'
import type { RoundEvent } from '../modes/arcade/types.ts'

export type TallyEvent = Extract<RoundEvent, { type: 'tally' }>

/** A conta de sequência em cena. */
export interface ShownTally { readonly id: number; readonly event: TallyEvent }

let next = 1
export const useTally = create<{ shown: ShownTally | null; show(event: TallyEvent): void; clear(id: number): void }>()((set, get) => ({
  shown: null,
  show: (event) => { set({ shown: { id: next++, event } }) },
  clear: (id) => { if (get().shown?.id === id) set({ shown: null }) },
}))

/** Tempos da conta, em ms: entrada, cada parcela, o total, a pausa e o voo até o placar. */
export const TALLY = { intro: 520, step: 380, total: 650, hold: 700, fly: 480 } as const
export const tallyLength = (steps: number): number => TALLY.intro + Math.min(steps, 10) * TALLY.step + TALLY.total + TALLY.hold + TALLY.fly
/** Parcelas que a conta mostra uma a uma (as moedas e as anuladas também aparecem). */
export const tallySteps = (event: TallyEvent): number => event.breakdown.entries.length

/** Quando a última conta de uma jogada termina: as contas seguidas entram uma depois da outra. */
export function tallyEnd(fx: readonly { readonly at: number; readonly event: { readonly type: string } }[]): number {
  let end = 0
  for (const { at, event } of fx) if (event.type === 'tally') end = Math.max(at, end) + tallyLength(tallySteps(event as TallyEvent))
  return end
}
