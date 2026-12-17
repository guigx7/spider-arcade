import { Play, Swords } from 'lucide-react'
import { useState } from 'react'
import { PERK_IDS, PERKS, POWER_IDS, POWERS, ROUNDS } from '../../modes/arcade/catalog'
import { loadRun } from '../../services/sessionStorage'
import { useGame } from '../../store/gameStore'
import { useStats } from '../../store/statsStore'
import { useUi } from '../../store/uiStore'
import { formatNumber, suitsLabel } from '../../utils/format'
import { PerkIcon, PowerIcon } from '../game/arcadeIcons'
import { Button } from '../ui/Button'
import { ScreenFrame } from '../ui/ScreenFrame'

export function ArcadeScreen() {
  const stats = useStats((s) => s.arcade)
  const { navigate, ask } = useUi.getState()
  const [run] = useState(loadRun)
  const begin = () => {
    navigate('game', () => {
      if (run) useGame.getState().giveUpRun()
      useGame.getState().startArcade()
    })
  }
  return (
    <ScreenFrame title="Arcade" lead="Bata a meta de pontos antes que os movimentos acabem. São oito rodadas, e perder uma encerra a corrida.">
      <div className="arcade-home">
        <section className="panel arcade-start">
          <ol className="track" aria-label="Rodadas">
            {ROUNDS.map((r, i) => (
              <li key={i} data-state={run ? (i + 1 < run.round ? 'done' : i + 1 === run.round ? 'now' : 'next') : 'next'}>
                <b>{i + 1}</b>
                <span>{formatNumber(r.target)}</span>
                <small>{suitsLabel(r.suits)}</small>
              </li>
            ))}
          </ol>
          <div className="actions">
            {run && (
              <Button tone="select" size="lg" icon={<Play />} onClick={() => { if (useGame.getState().resume('arcade')) navigate('game') }}>
                Continuar corrida<small>Rodada {run.round}, {formatNumber(run.totalScore)} pontos</small>
              </Button>
            )}
            <Button
              tone="danger"
              size="lg"
              icon={<Swords />}
              onClick={() => {
                if (run) ask({ title: 'Abandonar a corrida?', text: `Você está na rodada ${run.round}. A corrida atual será encerrada.`, yes: 'Começar outra', onYes: begin })
                else begin()
              }}
            >
              Nova corrida<small>Começa com um poder sorteado</small>
            </Button>
          </div>
          <dl className="facts">
            <div><dt>Melhor corrida</dt><dd>{formatNumber(stats.bestScore)}</dd></div>
            <div><dt>Rodada mais alta</dt><dd>{stats.bestRound}</dd></div>
            <div><dt>Maior combo</dt><dd>{stats.bestCombo}</dd></div>
            <div><dt>Corridas vencidas</dt><dd>{stats.cleared}</dd></div>
          </dl>
        </section>
        <section className="panel">
          <h2>Como se pontua</h2>
          <ul className="plain-list">
            <li>Ligar cartas do mesmo naipe, revelar cartas e completar sequências dá pontos.</li>
            <li>Cada jogada útil soma combo, e o combo sobe o multiplicador. Uma jogada sem efeito zera o combo.</li>
            <li>Sequência completa devolve 8 movimentos e entrega um poder, se houver espaço.</li>
            <li>Entre rodadas você escolhe uma recompensa. Cumprir o objetivo especial dá uma segunda.</li>
          </ul>
        </section>
        <section className="panel">
          <h2>Poderes</h2>
          <ul className="codex">{POWER_IDS.map((id) => <li key={id}><PowerIcon id={id} /><b>{POWERS[id].name}</b><span>{POWERS[id].text}</span></li>)}</ul>
        </section>
        <section className="panel">
          <h2>Talentos</h2>
          <ul className="codex">{PERK_IDS.map((id) => <li key={id}><PerkIcon id={id} /><b>{PERKS[id].name}</b><span>{PERKS[id].text}</span></li>)}</ul>
        </section>
      </div>
    </ScreenFrame>
  )
}
