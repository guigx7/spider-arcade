import { useEffect, useRef, useState } from 'react'
import { kick } from '../../animation/energy'
import { jolt } from '../../animation/layout'
import { burst, webRing } from '../../animation/particles'
import { ARTIFACTS } from '../../modes/arcade/artifacts'
import { entryText, formatFactor, sourceName } from '../../modes/arcade/labels'
import type { ArtifactId, ScoreEntry } from '../../modes/arcade/types'
import { play } from '../../services/audio'
import { isReduced, useSettings } from '../../store/settingsStore'
import { TALLY, tallyLength, tallySteps, useTally, type ShownTally } from '../../store/tallyStore'
import { THEMES } from '../../themes/themes'
import { formatNumber } from '../../utils/format'
import { ArtifactIcon } from '../game/arcadeIcons'
import { PixelIcon } from '../ui/PixelIcon'

const SUIT_NAME = { spades: 'espadas', hearts: 'copas', diamonds: 'ouros', clubs: 'paus' } as const
const color = (name: string) => THEMES[useSettings.getState().theme].css[name] as string

function EntryIcon({ entry }: { entry: ScoreEntry }) {
  if (entry.source in ARTIFACTS) return <ArtifactIcon id={entry.source as ArtifactId} />
  if (entry.op === 'coins') return <PixelIcon name="coin" />
  if (entry.source.startsWith('boss:') || entry.source === 'curse') return <PixelIcon name="skull" />
  return <PixelIcon name="gem" />
}

/** Valores correntes da conta depois de `n` parcelas. */
function running(base: number, entries: readonly ScoreEntry[], n: number) {
  let flat = base
  let add = 1
  let final = 1
  for (const e of entries.slice(0, n)) {
    if (e.blocked) continue
    if (e.op === 'flat') flat += e.value
    else if (e.op === 'add') add += e.value
    else if (e.op === 'final' || e.op === 'boss') final *= e.value
  }
  return { flat, mult: add * final }
}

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
 * Conta de uma sequência, no meio da mesa: pontos × mult. Cada parcela entra
 * na ordem da fileira e bate na caixa que mexe; as anuladas pelo chefe entram
 * riscadas. O total explode e voa até o placar.
 */
/** Naipe da sequência, pelo ID da primeira carta no slot (o evento leva só a conta). */
const suitOf = (event: ShownTally['event']) => event.suit

function TallyPanel({ shown }: { shown: ShownTally }) {
  const clear = useTally((s) => s.clear)
  const { event } = shown
  const { breakdown } = event
  const entries = breakdown.entries
  const n = Math.min(tallySteps(event), 10)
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
      entries.slice(0, n).forEach((s, i) => {
        later(TALLY.intro + i * TALLY.step, () => {
          setStage(i + 1)
          play(s.blocked ? 'lose' : 'gain', 4 + i * 2)
          // O artefato salta na fileira no instante em que entra na conta.
          document.querySelector(`.artifact-row [data-artifact="${s.source}"]`)?.animate(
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
  }, [shown.id, entries, n, reduced, at, clear])

  const now = running(breakdown.base, entries, phase === 'steps' ? stage : entries.length)
  const active = phase === 'steps' && stage > 0 ? entries[stage - 1] : undefined
  const suit = event.breakdown.kind === 'sequence' ? SUIT_NAME[suitOf(event)] : null
  const x = Math.min(innerWidth - 190, Math.max(190, at.x))
  const y = Math.max(150, at.y)
  return (
    <div ref={ref} className="run-tally" style={{ left: x, top: y }} aria-hidden="true" data-phase={phase}>
      <div className="run-tally-card">
        <p className="run-tally-head">{suit ? `Sequência de ${suit}` : 'Sequência'}</p>
        <div className="run-tally-sum">
          <span className="run-tally-box" data-kind="chips" data-hit={(active?.op === 'flat' && !active.blocked) || undefined} key={`c${now.flat}`}>{formatNumber(now.flat)}<small>pontos</small></span>
          <b>×</b>
          <span className="run-tally-box" data-kind="mult" data-hit={(active && !active.blocked && active.op !== 'flat' && active.op !== 'coins') || undefined} key={`m${now.mult}`}>{formatFactor(now.mult)}<small>mult</small></span>
        </div>
        <p className="run-tally-call" key={`a${stage}`}>
          {active
            ? <><EntryIcon entry={active} /><b>{sourceName(active.source)}</b><span data-op={active.op} data-blocked={active.blocked || undefined}>{active.blocked ? 'anulado' : entryText(active)}</span></>
            : entries.length === 0 ? <span>Só a base da sequência</span> : <span>&nbsp;</span>}
        </p>
        {entries.length > 0 && (
          <ul className="run-tally-steps">
            {entries.map((s, i) => (
              <li key={i} data-op={s.op} data-blocked={s.blocked || undefined} data-on={i < stage || phase !== 'steps' || undefined} data-active={s === active || undefined}>
                <EntryIcon entry={s} />
                <span>{entryText(s).replace(/ (pontos|mult|moedas?)$/, '')}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {phase !== 'steps' && <p className="run-tally-total">{formatNumber(breakdown.total)}</p>}
    </div>
  )
}
