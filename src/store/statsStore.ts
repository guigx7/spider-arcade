import { create } from 'zustand'
import { emptyStats, readStats, type StatsData } from '../modes/ledger.ts'
import { load, save } from '../services/storage.ts'

export {
  addClassic, arcadeKey, betterDaily, dailyStreak, EMPTY_ARCADE, emptyStats,
  type ArcadeStats, type DailyResult, type DifficultyStats, type GameResult, type Records, type RunRecord, type StatsData,
} from '../modes/ledger.ts'

interface StatsStore extends StatsData {
  /** Corrida de um Arcade antigo, descartada: conta só como jogada. */
  recordLegacyArcade(): void
  clear(): void
  /** Relê do armazenamento: outra conta entrou ou saiu. */
  reload(): void
}

const pick = ({ classic, daily, arcade, arcadeBy, arcadeLog }: StatsData): StatsData => ({ classic, daily, arcade, arcadeBy, arcadeLog })

/** Recordes e totais. Quem soma as partidas é o ledger, pela progressStore. */
export const useStats = create<StatsStore>()((set) => ({
  ...readStats(load('stats')),
  recordLegacyArcade() {
    set((s) => ({ arcade: { ...s.arcade, played: s.arcade.played + 1 } }))
  },
  clear: () => { set(emptyStats()) },
  reload: () => { set(readStats(load('stats'))) },
}))

useStats.subscribe((s) => { save('stats', pick(s)) })
export const statsNow = (): StatsData => pick(useStats.getState())
