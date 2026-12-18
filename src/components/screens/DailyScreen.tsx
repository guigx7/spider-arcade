import { useEffect, useState, type CSSProperties } from 'react'
import { dailyConfig, dateKey } from '../../modes/daily'
import { loadSession } from '../../services/sessionStorage'
import { started, useGame } from '../../store/gameStore'
import { dailyStreak, useStats, type StatsData } from '../../store/statsStore'
import { useUi } from '../../store/uiStore'
import { DIFFICULTY_NAME, formatNumber, formatTime, longDate, plural, suitsLabel } from '../../utils/format'
import { Button } from '../ui/Button'
import { ScreenFrame } from '../ui/ScreenFrame'
import { PixelIcon } from '../ui/PixelIcon'

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

function savedToday(today: string) {
  const s = loadSession('daily')
  return s?.session.kind === 'daily' && s.session.date === today && started(s.session) ? s : null
}

/** Dias do mês de `ref`, com casas vazias antes do dia 1 para alinhar a semana (domingo primeiro). */
function monthGrid(ref: Date): (Date | null)[] {
  const first = new Date(ref.getFullYear(), ref.getMonth(), 1)
  const count = new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate()
  return [
    ...Array.from({ length: first.getDay() }, () => null),
    ...Array.from({ length: count }, (_, i) => new Date(ref.getFullYear(), ref.getMonth(), i + 1)),
  ]
}

/** Maior sequência de dias vencidos já feita. */
function bestStreak(daily: StatsData['daily']): number {
  const days = Object.keys(daily).filter((k) => daily[k]?.won).toSorted()
  let best = 0
  let run = 0
  let prev = NaN
  for (const key of days) {
    const t = Date.parse(`${key}T12:00`) / 86_400_000
    run = Math.round(t - prev) === 1 ? run + 1 : 1
    best = Math.max(best, run)
    prev = t
  }
  return best
}

/** Leve giro de carimbo, sempre o mesmo para o mesmo dia. */
const tilt = (day: number) => ((day * 37) % 21) - 10

const stampKey = (key: string) => `spidercade:stamped:${key}`

function shouldSlam(key: string, won: boolean): boolean {
  if (!won) return false
  try { return sessionStorage.getItem(stampKey(key)) === null } catch { return false }
}

/* ---------- Chama em pixel art ---------- */

const FLAME = [
  '.....o......',
  '.....oo.....',
  '....ooo.....',
  '....oooo..o.',
  '...ooomoo.o.',
  '..oooommoooo',
  '..ooommmmooo',
  '.oooommmmmoo',
  '.ooommcmmmoo',
  '.oommcccmmoo',
  '.oommcccmmo.',
  '..ommcccmmo.',
  '..oommcmmoo.',
  '...oooooooo.',
]
const MIRROR = FLAME.map((row) => [...row].reverse().join(''))
const EMBER = [
  '............',
  '.....h......',
  '...gghgg....',
  '..gghhhggg..',
  '.gggggggggg.',
]

/** Um path por cor: cada caractere vira um quadradinho de 1×1. */
function pixels(rows: readonly string[], char: string, dy = 0): string {
  let d = ''
  rows.forEach((row, y) => {
    [...row].forEach((c, x) => { if (c === char) d += `M${x} ${y + dy}h1v1h-1z` })
  })
  return d
}

function FlameFrame({ rows, className }: { rows: readonly string[]; className: string }) {
  return (
    <g className={className}>
      <path d={pixels(rows, 'o')} className="flame-outer" />
      <path d={pixels(rows, 'm')} className="flame-mid" />
      <path d={pixels(rows, 'c')} className="flame-core" />
    </g>
  )
}

type FlameTier = 0 | 1 | 2 | 3
const tierOf = (streak: number): FlameTier => (streak >= 7 ? 3 : streak >= 3 ? 2 : streak >= 1 ? 1 : 0)

function StreakFlame({ streak, best }: { streak: number; best: number }) {
  const tier = tierOf(streak)
  return (
    <div className="ember-block" data-tier={tier}>
      <div className="ember-art" aria-hidden="true">
        <svg viewBox="0 0 12 14" shapeRendering="crispEdges">
          {tier === 0
            ? (
              <g>
                <path d={pixels(EMBER, 'g', 9)} className="ember-ash" />
                <path d={pixels(EMBER, 'h', 9)} className="ember-glow" />
              </g>
            )
            : (
              <g className="flame-sway">
                <FlameFrame rows={FLAME} className="flame-a" />
                <FlameFrame rows={MIRROR} className="flame-b" />
              </g>
            )}
        </svg>
        {tier === 3 && Array.from({ length: 5 }, (_, i) => <i key={i} className="spark" style={{ '--i': i } as CSSProperties} />)}
      </div>
      <div className="ember-text">
        {streak > 0
          ? <p className="ember-count">{plural(streak, 'dia seguido', 'dias seguidos')}</p>
          : <p className="ember-count">Brasa apagada</p>}
        <p className="ember-note">
          {streak === 0
            ? 'Vença o desafio de hoje para acender a chama.'
            : best > streak ? `Recorde: ${plural(best, 'dia', 'dias')}` : streak > 1 ? 'É o seu recorde!' : 'Volte amanhã para manter a chama acesa.'}
        </p>
      </div>
    </div>
  )
}

/* ---------- Calendário do mês ---------- */

