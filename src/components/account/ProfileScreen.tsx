import { useState } from 'react'
import { DECKS } from '../../modes/arcade/balance'
import { ACHIEVEMENT_IDS, ACHIEVEMENTS } from '../../modes/achievements'
import { dateKey } from '../../modes/daily'
import { dailyStreak, totalsOf, type RecentMatch } from '../../modes/ledger'
import { BOSS_AVATARS, avatarName, avatarOpen, LEVEL_AVATARS, nextPrize, titleOf, titlesOpen, type AvatarId } from '../../modes/prizes'
import { levelOf } from '../../modes/progress'
import { api } from '../../services/api'
import { play, unlockAudio } from '../../services/audio'
import { NAME_MAX, type User } from '../../services/protocol'
import { useAccount } from '../../store/accountStore'
import { useProgress } from '../../store/progressStore'
import { useStats } from '../../store/statsStore'
import { useUi } from '../../store/uiStore'
import { formatAgo, formatNumber, formatPlayed, formatTime, plural, shortDate, suitsLabel } from '../../utils/format'
import { Button } from '../ui/Button'
import { PixelIcon } from '../ui/PixelIcon'
import { ScreenFrame } from '../ui/ScreenFrame'
import { FormError } from './AuthScreen'
import { useFrame, useSend } from './hooks'
import { Avatar, Bar, Field, LevelBar, Medal, Tabs, Tally } from './parts'

const SUITS = [1, 2, 4] as const
const Link = ({ to, children }: { to: 'achievements' | 'levels' | 'stats'; children: string }) => (
  <button type="button" className="link" onClick={() => { unlockAudio(); play('button'); useUi.getState().navigate(to) }}>{children}</button>
)

function Hero() {
  const { user, ready, show } = useAccount()
  const xp = useProgress((s) => s.xp)
  const navigate = useUi((s) => s.navigate)
  const { level, into, need } = levelOf(xp)
  const frame = useFrame(xp)
  const prize = nextPrize(level)
  const since = user && new Date(user.createdAt).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  const missing = need - into
  return (
    <section className="panel profile-hero">
      <Avatar id={user?.avatar ?? 'ametista'} frame={frame} size="big" />
      <div className="profile-id">
        <div>
          <h2>{user?.name ?? 'Sem conta'}</h2>
          <p>{titleOf(user?.title ?? null, level)}{since ? `, desde ${since}` : ', tudo guardado só neste aparelho'}</p>
        </div>
        {user ? <Button icon={<PixelIcon name="brush" />} onClick={() => { navigate('edit-profile') }}>Editar perfil</Button>
          : ready && <Button tone="primary" onClick={() => { show('signup'); navigate('auth') }}>Criar conta</Button>}
      </div>
      <LevelBar xp={xp} />
      <div className="next-prize">
        {prize?.kind === 'avatar' ? <Avatar id={prize.id} frame={frame} /> : prize && <Avatar id={user?.avatar ?? 'ametista'} frame={prize.id} />}
        <small>{prize ? `${prize.level === level + 1 ? `Faltam ${formatNumber(missing)} XP para o nível ${prize.level}` : `No nível ${prize.level}`}: ${prize.name}` : 'Você já ganhou todos os prêmios de nível'}</small>
        <Link to="levels">Ver prêmios</Link>
      </div>
    </section>
  )
}

function Records() {
  const { classic, daily, arcade, arcadeLog } = useStats()
  const best = SUITS.filter((s) => classic[s].bestScore !== null).toSorted((a, b) => (classic[b].bestScore ?? 0) - (classic[a].bestScore ?? 0))[0]
  const fast = SUITS.filter((s) => classic[s].bestTime !== null).toSorted((a, b) => (classic[a].bestTime ?? 0) - (classic[b].bestTime ?? 0))[0]
  const run = arcadeLog.find((r) => r.score === arcade.bestScore)
  const cells = [
    ['Maior pontuação', best ? formatNumber(classic[best].bestScore ?? 0) : '—', best ? `Clássico, ${suitsLabel(best)}` : 'Vença um Clássico', 'gold'],
    ['Vitória mais rápida', fast ? formatTime(classic[fast].bestTime ?? 0) : '—', fast ? `Clássico, ${suitsLabel(fast)}` : 'Vença um Clássico', 'good'],
    ['Melhor corrida', arcade.played > 0 ? formatNumber(arcade.bestScore) : '—', arcade.played > 0 ? `Arcade, rodada ${run?.round ?? arcade.bestRound}` : 'Jogue o Arcade', 'bad'],
    ['Dias seguidos', formatNumber(dailyStreak(daily, new Date())), 'Desafio diário', 'select'],
  ] as const
  return <ul className="recs">{cells.map(([label, value, note, tone]) => <li key={label}><small>{label}</small><b data-tone={tone}>{value}</b><small>{note}</small></li>)}</ul>
}

