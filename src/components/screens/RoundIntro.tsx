import { DECKS, DIFFICULTIES, MAIN_ROUNDS } from '../../modes/arcade/balance'
import { BOSSES, objectiveText } from '../../modes/arcade/content'
import { bossFor, rulesFor } from '../../modes/arcade/run'
import { useGame } from '../../store/gameStore'
import type { ArcadeSession } from '../../store/session'
import { formatNumber } from '../../utils/format'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { PixelIcon } from '../ui/PixelIcon'
import { BossPortrait } from '../game/BossPortrait'

/** Antes de cada rodada: meta, mínimo de sequências, objetivo e o chefe do ato. */
export function RoundIntro({ session, onQuit }: { session: ArcadeSession; onQuit: () => void }) {
  const { run, config } = session
  const begin = useGame((s) => s.beginRound)
  const boss = config.boss ? BOSSES[config.boss] : null
  // O chefe do ato aparece desde a primeira rodada dele, para dar tempo de preparar a build.
  const bossRound = Math.ceil(run.round / 3) * 3
  const upcoming = !boss ? bossFor(run, bossRound) : null
  const upcomingRules = upcoming ? rulesFor(run, bossRound) : []
  const endless = run.round > MAIN_ROUNDS
  return (
    <Dialog title={boss ? boss.name : `Rodada ${run.round}`} tone={boss ? 'danger' : 'plain'} className="round-intro" wide>
      <div className="round-head">
      <p className="round-kicker">
        {endless ? `Infinito, rodada ${run.round - MAIN_ROUNDS}` : `Ato ${config.act}, rodada ${run.round} de ${MAIN_ROUNDS}${boss ? ', chefe do ato' : ''}`}
        {' '}no {DECKS[run.deck].name}, {DIFFICULTIES[run.difficulty].name}
      </p>
      <dl className="facts round-facts">
        <div><dt>Meta</dt><dd>{formatNumber(config.target)}</dd></div>
        <div><dt>Sequências</dt><dd>{config.minSequences}</dd></div>
        <div><dt>Mesa</dt><dd>{config.columns} colunas</dd></div>
        <div><dt>Distribuições</dt><dd>{config.deals}</dd></div>
      </dl>
      {config.boss && (
        <div className="round-boss"><i className="thread" /><BossPortrait boss={config.boss} scale={2} /></div>
      )}
      </div>
      <div className="round-rules">
        {boss && config.rules.map((rule) => (
          <p key={rule} className="rule-card" data-tone="boss"><PixelIcon name="skull" /><b>{BOSSES[rule].name}</b><span>{BOSSES[rule].text}</span></p>
        ))}
        {boss && config.boss === 'weaver' && <p className="rule-card" data-tone="boss"><PixelIcon name="web" /><b>{boss.name}</b><span>{boss.text}</span></p>}
        {config.objective && (
          <p className="rule-card" data-tone="goal"><PixelIcon name="trophy" /><b>Objetivo especial</b><span>{objectiveText(config.objective)}. Vale 50 pontos e 3 moedas.</span></p>
        )}
        <p className="rule-card" data-tone="good"><PixelIcon name="check" /><b>Para vencer</b><span>Chegue a {formatNumber(config.target)} pontos com pelo menos {config.minSequences} {config.minSequences === 1 ? 'sequência' : 'sequências'}. Depois, avance quando quiser.</span></p>
      </div>
      {upcoming && (
        <p className="round-next">
          <PixelIcon name="skull" />
          <span>Chefe na rodada {bossRound}: <b>{BOSSES[upcoming].name}</b>. {upcoming === 'weaver' ? `Junta ${upcomingRules.map((r) => BOSSES[r].name).join(' e ')}.` : BOSSES[upcoming].text}</span>
        </p>
      )}
      <div className="round-choice">
        <Button tone={boss ? 'danger' : 'primary'} size="lg" data-autofocus onClick={begin}>
          {boss ? 'Enfrentar o chefe' : 'Jogar rodada'}
        </Button>
      </div>
      <div className="actions"><Button onClick={onQuit}>Salvar e sair</Button></div>
    </Dialog>
  )
}
