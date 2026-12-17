import { useState } from 'react'
import { dailyConfig, dateKey } from '../../modes/daily'
import { loadSession } from '../../services/sessionStorage'
import { started, useGame } from '../../store/gameStore'
import { dailyStreak, useStats } from '../../store/statsStore'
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

/** Cinco semanas, fechando na atual. */
function lastWeeks(): Date[] {
  const end = new Date()
  end.setDate(end.getDate() + (6 - end.getDay()))
  return Array.from({ length: 35 }, (_, i) => {
    const d = new Date(end)
    d.setDate(end.getDate() - 34 + i)
    return d
  })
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

  const days = lastWeeks()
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
          <p className="streak"><PixelIcon name="flame" /> {streak > 0 ? `${plural(streak, 'dia seguido', 'dias seguidos')}` : 'Nenhum dia seguido ainda'}</p>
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
        <section className="panel">
          <h2>Últimas semanas</h2>
          <ol className="calendar">
            {WEEKDAYS.map((d) => <li key={d} className="calendar-head" aria-hidden="true">{d.slice(0, 3)}</li>)}
            {days.map((d) => {
              const key = dateKey(d)
              const r = daily[key]
              const state = r?.won ? 'won' : key === today ? 'today' : key > today ? 'future' : 'missed'
              return (
                <li key={key} data-state={state} aria-label={`${longDate(key)}: ${r?.won ? `vencido com ${r.score} pontos` : state === 'today' ? 'em aberto' : state === 'future' ? 'ainda não chegou' : 'sem vitória'}`}>
                  {d.getDate()}
                </li>
              )
            })}
          </ol>
        </section>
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