function describe(m: RecentMatch): { icon: 'spade' | 'swords' | 'calendar'; tone: string; title: string; text: string } {
  const ago = formatAgo(m.at)
  if (m.kind === 'arcade') return { icon: 'swords', tone: 'bad', title: `Arcade, baralho ${m.deck ? DECKS[m.deck].name : ''}`, text: `${m.won ? 'Corrida vencida' : `Corrida até a rodada ${m.round}`}, ${ago}` }
  const text = m.won ? `Vitória em ${formatTime(m.time)}, ${plural(m.moves, 'movimento', 'movimentos')}, ${ago}` : `${m.runs} de 8 sequências, ${ago}`
  return m.kind === 'daily' ? { icon: 'calendar', tone: 'gold', title: `Desafio de ${m.date ? shortDate(m.date) : 'hoje'}`, text } : { icon: 'spade', tone: 'good', title: `Clássico, ${suitsLabel(m.suits || 1)}`, text }
}

function Recent() {
  const recent = useProgress((s) => s.recent)
  return (
    <section className="panel">
      <h2>Últimas partidas</h2>
      {recent.length === 0 ? <p className="note">As partidas que você terminar aparecem aqui.</p> : (
        <ul className="match-log">
          {recent.slice(0, 6).map((m) => {
            const { icon, tone, title, text } = describe(m)
            return <li key={m.id}><span className="match-icon" data-tone={tone}><PixelIcon name={icon} /></span><span className="match-what"><b>{title}</b><small>{text}</small></span><span className="match-score">{formatNumber(m.score)}</span><span className="match-xp">+{formatNumber(m.xp)} XP</span></li>
          })}
        </ul>
      )}
    </section>
  )
}

const WEEKS = 13
function Activity() {
  const activity = useProgress((s) => s.activity)
  const stats = useStats()
  const extra = useProgress((s) => s.extra)
  const totals = totalsOf({ stats, extra })
  const today = new Date()
  // Colunas são semanas, de domingo a sábado; a última é a atual.
  const days = Array.from({ length: (WEEKS - 1) * 7 + today.getDay() + 1 }, (_, i) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((WEEKS - 1) * 7 + today.getDay() - i))
    return { key: dateKey(day), n: activity[dateKey(day)] ?? 0 }
  })
  const played = days.filter((d) => d.n > 0).length
  const text = `${plural(played, 'dia', 'dias')} nas últimas ${WEEKS} semanas`
  return (
    <section className="panel">
      <h2>Dias jogados</h2>
      <div className="activity">
        <div className="days" role="img" aria-label={text}>{days.map((d) => <i key={d.key} title={`${shortDate(d.key)}: ${plural(d.n, 'partida', 'partidas')}`} data-n={Math.min(3, d.n) || undefined} />)}</div>
        <Tally rows={[['Partidas', formatNumber(totals.played)], ['Vitórias', formatNumber(totals.won)], ['Sequências', formatNumber(totals.runs)], ['Tempo jogado', formatPlayed(totals.time)]]} />
      </div>
      <small className="muted">{text}</small>
    </section>
  )
}

function Trophies() {
  const held = useProgress((s) => s.achievements)
  const won = ACHIEVEMENT_IDS.filter((id) => id in held)
  const last = won.toSorted((a, b) => (held[b] ?? 0) - (held[a] ?? 0)).slice(0, 6)
  return (
    <section className="panel">
      <div className="panel-head"><h2>Conquistas</h2><Link to="achievements">{`Ver as ${ACHIEVEMENT_IDS.length}`}</Link></div>
      {last.length > 0 ? <ul className="medal-row">{last.map((id) => <li key={id} title={ACHIEVEMENTS[id].name}><Medal id={id} /><span className="sr-only">{ACHIEVEMENTS[id].name}</span></li>)}</ul> : <p className="note">Vença uma partida para ganhar a primeira.</p>}
      <div className="bar-line"><Bar value={won.length / ACHIEVEMENT_IDS.length} tone="gold" thin /><small>{won.length} de {ACHIEVEMENT_IDS.length}</small></div>
    </section>
  )
}

