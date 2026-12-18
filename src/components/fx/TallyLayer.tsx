import { useEffect, useState } from 'react'
import { PERKS } from '../../modes/arcade/catalog'
import type { TallyStep } from '../../modes/arcade/types'
import { play } from '../../services/audio'
import { isReduced } from '../../store/settingsStore'
import { TALLY, tallyLength, useTally, type ShownTally } from '../../store/tallyStore'
import { formatNumber } from '../../utils/format'
import { PerkIcon } from '../game/arcadeIcons'
import { PixelIcon } from '../ui/PixelIcon'

const SOURCE_NAME = { rush: 'Pressa', spark: 'Faísca' } as const
const stepLabel = (s: TallyStep) =>
  s.op === 'chips' ? `+${formatNumber(s.value)}` : s.op === 'mult' ? `+${formatNumber(s.value)}` : `×${formatNumber(s.value)}`
const mult = (n: number) => formatNumber(Math.round(n * 100) / 100)

/**
 * Conta de uma sequência: fichas × mult sobre a coluna, cada talento entra na
 * ordem da fileira e o total sai no fim. Não bloqueia a mesa.
 */
export function TallyLayer() {
  const shown = useTally((s) => s.shown)
  return shown ? <TallyPanel key={shown.id} shown={shown} /> : null
}

function TallyPanel({ shown }: { shown: ShownTally }) {
  const clear = useTally((s) => s.clear)
  const [stage, setStage] = useState(() => (isReduced() ? shown.event.steps.length + 1 : 0))

  useEffect(() => {
    const { steps } = shown.event
    const timers: ReturnType<typeof setTimeout>[] = []
    const at = (ms: number, fn: () => void) => { timers.push(setTimeout(fn, ms)) }
    if (!isReduced()) {
      steps.forEach((_, i) => { at(TALLY.intro + i * TALLY.step, () => { setStage(i + 1); play('gain', 3 + i * 2) }) })
      at(TALLY.intro + steps.length * TALLY.step, () => { setStage(steps.length + 1); play('reward') })
    }
    at(tallyLength(steps.length), () => { clear(shown.id) })
    return () => { timers.forEach(clearTimeout) }
  }, [shown, clear])

  const { event } = shown
  const done = event.steps.slice(0, stage)
  const now = done.at(-1)
  const chips = now?.chips ?? event.chips
  const multNow = now?.mult ?? event.mult
  const finished = stage > event.steps.length
  const active = stage > 0 && !finished ? event.steps[stage - 1] : undefined
  // Mantém o painel dentro da tela.
  const x = Math.min(innerWidth - 170, Math.max(170, shown.x))
  const y = Math.max(innerHeight * 0.34, Math.min(innerHeight - 160, shown.y - 40))
  return (
    <div className="run-tally" style={{ left: x, top: y }} aria-hidden="true" data-done={finished || undefined}>
      <div className="run-tally-sum">
        <span className="run-tally-box" data-kind="chips" key={`c${chips}`}><small>fichas</small>{formatNumber(chips)}</span>
        <b>×</b>
        <span className="run-tally-box" data-kind="mult" key={`m${multNow}`}><small>mult</small>{mult(multNow)}</span>
      </div>
      <ul className="run-tally-steps">
        {done.map((s, i) => (
          <li key={i} data-op={s.op} data-active={s === active || undefined}>
            {s.source in PERKS ? <PerkIcon id={s.source as keyof typeof PERKS} /> : <PixelIcon name={s.source === 'spark' ? 'bolt' : 'flame'} />}
            <span>{stepLabel(s)}</span>
            <em>{s.source in PERKS ? PERKS[s.source as keyof typeof PERKS].name : SOURCE_NAME[s.source as 'rush' | 'spark']}</em>
          </li>
        ))}
      </ul>
      {finished && <p className="run-tally-total">{formatNumber(event.total)}</p>}
    </div>
  )
}
