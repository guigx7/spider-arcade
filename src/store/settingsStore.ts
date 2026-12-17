import { create } from 'zustand'
import { isRecord, load, save } from '../services/storage.ts'
import { DECKS, type DeckId } from '../art/cardArt.ts'
import { THEMES, type ThemeId } from '../themes/themes.ts'

export type MotionPreference = 'auto' | 'reduced' | 'full'

export interface Settings {
  readonly master: number
  readonly sfx: number
  readonly music: number
  readonly muted: boolean
  readonly crt: boolean
  readonly scanlines: number
  readonly vignette: number
  readonly grain: number
  readonly particles: number
  readonly speed: number
  readonly motion: MotionPreference
  readonly theme: ThemeId
  readonly deck: DeckId
}

export const DEFAULT_SETTINGS: Settings = {
  master: 0.8, sfx: 0.8, music: 0.3, muted: false,
  crt: true, scanlines: 0.4, vignette: 0.5, grain: 0.3,
  particles: 0.7, speed: 1, motion: 'auto', theme: 'petroleo', deck: 'claro',
}

export const SPEEDS = [
  { value: 0.6, label: 'Lenta' },
  { value: 1, label: 'Normal' },
  { value: 1.7, label: 'Rápida' },
  { value: 3, label: 'Turbo' },
] as const

function restore(): Settings {
  const raw = load('settings')
  if (!isRecord(raw)) return DEFAULT_SETTINGS
  const unit = (key: keyof Settings) => {
    const v = raw[key]
    return typeof v === 'number' && v >= 0 && v <= 1 ? v : (DEFAULT_SETTINGS[key] as number)
  }
  const flag = (key: 'muted' | 'crt') => (typeof raw[key] === 'boolean' ? raw[key] : DEFAULT_SETTINGS[key])
  return {
    master: unit('master'), sfx: unit('sfx'), music: unit('music'), muted: flag('muted'),
    crt: flag('crt'), scanlines: unit('scanlines'), vignette: unit('vignette'), grain: unit('grain'),
    particles: unit('particles'),
    speed: SPEEDS.find((s) => s.value === raw['speed'])?.value ?? DEFAULT_SETTINGS.speed,
    motion: (['auto', 'reduced', 'full'] as const).find((m) => m === raw['motion']) ?? 'auto',
    theme: typeof raw['theme'] === 'string' && raw['theme'] in THEMES ? (raw['theme'] as ThemeId) : DEFAULT_SETTINGS.theme,
    deck: typeof raw['deck'] === 'string' && Object.hasOwn(DECKS, raw['deck']) ? (raw['deck'] as DeckId) : DEFAULT_SETTINGS.deck,
  }
}

interface SettingsStore extends Settings {
  update(patch: Partial<Settings>): void
  reset(): void
}

export const useSettings = create<SettingsStore>()((set) => ({
  ...restore(),
  update: (patch) => { set(patch) },
  reset: () => { set(DEFAULT_SETTINGS) },
}))

useSettings.subscribe((s) => {
  // JSON descarta as funções da store.
  save('settings', s)
})

const media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null

export const systemPrefersReduced = (): boolean => media?.matches ?? false
export const onSystemMotionChange = (fn: () => void): (() => void) => {
  media?.addEventListener('change', fn)
  return () => { media?.removeEventListener('change', fn) }
}

/** Movimento reduzido efetivo: escolha do jogador ou, em "auto", a do sistema. */
export const isReduced = (motion: MotionPreference = useSettings.getState().motion): boolean =>
  motion === 'reduced' || (motion === 'auto' && systemPrefersReduced())
