import { DIFFICULTIES, STAKES, TOTAL_ROUNDS } from '../../modes/arcade/catalog'
import { useGame, type Outcome } from '../../store/gameStore'
import type { Session } from '../../store/session'
import { useUi } from '../../store/uiStore'
import { formatNumber, formatTime } from '../../utils/format'
import { CardCascade } from '../fx/CardCascade'
import { Button } from '../ui/Button'
import { CountUp } from '../ui/CountUp'
import { Dialog } from '../ui/Dialog'
import { PixelIcon } from '../ui/PixelIcon'
import { ShopDialog } from './ShopDialog'
import { Headline, VictoryDialog } from './VictoryDialog'

export function OutcomeDialog({ session, outcome, onQuit }: { session: Session; outcome: Outcome; onQuit: () => void }) {
  if (outcome.kind === 'solitaire') return <VictoryDialog session={session} outcome={outcome} onQuit={onQuit} />
  if (outcome.kind === 'stuck') return <StuckEnd session={session} outcome={outcome} onQuit={onQuit} />
  return outcome.run.phase === 'shop' ? <ShopDialog outcome={outcome} onQuit={onQuit} /> : <RunEnd outcome={outcome} onQuit={onQuit} />
}

function RunEnd({ outcome, onQuit }: { outcome: Extract<Outcome, { kind: 'arcade' }>; onQuit: () => void }) {
  const { run, best, previousBest, unlocked } = outcome
  const navigate = useUi((s) => s.navigate)
  const cleared = run.phase === 'cleared'
  return (
    <Dialog title={<Headline text={cleared ? 'Corrida vencida!' : 'Fim da corrida'} />} tone={cleared ? 'reward' : 'danger'} className="outcome" behind={cleared && <CardCascade />}>
      <p className="final-score"><CountUp value={run.totalScore} from={0} duration={1} /><span>pontos</span></p>
      <p className="compare" data-best={best || undefined}>
        {best && <PixelIcon name="trophy" />}
        {best ? 'Sua melhor corrida' : `Sua melhor corrida tem ${formatNumber(previousBest)} pontos`}
      </p>
      <dl className="facts">
        <div><dt>{DIFFICULTIES[run.difficulty].name}{run.stake > 0 ? `, aposta ${run.stake}` : ''}</dt><dd>{run.round}/{TOTAL_ROUNDS}</dd></div>
        <div><dt>Maior combo</dt><dd>{run.bestCombo}</dd></div>
        <div><dt>Sequências</dt><dd>{run.runsCompleted}</dd></div>
      </dl>
      {unlocked && <p className="unlock"><PixelIcon name="lock" />Aposta {unlocked} liberada no Difícil: {STAKES[unlocked - 1]?.toLowerCase()}</p>}
      {!cleared && <p className="note">{outcome.stuck ? 'A mesa travou antes da meta.' : 'Os movimentos acabaram antes da meta.'}</p>}
      <div className="stack">
        <Button tone="primary" size="lg" data-autofocus onClick={() => { navigate('game', () => { useGame.getState().startArcade(undefined, run.difficulty, run.stake) }) }}>Nova corrida</Button>
        <Button onClick={onQuit}>Menu</Button>
      </div>
    </Dialog>
  )
}

/** Fim do Clássico por mesa travada: conta como derrota, com o que deu para fazer. */
function StuckEnd({ session, outcome, onQuit }: { session: Session; outcome: Extract<Outcome, { kind: 'stuck' }>; onQuit: () => void }) {
  const navigate = useUi((s) => s.navigate)
  const { result } = outcome
  const again = () => {
    navigate('game', () => {
      const game = useGame.getState()
      if (session.kind === 'daily') game.startDaily()
      else if (session.kind === 'classic') game.startClassic(session.config.suits)
    })
  }
  return (
    <Dialog title={<Headline text="Fim de jogo" />} tone="danger" className="outcome">
      <p className="note">A mesa travou sem saída. A partida conta como derrota.</p>
      <dl className="facts">
        <div><dt>Sequências</dt><dd>{result.runs}/8</dd></div>
        <div><dt>Pontos</dt><dd>{formatNumber(result.score)}</dd></div>
        <div><dt>Tempo</dt><dd>{formatTime(result.time)}</dd></div>
      </dl>
      <div className="stack">
        <Button tone="primary" size="lg" data-autofocus onClick={again}>{session.kind === 'daily' ? 'Tentar de novo' : 'Nova partida'}</Button>
        <Button onClick={onQuit}>Menu</Button>
      </div>
    </Dialog>
  )
}
