import { useState } from 'react'
import { DIFFICULTIES, DIFFICULTY_IDS, PERK_IDS, PERKS, POWER_IDS, POWERS, ROUNDS, PERK_SLOTS } from '../../modes/arcade/catalog'
import { roundSpec } from '../../modes/arcade/run'
import type { ArcadeDifficulty } from '../../modes/arcade/types'
import { load, save } from '../../services/storage'
import { Segmented } from '../ui/Controls'
import { loadRun } from '../../services/sessionStorage'
import { useGame } from '../../store/gameStore'
import { useStats } from '../../store/statsStore'
import { useUi } from '../../store/uiStore'
import { formatNumber, suitsLabel } from '../../utils/format'
import { PerkIcon, PowerIcon } from '../game/arcadeIcons'
import { Button } from '../ui/Button'
import { ScreenFrame } from '../ui/ScreenFrame'
import { PixelIcon } from '../ui/PixelIcon'

const lastDifficulty = (): ArcadeDifficulty => {
  const raw = load('arcade:difficulty')
  return typeof raw === 'string' && raw in DIFFICULTIES ? (raw as ArcadeDifficulty) : 'normal'
}
export function ArcadeScreen() {
  const [difficulty, setDifficulty] = useState(lastDifficulty)
  const stats = useStats((s) => s.arcadeBy[difficulty])
  const { navigate, ask } = useUi.getState()
  const [run] = useState(loadRun)
  const choose = (d: ArcadeDifficulty) => { setDifficulty(d); save('arcade:difficulty', d) }
  const begin = () => {
    navigate('game', () => {
      if (run) useGame.getState().giveUpRun()
      useGame.getState().startArcade(undefined, difficulty)
    })
  }
  return (
    <ScreenFrame title="Arcade" lead="Bata a meta de pontos antes que os movimentos acabem. São oito rodadas, e perder uma encerra a corrida.">
      <div className="arcade-home">
        <section className="panel arcade-start">
          <Segmented
            label="Dificuldade"
            value={difficulty}
            onChange={choose}
            options={DIFFICULTY_IDS.map((d) => ({ value: d, label: DIFFICULTIES[d].name }))}
          />
          <p className="note difficulty-note">{DIFFICULTIES[difficulty].text}</p>
          <ol className="track" aria-label={`Rodadas no ${DIFFICULTIES[difficulty].name}`}>
            {ROUNDS.map((_, i) => roundSpec(i + 1, difficulty)).map((r, i) => (
              <li key={i} data-state={run ? (i + 1 < run.round ? 'done' : i + 1 === run.round ? 'now' : 'next') : 'next'}>
                <b>{i + 1}</b>
                <span>{formatNumber(r.target)}</span>
                <small>{suitsLabel(r.suits)}</small>
              </li>
            ))}
          </ol>
          <div className="actions">
            {run && (
              <Button tone="select" size="lg" icon={<PixelIcon name="play" />} onClick={() => { if (useGame.getState().resume('arcade')) navigate('game') }}>
                Continuar corrida<small>{DIFFICULTIES[run.difficulty].name}, rodada {run.round}, {formatNumber(run.totalScore)} pontos</small>
              </Button>
            )}
            <Button
              tone="danger"
              size="lg"
              icon={<PixelIcon name="swords" />}
              onClick={() => {
                if (run) ask({ title: 'Abandonar a corrida?', text: `Você está na rodada ${run.round}. A corrida atual será encerrada.`, yes: 'Começar outra', onYes: begin })
                else begin()
              }}
            >
              Nova corrida<small>{DIFFICULTIES[difficulty].name}, {DIFFICULTIES[difficulty].starterPowers === 1 ? 'um poder sorteado' : `${DIFFICULTIES[difficulty].starterPowers} poderes sorteados`}</small>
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
            <li>Ligar cartas do mesmo naipe e revelar cartas dá pontos.</li>
            <li>Cada sequência completa faz a conta: 400 fichas × mult. O mult começa no combo e passa por cada talento, da esquerda para a direita.</li>
            <li>Cada jogada útil soma combo. Uma jogada sem efeito zera o combo. Sequência completa devolve 8 movimentos e entrega um poder, se houver espaço.</li>
            <li>Vencer a rodada rende moedas: base, movimentos que sobraram e juros sobre o que você guardou. Na loja, compre talentos e poderes, venda e troque a ordem.</li>
          </ul>
        </section>
        <section className="panel arcade-powers">
          <h2>Poderes e talentos</h2>
          <ul className="icon-row" aria-hidden="true">
            {POWER_IDS.map((id) => <li key={id} title={POWERS[id].name}><PowerIcon id={id} /></li>)}
            {PERK_IDS.map((id) => <li key={id} data-kind="perk" title={PERKS[id].name}><PerkIcon id={id} /></li>)}
          </ul>
          <p>Seis poderes para usar na hora certa e {PERK_IDS.length} talentos que duram a corrida inteira, até {PERK_SLOTS} de uma vez.</p>
          <Button tone="reward" icon={<PixelIcon name="bolt" />} onClick={() => { navigate('powers') }}>Ver o que cada um faz</Button>
        </section>
      </div>
    </ScreenFrame>
  )
}
