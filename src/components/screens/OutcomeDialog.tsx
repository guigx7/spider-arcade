import { DIFFICULTIES, STAKES, TOTAL_ROUNDS } from '../../modes/arcade/catalog'
import { useGame, type Outcome } from '../../store/gameStore'
import type { Session } from '../../store/session'
import { useUi } from '../../store/uiStore'
import { formatNumber, formatTime, longDate, plural } from '../../utils/format'
import { CardCascade } from '../fx/CardCascade'
import { Button } from '../ui/Button'
import { CountUp } from '../ui/CountUp'
import { Dialog } from '../ui/Dialog'
import { PixelIcon } from '../ui/PixelIcon'
import { ShopDialog } from './ShopDialog'

export function OutcomeDialog({ session, outcome, onQuit }: { session: Session; outcome: Outcome; onQuit: () => void }) {
  if (outcome.kind === 'solitaire') return <Victory session={session} outcome={outcome} onQuit={onQuit} />
  return outcome.run.phase === 'shop' ? <ShopDialog outcome={outcome} onQuit={onQuit} /> : <RunEnd outcome={outcome} onQuit={onQuit} />
}

function Headline({ text }: { text: string }) {
  return (
    <span className="headline" aria-label={text}>
      {[...text].map((letter, i) => (
        <span key={i} aria-hidden="true" style={{ '--i': i } as React.CSSProperties}>{letter === ' ' ? '\u00a0' : letter}</span>
      ))}
    </span>
  )
}

function Victory({ session, outcome, onQuit }: { session: Session; outcome: Extract<Outcome, { kind: 'solitaire' }>; onQuit: () => void }) {
  const { result, records } = outcome
  const navigate = useUi((s) => s.navigate)
  const notify = useUi((s) => s.notify)
  const again = () => {
    navigate('game', () => {
      const game = useGame.getState()
      if (session.kind === 'classic') game.startClassic(session.config.suits)
      else game.startDaily()
    })
  }
  const gap = records.previousBest === null ? null : result.score - records.previousBest
  const compare = gap === null ? 'Primeira vitória registrada'
    : gap > 0 ? `${plural(gap, 'ponto', 'pontos')} acima do seu recorde anterior`
      : gap === 0 ? 'Igual ao seu recorde' : `${plural(-gap, 'ponto', 'pontos')} abaixo do seu recorde`
  const share = async () => {
    if (session.kind !== 'daily') return
    const text = `SpiderArcade, desafio de ${longDate(session.date)}: ${formatNumber(result.score)} pontos, ${formatTime(result.time)}, ${plural(result.moves, 'movimento', 'movimentos')}.`
    try {
      await navigator.clipboard.writeText(text)
      notify('Resultado copiado', 'good')
    } catch {
      notify('O navegador não deixou copiar', 'bad')
    }
  }
  const facts = [
    { label: 'Tempo', value: formatTime(result.time), best: records.time },
    { label: 'Movimentos', value: formatNumber(result.moves), best: records.moves },
    { label: 'Dicas usadas', value: formatNumber(session.hints), best: false },
  ]
  return (
    <Dialog title={<Headline text="Vitória!" />} tone="reward" className="outcome" behind={<CardCascade />}>
      <p className="final-score"><CountUp value={result.score} from={0} duration={1} /><span>pontos</span></p>
      <p className="compare" data-best={records.score || undefined}>{records.score && <PixelIcon name="trophy" />}{compare}</p>
      <dl className="facts">
        {facts.map((f) => <div key={f.label} data-best={f.best || undefined}><dt>{f.label}</dt><dd>{f.value}</dd>{f.best && <span>Recorde</span>}</div>)}
      </dl>
      <div className="stack">
        <Button tone="primary" size="lg" data-autofocus onClick={again}>Jogar novamente</Button>
        {session.kind === 'daily' && <Button tone="select" icon={<PixelIcon name="copy" />} onClick={() => { void share() }}>Copiar resultado</Button>}
        <Button onClick={onQuit}>Menu</Button>
      </div>
    </Dialog>
  )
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
      {!cleared && <p className="note">Os movimentos acabaram antes da meta.</p>}
      <div className="stack">
        <Button tone="primary" size="lg" data-autofocus onClick={() => { navigate('game', () => { useGame.getState().startArcade(undefined, run.difficulty, run.stake) }) }}>Nova corrida</Button>
        <Button onClick={onQuit}>Menu</Button>
      </div>
    </Dialog>
  )
}
