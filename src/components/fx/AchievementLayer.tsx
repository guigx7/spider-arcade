import { PROGRESSION } from '../../modes/progress'
import { useEffect } from 'react'
import { ACHIEVEMENTS } from '../../modes/progress'
import { play } from '../../services/audio'
import { useProgress } from '../../store/progressStore'
import { PixelIcon } from '../ui/PixelIcon'

/** Conquista ganha no meio da partida: um selo desce do topo, um por vez. */
export function AchievementLayer() {
  return PROGRESSION ? <AchievementQueue /> : null
}

function AchievementQueue() {
  const current = useProgress((s) => s.queue[0])
  useEffect(() => {
    if (!current) return
    play('reward')
    const timer = setTimeout(() => { useProgress.getState().shift() }, 2950)
    return () => { clearTimeout(timer) }
  }, [current])
  if (!current) return null
  const { name, text } = ACHIEVEMENTS[current]
  return (
    <div key={current} className="achievement-toast" role="status">
      <PixelIcon name="trophy" />
      <small>Conquista</small>
      <b>{name}</b>
      <span>{text}</span>
    </div>
  )
}
