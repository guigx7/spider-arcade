import { useEffect, useRef, useState } from 'react'
import { kick } from '../../animation/energy'
import { jolt } from '../../animation/layout'
import { burst, webRing } from '../../animation/particles'
import { PERKS } from '../../modes/arcade/catalog'
import type { TallyStep } from '../../modes/arcade/types'
import { play } from '../../services/audio'
import { isReduced, useSettings } from '../../store/settingsStore'
import { TALLY, tallyLength, useTally, type ShownTally } from '../../store/tallyStore'
import { THEMES } from '../../themes/themes'
import { formatNumber } from '../../utils/format'
import { PerkIcon } from '../game/arcadeIcons'
import { PixelIcon } from '../ui/PixelIcon'

const SOURCE_NAME = { rush: 'Pressa', spark: 'Faísca' } as const
const SUIT_NAME = { spades: 'espadas', hearts: 'copas', diamonds: 'ouros', clubs: 'paus' } as const
const nameOf = (s: TallyStep) => (s.source in PERKS ? PERKS[s.source as keyof typeof PERKS].name : SOURCE_NAME[s.source as 'rush' | 'spark'])
const valueOf = (s: TallyStep) => (s.op === 'chips' ? `+${formatNumber(s.value)} fichas` : s.op === 'mult' ? `+${formatNumber(s.value)} mult` : `×${formatNumber(s.value)} mult`)
const short = (s: TallyStep) => (s.op === 'times' ? `×${formatNumber(s.value)}` : `+${formatNumber(s.value)}`)
const mult = (n: number) => formatNumber(Math.round(n * 10) / 10)
const color = (name: string) => THEMES[useSettings.getState().theme].css[name] as string

function center(selector: string, fallback: { x: number; y: number }, dy = 0.5) {
  const r = document.querySelector(selector)?.getBoundingClientRect()
  return r ? { x: r.left + r.width / 2, y: r.top + r.height * dy } : fallback
}

export function TallyLayer() {
  const shown = useTally((s) => s.shown)
  return shown ? <TallyPanel key={shown.id} shown={shown} /> : null
}

type Phase = 'steps' | 'total' | 'fly'

/**
 * Conta de uma sequência, no meio da mesa: fichas × mult, cada talento entra em
 * ordem e bate na caixa que mexe, o total explode e voa até o placar.
 */
function TallyPanel({ shown }: { shown: ShownTally }) {
  const clear = useTally((s) => s.clear)
  const { event } = shown
  const n = event.steps.length
  const reduced = isReduced()
  const [stage, setStage] = useState(reduced ? n : 0)
  const [phase, setPhase] = useState<Phase>(reduced ? 'total' : 'steps')
  const ref = useRef<HTMLDivElement>(null)
  const [at] = useState(() => center('.board', { x: innerWidth / 2, y: innerHeight * 0.4 }, 0.36))

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = []
    const later = (ms: number, fn: () => void) => { timers.push(setTimeout(fn, ms)) }
    if (!reduced) {
      play('combo', 2)
      event.steps.forEach((s, i) => {
        later(TALLY.intro + i * TALLY.step, () => {
          setStage(i + 1)
          play('gain', 4 + i * 2)
          // O talento salta na barra no instante em que entra na conta.
          document.querySelector(`.perk-icons [data-perk="${s.source}"]`)?.animate(
            [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-9px) scale(1.45) rotate(-10deg)', filter: 'brightness(1.6)' }, { transform: 'translateY(0) scale(1)' }],
            { duration: 380, easing: 'cubic-bezier(0.3, 1.6, 0.5, 1)' },
          )
        })
      })
      const total = TALLY.intro + n * TALLY.step
      later(total, () => {
        setPhase('total')
        kick(3)
        play('milestone', Math.min(12, n * 2))
        jolt()
        const p = center('.run-tally-total', at)
        const fire = [color('--reward'), color('--danger'), '#fff6dc']
        webRing(p.x, p.y, color('--reward'), 230, 0.7)
        burst({ ...p, count: 46, colors: fire, speed: 430, size: 10, life: 0.9, gravity: 380 })
      })
      later(total + TALLY.total + TALLY.hold, () => {
        // O total voa até o placar de pontos.
        const from = center('.run-tally-total', at)
        const to = center('.meter-score', { x: innerWidth - 200, y: 40 })
        ref.current?.style.setProperty('--fly-x', `${to.x - from.x}px`)
        ref.current?.style.setProperty('--fly-y', `${to.y - from.y}px`)
        setPhase('fly')
      })
      later(tallyLength(n) - 60, () => {
        const to = center('.meter-score', { x: innerWidth - 200, y: 40 })
        play('reward')
        burst({ ...to, count: 24, colors: [color('--primary'), color('--reward'), '#fff6dc'], speed: 240, size: 7, life: 0.6, gravity: 300 })
        document.querySelector('.meter-score')?.animate(
          [{ transform: 'scale(1.18) rotate(-2deg)', borderColor: color('--reward') }, { transform: 'scale(1)' }],
          { duration: 380, easing: 'cubic-bezier(0.3, 1.6, 0.5, 1)' },
        )
      })
    }
    later(reduced ? 1600 : tallyLength(n), () => { clear(shown.id) })
    return () => { timers.forEach(clearTimeout) }
  }, [shown.id, event, n, reduced, at, clear])

  const done = event.steps.slice(0, stage)
  const now = done.at(-1)
  const chips = now?.chips ?? event.chips
  const multNow = now?.mult ?? event.mult
  const active = phase === 'steps' && stage > 0 ? event.steps[stage - 1] : undefined
  const x = Math.min(innerWidth - 190, Math.max(190, at.x))
  const y = Math.max(150, at.y)
  return (
    <div ref={ref} className="run-tally" style={{ left: x, top: y }} aria-hidden="true" data-phase={phase}>
      <div className="run-tally-card">
        <p className="run-tally-head">Sequência de {SUIT_NAME[event.suit]}</p>
        <div className="run-tally-sum">
          <span className="run-tally-box" data-kind="chips" data-hit={active?.op === 'chips' || undefined} key={`c${chips}`}>{formatNumber(chips)}<small>fichas</small></span>
          <b>×</b>
          <span className="run-tally-box" data-kind="mult" data-hit={(active && active.op !== 'chips') || undefined} key={`m${multNow}`}>{mult(multNow)}<small>mult</small></span>
        </div>
        <p className="run-tally-call" key={`a${stage}`}>
          {active
            ? <>{active.source in PERKS ? <PerkIcon id={active.source as keyof typeof PERKS} /> : <PixelIcon name={active.source === 'spark' ? 'bolt' : 'flame'} />}<b>{nameOf(active)}</b><span data-op={active.op}>{valueOf(active)}</span></>
            : n === 0 ? <span>Sem talentos na conta</span> : <span>&nbsp;</span>}
        </p>
        {n > 0 && (
          <ul className="run-tally-steps">
            {event.steps.map((s, i) => (
              <li key={i} data-op={s.op} data-on={i < stage || undefined} data-active={s === active || undefined}>
                {s.source in PERKS ? <PerkIcon id={s.source as keyof typeof PERKS} /> : <PixelIcon name={s.source === 'spark' ? 'bolt' : 'flame'} />}
                <span>{short(s)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {phase !== 'steps' && <p className="run-tally-total">{formatNumber(event.total)}</p>}
    </div>
  )
}
