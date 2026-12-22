import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { kick } from '../../animation/energy'
import { burst } from '../../animation/particles'
import { backUrl } from '../../art/sprites'
import { CONSUMABLES } from '../../modes/arcade/content'
import type { ConsumableId } from '../../modes/arcade/types'
import { play } from '../../services/audio'
import { isReduced, useSettings } from '../../store/settingsStore'
import { useStage } from '../../store/stageStore'
import { THEMES } from '../../themes/themes'
import { ConsumableIcon } from '../game/arcadeIcons'
import { BOSS_HD, DealerPortrait } from '../game/BossPortrait'

type Phase = 'drop' | 'open' | 'fly'
const color = (name: string) => THEMES[useSettings.getState().theme].css[name] as string

/**
 * Poder novo: a aranha da casa desce com uma carta fechada, a carta vira e
 * mostra o poder, ela solta e sobe, e a carta voa até o espaço do poder, que
 * até ali estava vazio.
 */
export function PowerReveal({ id, power }: { id: number; power: ConsumableId }) {
  const theme = useSettings((s) => s.theme)
  const deck = useSettings((s) => s.deck)
  const [reduced] = useState(isReduced)
  const [phase, setPhase] = useState<Phase>(reduced ? 'open' : 'drop')
  const card = useRef<HTMLDivElement>(null)
  const info = CONSUMABLES[power]

  useEffect(() => {
    const timers: number[] = []
    const later = (ms: number, fn: () => void) => { timers.push(window.setTimeout(fn, ms)) }
    const { done, expect } = useStage.getState()
    const land = () => { expect(null); done(id) }
    if (reduced) {
      later(1500, land)
      return () => { timers.forEach(clearTimeout) }
    }
    play('power')
    later(860, () => {
      setPhase('open')
      play('flip')
      kick(1.6)
    })
    later(1040, () => {
      play('milestone', 5)
      const r = card.current?.getBoundingClientRect()
      if (r) burst({ x: r.left + r.width / 2, y: r.top + r.height / 2, count: 40, colors: [color('--reward'), color('--selected'), '#fff6dc', color('--primary')], speed: 460, size: 9, life: 0.9, gravity: 420 })
    })
    const target = () => document.querySelector('.power[data-arriving]') ?? document.querySelector('.powers')
    later(2650, () => {
      const from = card.current?.getBoundingClientRect(), to = target()?.getBoundingClientRect()
      if (from && to) {
        card.current?.style.setProperty('--fly-x', `${to.left + to.width / 2 - from.left - from.width / 2}px`)
        card.current?.style.setProperty('--fly-y', `${to.top + to.height / 2 - from.top - from.height / 2}px`)
      }
      setPhase('fly')
      play('select')
    })
    later(3120, () => {
      const slot = target()
      const r = slot?.getBoundingClientRect()
      expect(null)
      play('reward')
      if (r) burst({ x: r.left + r.width / 2, y: r.top + r.height / 2, count: 24, colors: [color('--reward'), '#fff6dc'], speed: 240, size: 7, life: 0.6, gravity: 300 })
      slot?.animate([{ transform: 'scale(1.35)', filter: 'brightness(1.8)' }, { transform: 'scale(0.94)', filter: 'none' }, { transform: 'scale(1)' }], { duration: 420, easing: 'steps(8)' })
    })
    later(3300, () => { done(id) })
    return () => { timers.forEach(clearTimeout) }
  }, [id, reduced])

  const small = window.innerWidth < 640 || window.innerHeight < 620
  return (
    <div className="power-reveal" data-phase={phase} data-still={reduced || undefined} data-small={small || undefined} aria-hidden="true">
      <i className="power-rays" />
      <div className="power-rig" style={{ '--rig': `${BOSS_HD * (small ? 1 : 1.5)}px` } as CSSProperties}>
        <i className="thread" />
        <DealerPortrait scale={small ? 1 : 1.5} />
      </div>
      <div ref={card} className="power-card">
        <div className="power-card-back" style={{ backgroundImage: `url(${backUrl(theme, deck)})` }} />
        <div className="power-card-front">
          <small>Poder novo</small>
          <span className="power-card-icon"><ConsumableIcon id={power} /></span>
          <strong>{info.name}</strong>
          <p>{info.text}</p>
        </div>
      </div>
    </div>
  )
}
