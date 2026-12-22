import { titleOf } from '../../modes/prizes'
import { levelOf } from '../../modes/progress'
import { play, unlockAudio } from '../../services/audio'
import { useAccount } from '../../store/accountStore'
import { useProgress } from '../../store/progressStore'
import { useUi } from '../../store/uiStore'
import { formatNumber, plural } from '../../utils/format'
import { Button } from '../ui/Button'
import { PixelIcon } from '../ui/PixelIcon'
import { useFrame } from './hooks'
import { Avatar, Bar } from './parts'

/** Quem está jogando, no menu: com conta, nível e barra; sem conta, o convite. */
export function PlayerCard() {
  const { user, ready, state, waiting, show } = useAccount()
  const xp = useProgress((s) => s.xp)
  const navigate = useUi((s) => s.navigate)
  const { level, into, need } = levelOf(xp)
  const frame = useFrame(xp)
  const open = () => { unlockAudio(); play('button'); navigate('profile') }
  const login = () => { show('login'); navigate('auth') }

  if (!user) {
    return (
      <section className="panel guest-card" aria-label="Jogador">
        <button type="button" onClick={open}>
          <Avatar id="ametista" frame="simples" size="sm" off />
          <span>
            <b>Jogando sem conta</b>
            <small>{ready ? 'Com conta, seu progresso vai junto para outro aparelho.' : `Nível ${level}, ${formatNumber(into)} de ${formatNumber(need)} XP`}</small>
          </span>
        </button>
        {ready && <Button tone="primary" className="wide" onClick={login}>Entrar ou criar conta</Button>}
      </section>
    )
  }
  return (
    <div className="player-card-wrap">
      <button type="button" className="player-card" onClick={open} aria-label={`Perfil de ${user.name}, nível ${level}`}>
        <Avatar id={user.avatar} frame={frame} />
        <span className="player-id"><span><b>{user.name}</b><small>{titleOf(user.title, level)}</small></span><span className="lvl">{level}</span></span>
        <span className="player-xp"><Bar value={into / need} /><small>{formatNumber(into)} de {formatNumber(need)} XP</small></span>
      </button>
      {state === 'expired'
        ? <Button tone="reward" size="sm" className="wide" onClick={login}>Entre de novo para salvar</Button>
        : waiting > 0 && state === 'offline' && <p className="sync-line" data-tone="wait"><PixelIcon name="clock" />{plural(waiting, 'partida esperando', 'partidas esperando')} para enviar</p>}
    </div>
  )
}

export function PassCard() {
  return (
    <button type="button" className="pass-card" disabled>
      <PixelIcon name="ticket" />
      <span><b>Passe da Teia</b><small>Uma temporada de prêmios jogando</small></span>
      <em>Em breve</em>
    </button>
  )
}
