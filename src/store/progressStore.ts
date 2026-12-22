import { create } from 'zustand'
import type { AchievementId } from '../modes/achievements.ts'
import { applyMatch, grant, readProgress, withRhythm, type Award, type Ledger, type Match, type Records } from '../modes/ledger.ts'
import { levelOf } from '../modes/progress.ts'
import { load, save } from '../services/storage.ts'
import { sendClaims, sendMatch, sendRhythm } from './outbox.ts'
import { statsNow, useStats } from './statsStore.ts'

export type { Award } from '../modes/ledger.ts'

type Progress = Omit<Ledger, 'stats'>

interface ProgressStore extends Progress {
  /** Conquistas recém-ganhas esperando o aviso aparecer. */
  readonly queue: readonly AchievementId[]
  /** Soma uma partida encerrada e põe na fila de envio. */
  record(match: Match): { readonly records: Records; readonly award: Award }
  /** Conquista no meio da partida: entra na fila do aviso na hora. */
  unlock(...ids: readonly AchievementId[]): void
  noteRhythm(rhythm: number): void
  shift(): void
  reload(): void
}

const pick = ({ xp, achievements, activity, bosses, recent, best, extra }: Progress): Progress => ({ xp, achievements, activity, bosses, recent, best, extra })
const restore = (): Progress => readProgress(load('progress'), statsNow())

export const useProgress = create<ProgressStore>()((set, get) => ({
  ...restore(),
  queue: [],
  record(match) {
    const { ledger, records, award } = applyMatch(ledgerNow(), match)
    setLedger(ledger)
    if (award.achievements.length > 0) set((s) => ({ queue: [...s.queue, ...award.achievements] }))
    sendMatch(match)
    return { records, award }
  },
  unlock(...ids) {
    const at = Date.now()
    const { ledger, fresh } = grant(ledgerNow(), ids, at)
    if (fresh.length === 0) return
    setLedger(ledger)
    set({ queue: [...get().queue, ...fresh] })
    sendClaims(fresh.filter((id) => id !== 'queen').map((id) => ({ id, at })))
  },
  noteRhythm(rhythm) {
    const now = ledgerNow()
    const next = withRhythm(now, rhythm)
    if (next === now) return
    setLedger(next)
    sendRhythm(rhythm)
  },
  shift() { set((s) => ({ queue: s.queue.slice(1) })) },
  reload() { set({ ...restore(), queue: [] }) },
}))

let last = pick(useProgress.getState())
useProgress.subscribe((s) => {
  const next = pick(s)
  // A fila do aviso também passa por aqui: só grava quando o progresso mudou.
  if ((Object.keys(next) as (keyof Progress)[]).every((k) => next[k] === last[k])) return
  last = next
  save('progress', next)
})

export const ledgerNow = (): Ledger => ({ stats: statsNow(), ...pick(useProgress.getState()) })
export function setLedger({ stats, ...progress }: Ledger): void {
  useStats.setState(stats)
  useProgress.setState(progress)
}
export const currentLevel = (): number => levelOf(useProgress.getState().xp).level
