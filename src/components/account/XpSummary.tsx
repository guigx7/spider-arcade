import { useEffect, useRef, useState } from 'react'
import { kick } from '../../animation/energy'
import { burst } from '../../animation/particles'
import { currentPace } from '../../animation/timeline'
import { achievement, achievementXp, TIER_NAME } from '../../modes/achievements'
import type { Award } from '../../modes/ledger'
import { frameOf } from '../../modes/prizes'
import { levelOf } from '../../modes/progress'
import { api } from '../../services/api'
import { play } from '../../services/audio'
import type { User } from '../../services/protocol'
import { useAccount } from '../../store/accountStore'
import { useUi } from '../../store/uiStore'
import { formatNumber } from '../../utils/format'
import { Button } from '../ui/Button'
import { Avatar, Tally } from './parts'

/** O que a partida rendeu: linhas, a barra enchendo, o nível novo e o prêmio dele. */
export function XpSummary({ award }: { award: Award }) {
  const { before, after, achievements, prizes } = award
  const from = levelOf(before)
  const to = levelOf(after)
  const leveled = to.level > from.level
  const lines = [
    ...award.lines,
    ...(achievements.length > 2
      ? [{ label: `${achievements.length} conquistas`, xp: achievements.reduce((sum, id) => sum + achievementXp(id), 0) }]
      : achievements.map((id) => ({ label: `Conquista de ${TIER_NAME[achievement(id).tier].toLowerCase()}: ${achievement(id).name}`, xp: achievementXp(id) }))),
  ]
  // 0: linhas entrando. 1: a barra enche. 2: nível novo. 3: prêmio.
  const [step, setStep] = useState(() => (currentPace().scale === 0 ? 3 : 0))
  const chip = useRef<HTMLSpanElement>(null)
  const fill = 300 + lines.length * 260
  useEffect(() => {
    if (currentPace().scale === 0) return
    const timers = [fill, fill + 1200, fill + 1900].map((t, i) => setTimeout(() => { setStep(i + 1) }, t))
    return () => { timers.forEach(clearTimeout) }
  }, [fill])
  useEffect(() => {
    if (currentPace().scale === 0) return
    if (step === 1) play('gain', 8)
    if (step === 2 && leveled) {
      play('win')
      kick(2)
      const r = chip.current?.getBoundingClientRect()
      if (r) burst({ x: r.left + r.width / 2, y: r.top + r.height / 2, count: 26, colors: ['#ffd36b', '#fff6dc', '#ad8aff'], speed: 240, size: 6, life: 0.6 })
    }
  }, [step, leveled])

  const now = step >= 2 ? to : from
  const width = step === 0 ? from.into / from.need : step === 1 && leveled ? 1 : to.into / to.need
  if (award.gained === 0) return null
  return (
    <div className="xp-sum" role="group" aria-label={`Mais ${formatNumber(award.gained)} de experiência, nível ${to.level}`}>
      <Tally className="xp-lines" rows={lines.map((l) => [l.label, `+${formatNumber(l.xp)} XP`] as const)} />
      <div className="level-bar">
        <div><span ref={chip} key={now.level} className="lvl" data-new={(leveled && step >= 2) || undefined}>Nível {now.level}</span><small>{formatNumber(step === 0 ? from.into : now.into)} de {formatNumber(now.need)} XP</small></div>
        {/* A barra recomeça do zero no nível novo: outra chave, outra barra. */}
        <div className="xbar" key={leveled && step >= 2 ? 'nova' : 'antes'} data-fresh={(leveled && step >= 2) || undefined}><i style={{ width: `${width * 100}%` }} /></div>
      </div>
      {step >= 3 && prizes.map((p) => <PrizeBox key={p.id} prize={p} level={to.level} />)}
    </div>
  )
}

function PrizeBox({ prize, level }: { prize: Award['prizes'][number]; level: number }) {
  const user = useAccount((s) => s.user)
  const [used, setUsed] = useState(false)
  const use = async () => {
    if (!user || prize.kind !== 'avatar') return
    try {
      // O servidor precisa saber do nível novo antes de liberar o avatar.
      await useAccount.getState().sync()
      useAccount.getState().setUser((await api<{ user: User }>('account/profile', { name: user.name, title: user.title, avatar: prize.id })).user)
      setUsed(true)
    } catch {
      useUi.getState().notify('Não deu para trocar agora. O avatar está no seu perfil.', 'info')
    }
  }
  return (
    <div className="prize">
      {prize.kind === 'avatar' ? <Avatar id={prize.id} frame={frameOf(level)} /> : <Avatar id={user?.avatar ?? 'ametista'} frame={prize.id} />}
      <div><b>{prize.name}</b><p>Prêmio do nível {prize.level}. {prize.kind === 'frame' ? 'Já está no seu avatar.' : user ? 'Já está no seu perfil.' : 'Crie uma conta para usar.'}</p></div>
      {user && prize.kind === 'avatar' && <Button size="sm" tone="reward" disabled={used} onClick={() => { void use() }}>{used ? 'Em uso' : 'Usar'}</Button>}
    </div>
  )
}
