import { useGame, type Outcome } from '../../store/gameStore'
import type { Session } from '../../store/session'
import { useUi } from '../../store/uiStore'
import { formatNumber, formatTime } from '../../utils/format'
import { Button } from '../ui/Button'
import { DealerPerch } from '../game/BossPortrait'
import { Dialog } from '../ui/Dialog'
import { EventDialog, RewardDialog, RunSummary, ShopDialog } from './ShopDialog'
import { XpSummary } from '../account/XpSummary'
import { Headline, VictoryDialog } from './VictoryDialog'

export function OutcomeDialog({ session, outcome, onQuit }: { session: Session; outcome: Outcome; onQuit: () => void }) {
  if (outcome.kind === 'solitaire') return <VictoryDialog session={session} outcome={outcome} onQuit={onQuit} />
  if (outcome.kind === 'stuck') return <StuckEnd session={session} outcome={outcome} onQuit={onQuit} />
  if (session.kind !== 'arcade') return null
  // Entre rodadas, o que aparece sai da fase da corrida.
  const { run } = session
  switch (run.phase) {
    case 'reward': return <RewardDialog run={run} onQuit={onQuit} />
    case 'shop': return <ShopDialog run={run} onQuit={onQuit} />
    case 'event': return <EventDialog run={run} onQuit={onQuit} />
    case 'summary': return <RunSummary run={run} best={outcome.best} previousBest={outcome.previousBest} award={outcome.award} stuck={outcome.stuck} onQuit={onQuit} />
    case 'round': return null
  }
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
      <DealerPerch />
      <p className="note">A mesa travou sem saída. A partida conta como derrota.</p>
      <dl className="facts">
        <div><dt>Sequências</dt><dd>{result.runs}/8</dd></div>
        <div><dt>Pontos</dt><dd>{formatNumber(result.score)}</dd></div>
        <div><dt>Tempo</dt><dd>{formatTime(result.time)}</dd></div>
      </dl>
      <XpSummary award={outcome.award} />
      <div className="stack">
        <Button tone="primary" size="lg" data-autofocus onClick={again}>{session.kind === 'daily' ? 'Tentar de novo' : 'Nova partida'}</Button>
        <Button onClick={onQuit}>Menu</Button>
      </div>
    </Dialog>
  )
}
