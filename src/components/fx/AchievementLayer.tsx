import { useEffect, useState } from 'react'
import { achievement, TIER_NAME, TIER_XP, type AchievementId } from '../../modes/achievements'
import { play } from '../../services/audio'
import { useGame } from '../../store/gameStore'
import { useProgress } from '../../store/progressStore'
import { isReduced } from '../../store/settingsStore'
import { useStage } from '../../store/stageStore'
import { formatNumber } from '../../utils/format'
import { Medal } from '../account/parts'

/** Quanto dura um aviso, da descida à subida. O CSS usa o mesmo valor. */
const SHOW_MS = 5600

/**
 * Avisos de conquista, um por vez: a medalha desce pelo fio, a placa abre e
 * depois recolhe. Espera os letreiros da mesa terminarem para não disputar.
 */
export function AchievementLayer() {
  const current = useProgress((s) => s.queue[0])
  const busy = useStage((s) => s.current !== null)
  const ended = useGame((s) => s.session !== null && s.outcome !== null)
  const [shown, setShown] = useState<AchievementId | null>(null)
  // Com o resumo aberto no celular, as linhas dele já contam a novidade.
  const skip = ended && innerWidth < 1100
  // Um aviso que já começou vai até o fim, mesmo que a mesa volte a anunciar algo.
  if (current !== undefined && shown !== current && !busy && !skip) setShown(current)
  if (current === undefined && shown !== null) setShown(null)

  useEffect(() => {
    if (current !== undefined && skip && shown !== current) useProgress.getState().shift()
  }, [current, skip, shown])
  useEffect(() => {
    if (shown === null) return
    const land = setTimeout(() => { play('reward') }, isReduced() ? 0 : SHOW_MS * 0.1)
    const end = setTimeout(() => { setShown(null); useProgress.getState().shift() }, SHOW_MS)
    return () => { clearTimeout(land); clearTimeout(end) }
  }, [shown])

  if (shown === null) return null
  const { name, tier } = achievement(shown)
  return (
    <div key={shown} className="seal" data-tier={tier} data-mini={ended || undefined} role="status">
      <span className="seal-medal">
        <i className="thread" />
        {[1, 2, 3, 4, 5, 6].map((n) => <i key={n} className="spark" data-n={n} />)}
        <Medal id={shown} />
      </span>
      <div className="seal-plate"><small><span>Conquista de {TIER_NAME[tier].toLowerCase()}</span><span>+{formatNumber(TIER_XP[tier])} XP</span></small><b>{name}</b></div>
    </div>
  )
}
