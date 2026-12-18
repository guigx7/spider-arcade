import { create } from 'zustand'

export type BannerTone = 'reward' | 'primary' | 'select' | 'danger'
export interface Banner { readonly id: number; readonly text: string; readonly sub?: string; readonly tone: BannerTone; readonly big?: boolean }

/** Quanto uma faixa fica na tela, em ms. */
export const BANNER_MS = 1500

let next = 1
/** Faixa de impacto que atravessa a mesa nos grandes momentos. */
export const useBanner = create<{ shown: Banner | null; show(text: string, tone?: BannerTone, sub?: string, big?: boolean): void; clear(id: number): void }>()((set, get) => ({
  shown: null,
  show: (text, tone = 'reward', sub, big) => { set({ shown: { id: next++, text, tone, ...(sub ? { sub } : {}), ...(big ? { big } : {}) } }) },
  clear: (id) => { if (get().shown?.id === id) set({ shown: null }) },
}))
