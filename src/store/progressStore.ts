import { create } from 'zustand'
import { ACHIEVEMENTS, decksBetween, levelOf, type AchievementId } from '../modes/progress.ts'
import type { DeckId } from '../art/cardArt.ts'
import { isRecord, load, save } from '../services/storage.ts'

/** O que uma partida rendeu: a tela de vitória anima de `before` até `after`. */
export interface Award {
  readonly gained: number
  readonly before: number
  readonly after: number
  readonly decks: readonly DeckId[]
  readonly achievements: readonly AchievementId[]
}

interface ProgressStore {
  readonly xp: number
  readonly achievements: readonly AchievementId[]
  /** Conquistas recém-ganhas esperando o selo aparecer. */
  readonly queue: readonly AchievementId[]
  award(xp: number, achievements?: readonly AchievementId[]): Award
  /** Conquista no meio da partida: entra na fila do selo na hora. */
  unlock(id: AchievementId): void
  shift(): void
}

function restore(): { xp: number; achievements: AchievementId[] } {
  const raw = load('progress')
  if (!isRecord(raw)) return { xp: 0, achievements: [] }
  const xp = typeof raw['xp'] === 'number' && Number.isFinite(raw['xp']) && raw['xp'] >= 0 ? raw['xp'] : 0
  const list = Array.isArray(raw['achievements']) ? raw['achievements'] : []
  return { xp, achievements: list.filter((a): a is AchievementId => typeof a === 'string' && Object.hasOwn(ACHIEVEMENTS, a)) }
}

export const useProgress = create<ProgressStore>()((set, get) => ({
  ...restore(),
  queue: [],
  award(xp, list = []) {
    const { xp: before, achievements } = get()
    const fresh = [...new Set(list)].filter((a) => !achievements.includes(a))
    const after = before + Math.max(0, Math.round(xp))
    set({ xp: after, achievements: [...achievements, ...fresh] })
    return { gained: after - before, before, after, decks: decksBetween(levelOf(before).level, levelOf(after).level), achievements: fresh }
  },
  unlock(id) {
    const { achievements, queue } = get()
    if (achievements.includes(id)) return
    set({ achievements: [...achievements, id], queue: [...queue, id] })
  },
  shift() { set((s) => ({ queue: s.queue.slice(1) })) },
}))

useProgress.subscribe(({ xp, achievements }) => { save('progress', { xp, achievements }) })

export const currentLevel = (): number => levelOf(useProgress.getState().xp).level
