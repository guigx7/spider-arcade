import { useEffect, useRef, useState } from 'react'
import { currentPace } from '../../animation/timeline'
import { burst } from '../../animation/particles'
import { kick } from '../../animation/energy'
import { play } from '../../services/audio'
import { useGame, type Outcome } from '../../store/gameStore'
import type { Session } from '../../store/session'
import { useUi } from '../../store/uiStore'
import { formatNumber, formatTime, longDate, plural } from '../../utils/format'
import { DealerPerch } from '../game/BossPortrait'
import { XpSummary } from '../account/XpSummary'
import { CardCascade } from '../fx/CardCascade'
import { Button } from '../ui/Button'
import { CountUp } from '../ui/CountUp'
import { Dialog } from '../ui/Dialog'
import { PixelIcon } from '../ui/PixelIcon'

type Solitaire = Extract<Outcome, { kind: 'solitaire' }>

/** Passos da festa: cada um tem seu instante; com movimento reduzido, tudo de uma vez. */
function useBeats(times: readonly number[]): number {
  const [beat, setBeat] = useState(() => (currentPace().scale === 0 ? times.length : 0))
  useEffect(() => {
    if (currentPace().scale === 0) return
    const timers = times.map((t, i) => setTimeout(() => { setBeat((b) => Math.max(b, i + 1)) }, t))
    return () => { timers.forEach(clearTimeout) }
  // Os instantes são fixos durante a vida do diálogo.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return beat
}

/** Faíscas saindo de um elemento. */
function sparkAt(element: Element | null, colors: readonly string[], count = 18): void {
  if (!element || currentPace().scale === 0) return
  const r = element.getBoundingClientRect()
  burst({ x: r.left + r.width / 2, y: r.top + r.height / 2, count, colors: [...colors], speed: 260, size: 7, life: 0.6 })
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ffd36b'

export function VictoryDialog({ session, outcome, onQuit }: { session: Session; outcome: Solitaire; onQuit: () => void }) {
  const { result, records, stars, award, dailyStreak } = outcome
  const navigate = useUi((s) => s.navigate)
  const notify = useUi((s) => s.notify)
  const facts = [
    { label: 'Tempo', value: formatTime(result.time), best: records.time },
    { label: 'Movimentos', value: formatNumber(result.moves), best: records.moves },
    session.undos === 0 && session.hints === 0 ? { label: 'Dicas e desfazer', value: 'Nenhum', best: false } : { label: 'Dicas usadas', value: formatNumber(session.hints), best: false },
  ]
  // Linha do tempo: fatos, estrelas, recorde e, por fim, a experiência.
  const T = { facts: 700, star: 1600, record: 2700, xp: 3100 }
  const times = [
    ...facts.map((_, i) => T.facts + i * 260),
    ...stars.map((_, i) => T.star + i * 340),
    T.record, T.xp,
  ]
  const beat = useBeats(times)
  const factsShown = Math.min(facts.length, beat)
  const starsShown = Math.max(0, Math.min(stars.length, beat - facts.length))
  const after = facts.length + stars.length
  const recordShown = beat > after
  const xpShown = beat > after + 1
  const starRefs = useRef<(HTMLSpanElement | null)[]>([])
  const stampRef = useRef<HTMLParagraphElement>(null)

  // Som e faíscas de cada passo.
  const played = useRef(0)
  useEffect(() => {
    if (currentPace().scale === 0) return
    for (let b = played.current + 1; b <= beat; b++) {
      const i = b - 1
      if (i < facts.length) play('gain', 3 + i * 3)
      else if (i < after) {
        const s = i - facts.length
        if (stars[s]?.earned) {
          play('runCard', 4 + s * 4)
          kick(0.8)
          sparkAt(starRefs.current[s] ?? null, [css('--reward'), '#fff6dc'])
        } else play('lose')
      } else if (i === after && records.score) {
        play('milestone', 4)
        kick(1.6)
        sparkAt(stampRef.current, [css('--reward'), css('--primary'), '#fff6dc'], 30)
      }
    }
    played.current = beat
  }, [beat, facts.length, after, stars, records.score])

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
    const earned = stars.filter((s) => s.earned).length
    const text = `SpiderArcade, desafio de ${longDate(session.date)}: ${'★'.repeat(earned)}${'☆'.repeat(3 - earned)} ${formatNumber(result.score)} pontos, ${formatTime(result.time)}, ${plural(result.moves, 'movimento', 'movimentos')}.`
    try {
      await navigator.clipboard.writeText(text)
      notify('Resultado copiado', 'good')
    } catch {
      notify('O navegador não deixou copiar', 'bad')
    }
  }
  return (
    <Dialog title={<Headline text="Teia completa!" />} tone="reward" className="outcome victory" behind={<CardCascade />}>
      <DealerPerch />
      <p className="final-score"><CountUp value={result.score} from={0} duration={1} /><span>pontos</span></p>
      <dl className="facts">
        {facts.map((f, i) => (
          <div key={f.label} data-best={f.best || undefined} data-on={i < factsShown || undefined}>
            <dt>{f.label}</dt><dd>{f.value}</dd>{f.best && <span>Recorde</span>}
          </div>
        ))}
      </dl>
      <ol className="stars" aria-label={`${stars.filter((s) => s.earned).length} de 3 estrelas`}>
        {stars.map((s, i) => (
          <li key={s.label} data-earned={s.earned || undefined} data-on={i < starsShown || undefined}>
            <span ref={(e) => { starRefs.current[i] = e }} className="star" aria-hidden="true">★</span>
            <small>{s.label}</small>
          </li>
        ))}
      </ol>
      <p ref={stampRef} className="compare" data-best={records.score || undefined} data-on={recordShown || undefined}>
        {records.score ? <span className="record-stamp"><PixelIcon name="trophy" />Novo recorde</span> : compare}
      </p>
      {dailyStreak !== null && dailyStreak > 0 && (
        <p className="streak-line" data-on={recordShown || undefined}><PixelIcon name="flame" />{dailyStreak === 1 ? '1 dia seguido' : `${dailyStreak} dias seguidos`}</p>
      )}
      {xpShown && <XpSummary award={award} />}
      <div className="stack">
        <Button tone="primary" size="lg" data-autofocus onClick={again}>Jogar de novo</Button>
        {session.kind === 'daily' && <Button tone="select" icon={<PixelIcon name="copy" />} onClick={() => { void share() }}>Copiar resultado</Button>}
        <Button onClick={onQuit}>Menu</Button>
      </div>
    </Dialog>
  )
}

export function Headline({ text }: { text: string }) {
  return (
    <span className="headline" aria-label={text}>
      {[...text].map((letter, i) => (
        <span key={i} aria-hidden="true" style={{ '--i': i } as React.CSSProperties}>{letter === ' ' ? '\u00a0' : letter}</span>
      ))}
    </span>
  )
}
