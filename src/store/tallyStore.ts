import { create } from 'zustand'
import type { TallyEvent } from '../modes/arcade/types.ts'

/** A conta de sequência em cena: onde aparece e qual é. */
export interface ShownTally { readonly id: number; readonly event: TallyEvent; readonly x: number; readonly y: number }

let next = 1
export const useTally = create<{ shown: ShownTally | null; show(event: TallyEvent, x: number, y: number): void; clear(id: number): void }>()((set, get) => ({
  shown: null,
  show: (event, x, y) => { set({ shown: { id: next++, event, x, y } }) },
  clear: (id) => { if (get().shown?.id === id) set({ shown: null }) },
}))

/** Quanto a conta fica na tela, por passo e no total, em ms. */
export const TALLY = { intro: 380, step: 300, total: 420, hold: 900 } as const
export const tallyLength = (steps: number): number => TALLY.intro + steps * TALLY.step + TALLY.total + TALLY.hold
