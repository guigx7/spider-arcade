import { createBot } from '../game/bot'
import { useAccount } from '../store/accountStore'
import { useBoard } from '../store/boardStore'
import { useGame } from '../store/gameStore'
import { snapshotOf } from '../store/session'
import { useSettings } from '../store/settingsStore'
import { useStats } from '../store/statsStore'
import { useUi } from '../store/uiStore'
import { useProgress } from '../store/progressStore'
import { useStage } from '../store/stageStore'

/** Ganchos para dirigir o jogo em testes manuais e automatizados. Fora do build de produção. */
const bridge = {
  useAccount, useStage, useBoard, useGame, useProgress, useSettings, useStats, useUi,
  /** Joga sozinho até `steps` ações ou até o fim. */
  async autoplay(steps = 2000, wait = 0): Promise<number> {
    const bot = createBot()
    let n = 0
    if (useGame.getState().session?.kind === 'arcade') useGame.getState().beginRound()
    for (; n < steps; n++) {
      const { session, dispatch } = useGame.getState()
      if (session?.status !== 'playing') break
      const action = bot(snapshotOf(session).table)
      if (!action || dispatch(action) !== null) break
      if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    }
    return n
  },
}
Object.assign(window, { __spidercade: bridge })
