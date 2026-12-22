import { useState } from 'react'
import { ACHIEVEMENT_IDS, type AchievementId } from '../../modes/achievements'
import { dailyStreak, totalsOf } from '../../modes/ledger'
import { frameOf, type FrameId } from '../../modes/prizes'
import { levelOf } from '../../modes/progress'
import { ApiFail } from '../../services/api'
import { useProgress } from '../../store/progressStore'
import { useStats } from '../../store/statsStore'

export const useFrame = (xp: number): FrameId => frameOf(levelOf(xp).level)

/** Envia um formulário: guarda o erro no campo certo e trava o botão enquanto espera. */
export function useSend() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ field: string; text: string } | null>(null)
  const run = async (work: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try { await work() } catch (e) {
      setError(e instanceof ApiFail ? { field: e.field ?? '', text: e.message } : { field: '', text: 'Algo falhou. Tente de novo.' })
    } finally { setBusy(false) }
  }
  return { busy, run, error, clear: () => { setError(null) }, at: (field: string) => (error?.field === field ? error.text : undefined) }
}

/** Quanto falta para as conquistas que andam aos poucos. */
export function useGoals(): Partial<Record<AchievementId, readonly [number, string]>> {
  const stats = useStats()
  const { extra, best, achievements } = useProgress()
  const won = totalsOf({ stats, extra }).won
  const streak = dailyStreak(stats.daily, new Date())
  const others = ACHIEVEMENT_IDS.filter((id) => id !== 'queen' && id in achievements).length
  const goal = (n: number, max: number, text: string) => [Math.min(1, n / max), text] as const
  return {
    hundred: goal(won, 100, `${won} de 100`),
    'daily-three': goal(streak, 3, `${Math.min(streak, 3)} de 3`),
    'daily-seven': goal(streak, 7, `${Math.min(streak, 7)} de 7`),
    trance: goal(best.rhythm, 15, `Melhor: ${best.rhythm} de 15`),
    'four-suits': goal(best.fourSuitRuns, 8, `Melhor: ${best.fourSuitRuns} de 8 sequências`),
    queen: goal(others, ACHIEVEMENT_IDS.length - 1, `${others} de ${ACHIEVEMENT_IDS.length - 1}`),
  }
}
