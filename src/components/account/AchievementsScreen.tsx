import { useState } from 'react'
import { achievement, ACHIEVEMENT_IDS, TIER_NAME, TIER_XP, TIERS } from '../../modes/achievements'
import { BOSS_AVATARS, PRIZES, TITLES, type AvatarId } from '../../modes/prizes'
import { levelOf, XP_ARCADE_ROUND, XP_DAILY, XP_RUN, XP_STAR, XP_WIN } from '../../modes/progress'
import { useAccount } from '../../store/accountStore'
import { useProgress } from '../../store/progressStore'
import { formatNumber } from '../../utils/format'
import { ScreenFrame } from '../ui/ScreenFrame'
import { useGoals } from './hooks'
import { Avatar, Bar, Medal, Tabs, Tally, TierTag } from './parts'

type Filter = 'all' | 'won' | 'left'

export function AchievementsScreen() {
  const held = useProgress((s) => s.achievements)
  const goals = useGoals()
  const [filter, setFilter] = useState<Filter>('all')
  const won = ACHIEVEMENT_IDS.filter((id) => id in held)
  const shown = ACHIEVEMENT_IDS.filter((id) => filter === 'all' || (id in held) === (filter === 'won'))
  return (
    <ScreenFrame title="Conquistas">
      <section className="panel ach-total" aria-label="Resumo">
        <div><b>{won.length} de {ACHIEVEMENT_IDS.length}</b><Bar value={won.length / ACHIEVEMENT_IDS.length} tone="gold" /></div>
        <ul>
          {TIERS.map((tier) => {
            const all = ACHIEVEMENT_IDS.filter((id) => achievement(id).tier === tier)
            return <li key={tier}><b className="tier" data-tier={tier}>{TIER_NAME[tier]}</b><small>{all.filter((id) => id in held).length} de {all.length}</small></li>
          })}
        </ul>
      </section>
      <Tabs label="Mostrar" options={[['all', 'Todas'], ['won', 'Ganhas'], ['left', 'Faltam']]} value={filter} onChange={setFilter} />
      {shown.length === 0 && <p className="note ach-empty">{filter === 'won' ? 'Nenhuma ainda. Vença uma partida para ganhar a primeira.' : 'Você ganhou todas.'}</p>}
      <ul className="ach-grid">
        {shown.map((id) => {
          const { name, text, secret } = achievement(id)
          const mine = id in held
          const hidden = secret === true && !mine
          const goal = mine ? undefined : goals[id]
          const at = held[id]
          return (
            <li key={id} data-won={mine || undefined}>
              <Medal id={id} locked={!mine} />
              <div>
                <b>{hidden ? 'Secreta' : name}</b>
                <p>{hidden ? 'Continue jogando para descobrir.' : text}</p>
                {goal ? <><Bar value={goal[0]} tone="gold" thin /><small className="muted">{goal[1]}</small></> : <span className="ach-foot"><TierTag id={id} won={mine} />{at ? <small className="muted">{new Date(at).toLocaleDateString('pt-BR')}</small> : null}</span>}
              </div>
            </li>
          )
        })}
      </ul>
    </ScreenFrame>
  )
}

export function LevelsScreen() {
  const xp = useProgress((s) => s.xp)
  const bosses = useProgress((s) => s.bosses)
  const avatar = useAccount((s) => s.user?.avatar) ?? 'ametista'
  const { level } = levelOf(xp)
  const next = PRIZES.find((p) => p.level > level)?.level
  const plus = (n: number) => `+${formatNumber(n)} XP`
  return (
    <ScreenFrame title="Níveis" back="profile">
      <ol className="prize-track">
        {PRIZES.map((p) => (
          <li key={p.id} data-now={p.level === next || undefined} data-open={p.level <= level || undefined}>
            <span className="lvl">{p.level}</span>
            {p.kind === 'avatar' ? <Avatar id={p.id} frame="simples" /> : <Avatar id={avatar} frame={p.id} />}
            <span>{p.name}</span>
          </li>
        ))}
      </ol>
      <div className="levels-info">
        <section className="panel">
          <h2>Partidas</h2>
          <Tally rows={[
            ['Vitória com 1 naipe', plus(XP_WIN[1])], ['Vitória com 2 naipes', plus(XP_WIN[2])], ['Vitória com 4 naipes', plus(XP_WIN[4])], ['Cada estrela', plus(XP_STAR)],
            ['Cada sequência, sem vencer', plus(XP_RUN)], ['Desafio diário vencido', plus(XP_DAILY)], ['Cada rodada do Arcade', plus(XP_ARCADE_ROUND)],
          ]} />
        </section>
        <section className="panel">
          <h2>Conquistas</h2>
          <Tally rows={TIERS.map((t) => [TIER_NAME[t], plus(TIER_XP[t])] as const)} />
          <h2>Chefes</h2>
          <p>Vença um chefe do Arcade e ganhe o retrato dele.</p>
          <div className="boss-row">{(Object.keys(BOSS_AVATARS) as (keyof typeof BOSS_AVATARS)[]).map((id: AvatarId & keyof typeof BOSS_AVATARS) => <Avatar key={id} id={id} frame="simples" size="sm" off={!bosses.includes(id)} />)}</div>
        </section>
        <section className="panel">
          <h2>Títulos</h2>
          <Tally className="tally-select" rows={TITLES.map((t) => [t.name, `Nível ${t.level}`] as const)} />
        </section>
      </div>
    </ScreenFrame>
  )
}