function MonthCalendar({ daily, today }: { daily: StatsData['daily']; today: string }) {
  const now = new Date(`${today}T12:00`)
  const cells = monthGrid(now)
  const [slam] = useState(() => shouldSlam(today, Boolean(daily[today]?.won)))
  useEffect(() => {
    if (!slam) return
    try { sessionStorage.setItem(stampKey(today), '1') } catch { /* sem sessionStorage, só não lembra */ }
  }, [slam, today])

  const monthName = now.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  const title = monthName.charAt(0).toUpperCase() + monthName.slice(1)
  const keys = cells.flatMap((d) => (d ? [dateKey(d)] : []))
  const won = keys.filter((k) => daily[k]?.won).length
  const lost = keys.filter((k) => daily[k] && !daily[k].won).length
  const summary = `${title}: ${plural(won, 'dia vencido', 'dias vencidos')}${lost ? `, ${plural(lost, 'dia jogado sem vitória', 'dias jogados sem vitória')}` : ''}. Hoje é dia ${now.getDate()}.`

  let order = 0
  return (
    <section className="panel month-panel">
      <h2>{title}</h2>
      <ol className="month" data-slam={slam || undefined} aria-label={summary}>
        {WEEKDAYS.map((d) => <li key={d} className="month-head" aria-hidden="true">{d.slice(0, 3)}</li>)}
        {cells.map((d, i) => {
          if (!d) return <li key={`blank-${i}`} className="month-blank" aria-hidden="true" />
          const key = dateKey(d)
          const r = daily[key]
          const state = r?.won ? 'won' : r ? 'lost' : key > today ? 'future' : key === today ? 'open' : 'missed'
          const isToday = key === today
          const fresh = isToday && slam
          const label = `${longDate(key)}${isToday ? ' (hoje)' : ''}: ${
            state === 'won' ? `vencido com ${formatNumber(r?.score ?? 0)} pontos`
              : state === 'lost' ? 'jogado, sem vitória'
                : state === 'open' ? 'em aberto' : state === 'future' ? 'ainda não chegou' : 'não jogado'}`
          return (
            <li key={key} data-state={state} data-today={isToday || undefined} aria-label={label}>
              <span className="month-num">{d.getDate()}</span>
              {state === 'won' && (
                <span
                  className="stamp"
                  data-fresh={fresh || undefined}
                  style={{ '--rot': `${tilt(d.getDate())}deg`, '--i': fresh ? 0 : order++ } as CSSProperties}
                  aria-hidden="true"
                >
                  <PixelIcon name="check" />
                </span>
              )}
              {fresh && Array.from({ length: 6 }, (_, j) => <i key={j} className="dust" style={{ '--j': j } as CSSProperties} aria-hidden="true" />)}
              {state === 'lost' && <span className="month-mark" aria-hidden="true">×</span>}
            </li>
          )
        })}
      </ol>
      <ul className="month-legend" aria-hidden="true">
        <li><span className="stamp stamp-mini"><PixelIcon name="check" /></span> vencido</li>
        <li><span className="month-mark">×</span> sem vitória</li>
        <li><span className="legend-today" /> hoje</li>
      </ul>
    </section>
  )
}

export function DailyScreen() {
  const daily = useStats((s) => s.daily)
  const { navigate, ask } = useUi.getState()
  const today = dateKey()
  const config = dailyConfig(today)
  const result = daily[today]
  const [saved] = useState(() => savedToday(today))
  const streak = dailyStreak(daily, new Date(), dateKey)

  const begin = () => { navigate('game', () => { useGame.getState().startDaily() }) }
  const goOn = () => { if (useGame.getState().resume('daily')) navigate('game') }

  const best = bestStreak(daily)
  const history = Object.entries(daily).toSorted(([a], [b]) => b.localeCompare(a)).slice(0, 8)

  return (
    <ScreenFrame title="Desafio diário" lead="Um baralho por dia, igual para todo mundo. Vale a sua melhor tentativa.">
      <div className="daily">
        <section className="panel daily-today">
          <h2>{longDate(today)}</h2>
          <p className="daily-level">{DIFFICULTY_NAME[config.suits]}, {suitsLabel(config.suits)}</p>
          {result?.won
            ? (
              <dl className="facts">
                <div><dt>Recorde do dia</dt><dd>{formatNumber(result.score)}</dd></div>
                <div><dt>Tempo</dt><dd>{formatTime(result.time)}</dd></div>
                <div><dt>Movimentos</dt><dd>{formatNumber(result.moves)}</dd></div>
              </dl>
            )
            : <p>Vença hoje para marcar o dia no calendário.</p>}
          <StreakFlame streak={streak} best={best} />
          <div className="actions">
            {saved && <Button tone="select" icon={<PixelIcon name="play" />} onClick={goOn}>Continuar em {formatTime(saved.elapsed)}</Button>}
            <Button
              tone="reward"
              icon={saved || result ? <PixelIcon name="restart" /> : <PixelIcon name="play" />}
              onClick={() => {
                if (saved) ask({ title: 'Recomeçar o desafio?', text: 'O andamento de hoje será perdido. Seu recorde do dia continua.', yes: 'Recomeçar', onYes: begin })
                else begin()
              }}
            >
              {saved ? 'Recomeçar' : result ? 'Jogar de novo' : 'Jogar o de hoje'}
            </Button>
          </div>
        </section>
        <MonthCalendar daily={daily} today={today} />
        <section className="panel daily-history">
          <h2>Resultados</h2>
          {history.length === 0
            ? <p>Seus resultados aparecem aqui depois da primeira vitória.</p>
            : (
              <table>
                <thead><tr><th>Dia</th><th>Pontos</th><th>Tempo</th><th>Movimentos</th></tr></thead>
                <tbody>
                  {history.map(([key, r]) => (
                    <tr key={key}>
                      <td>{new Date(`${key}T12:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</td>
                      <td>{formatNumber(r.score)}</td><td>{formatTime(r.time)}</td><td>{formatNumber(r.moves)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </section>
      </div>
    </ScreenFrame>
  )
}
