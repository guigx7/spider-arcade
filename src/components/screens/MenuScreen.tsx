import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { backUrl, faceUrl } from '../../art/sprites'
import type { Rank, Suit } from '../../game/types'
import { dateKey } from '../../modes/daily'
import { loadRun, loadSession, savedSessions, sessionOrigin } from '../../services/sessionStorage'
import { useAccount } from '../../store/accountStore'
import { useGame } from '../../store/gameStore'
import { snapshotOf, type SessionKind } from '../../store/session'
import { isReduced, useSettings } from '../../store/settingsStore'
import { useStats } from '../../store/statsStore'
import { useUi } from '../../store/uiStore'
import { formatAgo, formatNumber, formatTime, suitsLabel } from '../../utils/format'
import { appVersion } from '../../utils/version'
import { PassCard, PlayerCard } from '../account/PlayerCard'
import { TableEmblem } from '../game/TableEmblem'
import { Button } from '../ui/Button'
import { Logo } from '../ui/Logo'
import { PixelIcon } from '../ui/PixelIcon'

function describe(kind: SessionKind): string | null {
  const saved = loadSession(kind)
  if (!saved) {
    const run = kind === 'arcade' ? loadRun() : null
    return run ? `Arcade, loja da rodada ${run.round}` : null
  }
  const { session, elapsed } = saved
  if (session.kind === 'arcade') return `Arcade, rodada ${session.run.round}`
  const { table } = snapshotOf(session)
  const name = session.kind === 'daily' ? 'Desafio diário' : 'Clássico'
  return `${name}, ${suitsLabel(session.config.suits)}, ${table.completed.length} de 8 em ${formatTime(elapsed)}`
}

function latestSession(): { kind: SessionKind; text: string } | null {
  for (const { kind, savedAt } of savedSessions(dateKey())) {
    const text = describe(kind)
    const from = sessionOrigin(kind)
    if (text) return { kind, text: from ? `${text}, do ${from.kind === 'cel' ? 'celular' : 'computador'} ${formatAgo(savedAt)}` : text }
  }
  return null
}

export function MenuScreen() {
  const navigate = useUi((s) => s.navigate)
  const notify = useUi((s) => s.notify)
  const resume = useGame((s) => s.resume)
  const daily = useStats((s) => s.daily[dateKey()])

  // Relê os saves quando o servidor traz novidade de outro aparelho.
  const synced = useAccount((s) => `${s.user?.id ?? ''}:${s.syncedAt ?? 0}`)
  const latest = useMemo(() => (synced ? latestSession() : null), [synced])
  // Abrir o menu é um bom momento para buscar a partida do outro aparelho.
  useEffect(() => { if (useAccount.getState().user) void useAccount.getState().sync() }, [])

  const goOn = () => {
    if (!latest) return
    if (resume(latest.kind)) navigate('game')
    else notify('Esse jogo salvo não pôde ser aberto', 'bad')
  }

  return (
    <main className="menu">
      <div className="menu-main">
        <h1><Logo /></h1>
        <nav className="menu-nav" aria-label="Menu principal">
          {latest && (
            <Button hero tone="select" size="lg" icon={<PixelIcon name="play" />} onClick={goOn} data-autofocus>
              Continuar<small>{latest.text}</small>
            </Button>
          )}
          <Button hero={!latest} tone="primary" size="lg" icon={<PixelIcon name="spade" />} onClick={() => { navigate('new') }}>Jogar<small>Clássico, em três dificuldades</small></Button>
          <Button tone="reward" size="lg" icon={<PixelIcon name="calendar" />} onClick={() => { navigate('daily') }}>
            Desafio diário
            <small>{daily?.won ? `Vencido hoje com ${formatNumber(daily.score)} pontos` : 'Um baralho por dia, igual para todos'}</small>
          </Button>
          <Button tone="danger" size="lg" icon={<PixelIcon name="swords" />} onClick={() => { navigate('arcade') }}>Arcade<small>Nove rodadas, combos e poderes</small></Button>
          <div className="menu-row">
            <Button icon={<PixelIcon name="trophy" />} onClick={() => { navigate('achievements') }}>Conquistas</Button>
            <Button icon={<PixelIcon name="gear" />} onClick={() => { navigate('settings') }}><span className="long">Configurações</span><span className="short">Ajustes</span></Button>
            <Button icon={<PixelIcon name="help" />} onClick={() => { navigate('help') }}>Como jogar</Button>
          </div>
        </nav>
        {appVersion() && <p className="app-version">Versão {appVersion()}</p>}
      </div>
      <div className="menu-side">
        <Showcase />
        <div className="menu-dock"><PlayerCard /><PassCard /></div>
      </div>
    </main>
  )
}

const FAN: readonly (readonly [Suit, Rank] | 'back')[] = [['hearts', 12], 'back', ['spades', 13], ['clubs', 11], ['diamonds', 1]]
/** Lugares do leque, do fundo para a frente; os dois últimos esperam escondidos atrás. */
const SPOTS = [{ x: 0, y: -4, r: -2, z: 5 }, { x: -62, y: 14, r: -17, z: 3 }, { x: 64, y: 8, r: 17, z: 4 }, { x: 22, y: 2, r: 8, z: 2 }, { x: -22, y: 4, r: -9, z: 1 }] as const

/** Leque de cartas que acompanha o ponteiro e se embaralha sozinho; tocar embaralha na hora. */
function Showcase() {
  const { theme, deck } = useSettings()
  const [turn, setTurn] = useState(0)
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const spring = { stiffness: 90, damping: 14 }
  const rotateY = useSpring(useTransform(px, [-1, 1], [-16, 16]), spring)
  const rotateX = useSpring(useTransform(py, [-1, 1], [12, -12]), spring)
  useEffect(() => {
    if (isReduced()) return
    const timer = setTimeout(() => { setTurn((n) => n + 1) }, turn === 0 ? 5200 : 3600)
    return () => { clearTimeout(timer) }
  }, [turn])

  return (
    <div
      className="showcase"
      aria-hidden="true"
      onPointerDown={() => { if (!isReduced()) setTurn((n) => n + 1) }}
      onPointerMove={(e) => {
        if (isReduced()) return
        const box = e.currentTarget.getBoundingClientRect()
        px.set(((e.clientX - box.left) / box.width) * 2 - 1)
        py.set(((e.clientY - box.top) / box.height) * 2 - 1)
      }}
      onPointerLeave={() => { px.set(0); py.set(0) }}
    >
      <TableEmblem className="showcase-web" />
      <motion.div className="showcase-fan" style={{ rotateX, rotateY }}>
        {FAN.map((card, i) => {
          const spot = SPOTS[(i + turn) % SPOTS.length] as (typeof SPOTS)[number]
          return (
            <motion.img
              key={i}
              src={card === 'back' ? backUrl(theme, deck) : faceUrl(card[0], card[1], false, deck)}
              alt=""
              draggable={false}
              style={{ zIndex: spot.z }}
              initial={{ x: '0%', y: '130%', rotate: 0, opacity: 0 }}
              animate={{ x: `${spot.x}%`, y: `${spot.y}%`, rotate: spot.r, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 130, damping: 15, delay: turn === 0 ? 0.12 + i * 0.09 : i * 0.03 }}
            />
          )
        })}
      </motion.div>
    </div>
  )
}
