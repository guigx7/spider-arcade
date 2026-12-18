import { create } from 'zustand'
import type { TallyEvent } from '../modes/arcade/types.ts'

/** A conta de sequência em cena. */
export interface ShownTally { readonly id: number; readonly event: TallyEvent }

let next = 1
export const useTally = create<{ shown: ShownTally | null; show(event: TallyEvent): void; clear(id: number): void }>()((set, get) => ({
  shown: null,
  show: (event) => { set({ shown: { id: next++, event } }) },
  clear: (id) => { if (get().shown?.id === id) set({ shown: null }) },
}))

/** Tempos da conta, em ms: entrada, cada talento, o total, a pausa e o voo até o placar. */
export const TALLY = { intro: 520, step: 420, total: 650, hold: 750, fly: 480 } as const
export const tallyLength = (steps: number): number => TALLY.intro + steps * TALLY.step + TALLY.total + TALLY.hold + TALLY.fly