function ModeTable() {
  const { classic, daily, arcade } = useStats()
  const extra = useProgress((s) => s.extra)
  const days = Object.values(daily)
  const best = (n: number | null) => (n === null || n === 0 ? '–' : formatNumber(n))
  const rows = [
    ...SUITS.map((s) => [suitsLabel(s), classic[s].played, classic[s].won, best(classic[s].bestScore), classic[s].time] as const),
    ['Desafio diário', days.reduce((a, d) => a + d.attempts, 0), days.filter((d) => d.won).length, best(days.length ? Math.max(...days.map((d) => d.score)) : null), extra.dailyTime] as const,
    ['Arcade', arcade.played, arcade.cleared, best(arcade.bestScore), extra.arcadeTime] as const,
  ]
  return (
    <section className="panel">
      <div className="panel-head"><h2>Estatísticas por modo</h2><Link to="stats">Ver tudo</Link></div>
      <div className="table-scroll">
        <table className="mode-table">
          <thead><tr><th>Modo</th><th>Partidas</th><th>Vitórias</th><th>Melhor</th><th>Tempo jogado</th></tr></thead>
          <tbody>{rows.map(([mode, played, won, top, time]) => <tr key={mode}><td>{mode}</td><td>{formatNumber(played)}</td><td>{formatNumber(won)}</td><td>{top}</td><td>{formatPlayed(time)}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  )
}

export function ProfileScreen() {
  return (
    <ScreenFrame title="Perfil">
      <div className="profile">
        <Hero />
        <Records />
        <div className="profile-cols"><Recent /><div><Trophies /><Activity /></div></div>
        <ModeTable />
      </div>
    </ScreenFrame>
  )
}

export function EditProfileScreen() {
  const user = useAccount((s) => s.user)
  return <ScreenFrame title="Editar perfil" back="profile">{user && <EditProfile user={user} />}</ScreenFrame>
}

function EditProfile({ user }: { user: User }) {
  const { xp, bosses } = useProgress()
  const { level } = levelOf(xp)
  const frame = useFrame(xp)
  const [name, setName] = useState(user.name)
  const [avatar, setAvatar] = useState<AvatarId>(user.avatar)
  const [title, setTitle] = useState(titleOf(user.title, level))
  const { busy, run, at, error } = useSend()
  const { navigate, notify } = useUi.getState()
  const all = [...Object.keys(LEVEL_AVATARS), ...Object.keys(BOSS_AVATARS)] as AvatarId[]
  const save = () => run(async () => {
    // O mais alto fica automático: sobe sozinho com o nível.
    const chosen = title === titlesOpen(level).at(-1) ? null : title
    useAccount.getState().setUser((await api<{ user: User }>('account/profile', { name, avatar, title: chosen })).user)
    notify('Perfil salvo', 'good')
    navigate('profile')
  })
  return (
    <form className="edit-profile" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <section className="panel">
        <Avatar id={avatar} frame={frame} size="big" />
        <Field label="Nome no jogo" icon="spider" autoComplete="nickname" maxLength={NAME_MAX} value={name} onText={setName} error={at('name')} />
        <div className="field"><span className="field-label">Título</span><Tabs label="Título" options={titlesOpen(level).slice(-4).map((t) => [t, t] as const)} value={title} onChange={setTitle} /></div>
        <FormError text={error?.field === 'name' ? undefined : error?.text} />
        <Button type="submit" tone="primary" className="wide" disabled={busy}>{busy ? 'Um instante' : 'Salvar'}</Button>
      </section>
      <section className="panel">
        <h2>Avatares</h2>
        <ul className="avatar-grid">
          {all.map((id) => {
            const open = avatarOpen(id, level, bosses) || id === user.avatar
            const need = id in LEVEL_AVATARS ? `Nível ${LEVEL_AVATARS[id as keyof typeof LEVEL_AVATARS].level}` : 'Vença o chefe'
            return (
              <li key={id}>
                <button type="button" disabled={!open} aria-pressed={id === avatar} onClick={() => { unlockAudio(); play('flip'); setAvatar(id) }}>
                  <Avatar id={id} frame={id === avatar ? frame : 'simples'} off={!open} />
                  <b>{avatarName(id)}</b>
                  <small data-on={id === avatar || undefined}>{id === avatar ? 'Em uso' : open ? '' : need}</small>
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    </form>
  )
}
