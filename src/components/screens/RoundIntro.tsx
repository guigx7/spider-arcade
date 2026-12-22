import type { ReactNode } from 'react'
import { DECKS, DIFFICULTIES, MAIN_ROUNDS } from '../../modes/arcade/balance'
import { BOSSES, objectiveText } from '../../modes/arcade/content'
import { bossFor, rulesFor } from '../../modes/arcade/run'
import { useGame } from '../../store/gameStore'
import type { ArcadeSession } from '../../store/session'
import { formatNumber, plural } from '../../utils/format'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { PixelIcon } from '../ui/PixelIcon'
import { Web } from '../game/Web'
import { BossPortrait } from '../game/BossPortrait'

/** Maior escala em que os pixels da aranha caem inteiros na tela. */
function stageScale(): number {
  if (window.innerWidth <= 720 || window.innerHeight <= 560) return 1
  return (window.devicePixelRatio || 1) >= 2 ? 2.5 : 2
}

/**
 * Antes de cada rodada. À esquerda, o palco: o chefe desce pelo fio e pousa;
 * nas rodadas comuns, só a sombra do chefe que fecha o ato. À direita, o que
 * ele faz, quanto falta fazer e o botão para começar.
 */
export function RoundIntro({ session, onQuit }: { session: ArcadeSession; onQuit: () => void }) {
  const { run, config } = session
  const begin = useGame((s) => s.beginRound)
  const boss = config.boss ? BOSSES[config.boss] : null
  // O chefe do ato aparece desde a primeira rodada dele, para dar tempo de preparar a build.
  const bossRound = Math.ceil(run.round / 3) * 3
  const upcoming = !boss ? bossFor(run, bossRound) : null
  const upcomingRules = upcoming ? rulesFor(run, bossRound) : []
  const endless = run.round > MAIN_ROUNDS
  const onStage = config.boss ?? upcoming
  const where = endless ? `Infinito, rodada ${run.round - MAIN_ROUNDS}` : `${boss ? `Chefe do ato ${config.act}` : `Ato ${config.act}`}, rodada ${run.round} de ${MAIN_ROUNDS}`
  return (
    <Dialog title={boss ? boss.name : `Rodada ${run.round}`} tone={boss ? 'danger' : 'plain'} className="round-intro" wide>
      {onStage && (
        <div className="round-stage" data-shadow={!boss || undefined}>
          <Web rings={6} spokes={12} className="round-stage-web" />
          <i className="round-stage-beam" />
          <span className="round-stage-rig"><i className="thread" /><BossPortrait boss={onStage} scale={stageScale()} /></span>
          {!boss && <p>Chefe na rodada {bossRound}<b>{BOSSES[onStage].name}</b></p>}
        </div>
      )}
      <div className="round-body">
        <p className="round-kicker">{where}. {DECKS[run.deck].name}, {DIFFICULTIES[run.difficulty].name}</p>
        {boss && config.boss === 'weaver' && <p className="round-rule">{boss.text}</p>}
        {boss && config.rules.map((rule) => (
          <p key={rule} className="round-rule">{config.boss === 'weaver' && <b>{BOSSES[rule].name}</b>}{BOSSES[rule].text}</p>
        ))}
        {upcoming && (
          <p className="round-rule" data-soon><b>O que vem no fim do ato</b>{upcoming === 'weaver' ? `Junta ${upcomingRules.map((r) => BOSSES[r].name).join(' e ')}.` : BOSSES[upcoming].text}</p>
        )}
        <div className="round-goal">
          <strong>{formatNumber(config.target)}<small>pontos para vencer</small></strong>
          <dl>
            <Fact label="No mínimo">{plural(config.minSequences, 'sequência', 'sequências')}</Fact>
            <Fact label="Mesa">{config.columns} colunas</Fact>
            <Fact label="Monte">{plural(config.deals, 'distribuição', 'distribuições')}</Fact>
          </dl>
        </div>
        {config.objective && (
          <p className="round-objective"><PixelIcon name="trophy" /><span><b>{objectiveText(config.objective)}</b>Objetivo opcional: 50 pontos e 3 moedas</span></p>
        )}
        <div className="round-choice">
          <Button tone={boss ? 'danger' : 'primary'} size="lg" data-autofocus onClick={begin}>{boss ? 'Enfrentar o chefe' : 'Jogar rodada'}</Button>
          <Button onClick={onQuit}>Salvar e sair</Button>
        </div>
      </div>
    </Dialog>
  )
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => <div><dt>{label}</dt><dd>{children}</dd></div>
