import type { SuitCount } from '../../game/types'
import { DECK_IDS, DECKS, DIFFICULTIES, DIFFICULTY_IDS } from '../../modes/arcade/balance'
import { dateKey } from '../../modes/daily'
import { useAccount } from '../../store/accountStore'
import { dailyStreak, useStats, type DifficultyStats } from '../../store/statsStore'
import { useUi } from '../../store/uiStore'
import { DIFFICULTY_NAME, formatNumber, formatTime, suitsLabel } from '../../utils/format'
import { Button } from '../ui/Button'
import { ScreenFrame } from '../ui/ScreenFrame'
import { PixelIcon } from '../ui/PixelIcon'

const dash = (v: number | null, f: (n: number) => string = formatNumber) => (v === null ? 'Sem registro' : f(v))

const ROWS: readonly [string, (s: DifficultyStats) => string][] = [
  ['Melhor pontuação', (s) => dash(s.bestScore)],
  ['Melhor tempo', (s) => dash(s.bestTime, formatTime)],
  ['Menos movimentos', (s) => dash(s.fewestMoves)],
  ['Partidas', (s) => formatNumber(s.played)],
  ['Vitórias', (s) => formatNumber(s.won)],
  ['Sequência atual de vitórias', (s) => formatNumber(s.streak)],
  ['Maior sequência de vitórias', (s) => formatNumber(s.bestStreak)],
  ['Sequências completas', (s) => formatNumber(s.runs)],
  ['Tempo jogado', (s) => formatTime(s.time)],
]

export function StatsScreen() {
  const { classic, daily, arcade, arcadeBy, arcadeLog, clear } = useStats()
  const { ask, notify } = useUi.getState()
  const days = Object.values(daily)
  const user = useAccount((s) => s.user)
  return (
    <ScreenFrame title="Estatísticas" back="profile" lead={user ? 'Somadas de todos os seus aparelhos.' : 'Tudo fica guardado só neste navegador.'}>
      <div className="stats">
        {([1, 2, 4] as SuitCount[]).map((suits) => {
          const s = classic[suits]
          const rate = s.played === 0 ? 0 : Math.round((s.won / s.played) * 100)
          return (
            <section key={suits} className="panel">
              <h2>{DIFFICULTY_NAME[suits]} <small>{suitsLabel(suits)}</small></h2>
              <div className="rate" role="img" aria-label={`${rate}% de vitórias`}>
                <span style={{ width: `${rate}%` }} />
                <b>{rate}% de vitórias</b>
              </div>
              <dl className="stat-list">{ROWS.map(([label, read]) => <div key={label}><dt>{label}</dt><dd>{read(s)}</dd></div>)}</dl>
            </section>
          )
        })}
        <section className="panel">
          <h2>Desafio diário</h2>
          <dl className="stat-list">
            <div><dt>Dias vencidos</dt><dd>{formatNumber(days.filter((d) => d.won).length)}</dd></div>
            <div><dt>Dias seguidos</dt><dd>{formatNumber(dailyStreak(daily, new Date(), dateKey))}</dd></div>
            <div><dt>Melhor pontuação</dt><dd>{dash(days.length > 0 ? Math.max(...days.map((d) => d.score)) : null)}</dd></div>
          </dl>
        </section>
        <section className="panel">
          <h2>Arcade</h2>
          <dl className="stat-list">
            <div><dt>Melhor corrida</dt><dd>{formatNumber(arcade.bestScore)}</dd></div>
            <div><dt>Rodada mais alta</dt><dd>{arcade.bestRound}</dd></div>
            <div><dt>Melhor sequência</dt><dd>{formatNumber(arcade.bestSequence)}</dd></div>
            <div><dt>Maior cascata</dt><dd>{arcade.bestCascade}</dd></div>
            <div><dt>Infinito mais longe</dt><dd>{arcade.bestEndless > 0 ? `+${arcade.bestEndless}` : '—'}</dd></div>
            <div><dt>Corridas</dt><dd>{formatNumber(arcade.played)}</dd></div>
            <div><dt>Corridas vencidas</dt><dd>{formatNumber(arcade.cleared)}</dd></div>
            {DECK_IDS.flatMap((deck) => DIFFICULTY_IDS.map((d) => ({ deck, d, s: arcadeBy[`${deck}:${d}`] }))).filter((x) => x.s && x.s.played > 0).map(({ deck, d, s }) => (
              <div key={`${deck}:${d}`}><dt>{DECKS[deck].name}, {DIFFICULTIES[d].name}</dt><dd>{formatNumber(s?.bestScore ?? 0)}, {s?.cleared ?? 0} {s?.cleared === 1 ? 'vitória' : 'vitórias'}</dd></div>
            ))}
          </dl>
          {arcadeLog.length > 0 && (
            <>
              <h3>Últimas corridas</h3>
              <ol className="run-log">
                {arcadeLog.slice(0, 8).map((r) => (
                  <li key={`${r.seed}-${r.at}`} data-won={r.won || undefined}>
                    <b>{formatNumber(r.score)}</b>
                    <span>{DECKS[r.deck].name}, {DIFFICULTIES[r.difficulty].name}, rodada {r.round}{r.won ? ', venceu' : ''}</span>
                    <code>{r.seed}</code>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
      {!user && <Button
        icon={<PixelIcon name="trash" />}
        onClick={() => {
          ask({
            title: 'Apagar estatísticas?', text: 'Recordes, histórico diário e resultados do Arcade serão apagados. Não dá para recuperar.', yes: 'Apagar tudo',
            onYes: () => { clear(); notify('Estatísticas apagadas') },
          })
        }}
      >
        Apagar estatísticas
      </Button>}
    </ScreenFrame>
  )
}
