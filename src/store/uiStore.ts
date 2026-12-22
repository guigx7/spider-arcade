import { create } from 'zustand'
import { isReduced } from './settingsStore.ts'

export type Screen = 'menu' | 'new' | 'daily' | 'arcade' | 'game' | 'stats' | 'settings' | 'help' | 'powers' | 'auth' | 'profile' | 'edit-profile' | 'achievements' | 'levels' | 'account'
export type Overlay = 'pause' | 'settings' | 'help' | 'powers' | null
export type Tone = 'info' | 'good' | 'bad' | 'reward'

export interface Toast { readonly id: number; readonly text: string; readonly tone: Tone }
export interface Confirm { readonly title: string; readonly text: string; readonly yes: string; readonly onYes: () => void }

interface UiStore {
  readonly screen: Screen
  readonly curtain: 'idle' | 'closing' | 'opening'
  readonly overlay: Overlay
  readonly confirm: Confirm | null
  readonly toast: Toast | null
  readonly announcement: string
  /** Troca de tela sob a cortina; `during` roda com a tela coberta. */
  navigate(screen: Screen, during?: () => void): void
  openOverlay(overlay: Overlay): void
  ask(confirm: Confirm | null): void
  notify(text: string, tone?: Tone): void
  dismissToast(id: number): void
  announce(text: string): void
}

export const CURTAIN_MS = 300
let timers: ReturnType<typeof setTimeout>[] = []
let nextToast = 1

export const useUi = create<UiStore>()((set, get) => ({
  screen: 'menu',
  curtain: 'idle',
  overlay: null,
  confirm: null,
  toast: null,
  announcement: '',
  navigate(screen, during) {
    timers.forEach(clearTimeout)
    const swap = () => {
      during?.()
      const from = get().screen
      set({ screen, overlay: null, confirm: null, toast: null, curtain: 'opening' })
      // O botão Voltar do celular deve levar ao menu, não fechar o jogo.
      if (screen !== 'menu' && from === 'menu') history.pushState({ spidercade: true }, '')
    }
    const open = isReduced() ? 120 : CURTAIN_MS
    set({ curtain: 'closing' })
    timers = [setTimeout(swap, open), setTimeout(() => { set({ curtain: 'idle' }) }, open * 2 + 60)]
  },
  openOverlay: (overlay) => { set(overlay === null ? { overlay } : { overlay, toast: null }) },
  ask: (confirm) => { set({ confirm }) },
  notify(text, tone = 'info') { set({ toast: { id: nextToast++, text, tone }, announcement: text }) },
  dismissToast(id) { if (get().toast?.id === id) set({ toast: null }) },
  announce: (announcement) => { set({ announcement }) },
}))
