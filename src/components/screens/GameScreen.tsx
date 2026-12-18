import { FrameFire } from '../fx/FrameFire'
import { AnimatePresence } from 'motion/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useGameKeys } from '../../hooks/useGameKeys'
import { isStuck } from '../../game/hints'
import { canRedo, canUndo } from '../../game/history'
import { validateDeal } from '../../game/rules'
import { BOSSES, COINS, MODIFIERS, objectiveText, PERK_SLOTS, PERKS, POWERS, TOTAL_ROUNDS } from '../../modes/arcade/catalog'
import { multiplier, objectiveProgress, powerSlots, undoLimit } from '../../modes/arcade/mode'
import { started, undoLeft, useGame } from '../../store/gameStore'
import { castPower, deal, hint, redoMove, undoMove } from '../../store/interactions'
import { arcadeSnapshotOf, snapshotOf, type ArcadeSession, type Session } from '../../store/session'
import { useBoard } from '../../store/boardStore'
import { useUi } from '../../store/uiStore'
import { formatMult, formatNumber, formatTime, plural } from '../../utils/format'
import { PerkIcon, PowerIcon } from '../game/arcadeIcons'
import { Board } from '../game/Board'
import { Button } from '../ui/Button'
import { CountUp } from '../ui/CountUp'
import { Dialog } from '../ui/Dialog'
import { LogoLine } from '../ui/Logo'
import { HelpPanel } from './HelpPanel'
import { OutcomeDialog } from './OutcomeDialog'
import { RoundIntro } from './RoundIntro'
import { PowersPanel } from './PowersPanel'
import { SettingsPanel } from './SettingsPanel'
import { PixelIcon } from '../ui/PixelIcon'

export function GameScreen() {
  const session = useGame((s) => s.session)
  const outcome = useGame((s) => s.outcome)
  const outcomeDelay = useGame((s) => s.outcomeDelay)
  const { overlay, confirm, openOverlay, ask, navigate } = useUi()
  const curtain = useUi((s) => s.curtain)
  const id = session?.id
  const [revealed, setRevealed] = useState<string | null>(null)
  const showOutcome = outcome !== null && revealed === id
  const choosing = session?.kind === 'arcade' && session.run.phase === 'choose' && outcome === null

  // O resultado espera a última carta pousar.
  useEffect(() => {
    if (!outcome || !id) return
    const timer = setTimeout(() => { setRevealed(id) }, outcomeDelay)
    return () => { clearTimeout(timer) }
  }, [outcome, outcomeDelay, id])

  const paused = overlay !== null || confirm !== null
  useEffect(() => {
    if (paused || curtain !== 'idle') return
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      // Aba escondida não conta tempo.
      if (!document.hidden) useGame.getState().tick(Math.min(1000, now - last))
      last = now
    }, 250)
    return () => { clearInterval(timer) }
  }, [paused, curtain])

  const askRestart = useCallback(() => {
    const now = useGame.getState().session
    if (!now) return
    const restart = () => { navigate('game', () => { useGame.getState().restart() }) }
    if (!started(now)) restart()
    else if (now.kind === 'arcade') ask({ title: 'Começar outra corrida?', text: `Você volta à rodada 1 e perde a corrida atual, na rodada ${now.run.round}.`, yes: 'Começar outra', onYes: () => { navigate('game', () => { useGame.getState().giveUpRun(); useGame.getState().startArcade(undefined, now.run.difficulty, now.run.stake) }) } })
    else ask({ title: 'Recomeçar a partida?', text: 'As mesmas cartas voltam à posição inicial. O andamento atual será perdido.', yes: 'Recomeçar', onYes: restart })
  }, [ask, navigate])

  const quit = () => { navigate('menu', () => { useGame.getState().leave() }) }
  useGameKeys(!paused && !choosing && outcome === null && curtain === 'idle', askRestart)

  if (!session) return null
  return (
    <>
      <main className="game" data-mode={session.kind} inert={paused || showOutcome || choosing}>
        <Hud session={session} onPause={() => { openOverlay('pause') }} />
        {session.kind === 'arcade' && <ArcadeBar session={session} />}
        <Board key={session.id} session={session} />
        <FrameFire key={`fire-${session.id}`} />
        <StuckBanner session={session} />
        <Controls session={session} onOptions={() => { openOverlay('settings') }} />
      </main>
      <AnimatePresence>
        {overlay === 'pause' && (
          <Dialog key="pause" title="Pausa" onClose={() => { openOverlay(null) }}>
            <p className="pause-line">{formatTime(useGame.getState().elapsed)}, {formatNumber(snapshotOf(session).score)} pontos</p>
            {session.kind === 'arcade' && session.run.perks.length > 0 && (
              <ul className="codex codex-tight">{session.run.perks.map((p) => <li key={p}><PerkIcon id={p} /><b>{PERKS[p].name}</b><span>{PERKS[p].text}</span></li>)}</ul>
            )}
            <div className="stack">
              <Button tone="primary" size="lg" data-autofocus onClick={() => { openOverlay(null) }}>Voltar ao jogo</Button>
              <Button onClick={askRestart}>{session.kind === 'arcade' ? 'Começar outra corrida' : 'Recomeçar partida'}</Button>
              <Button onClick={() => { openOverlay('settings') }}>Configurações</Button>
              {session.kind === 'arcade' && <Button onClick={() => { openOverlay('powers') }}>Guia de poderes</Button>}
              <Button onClick={() => { openOverlay('help') }}>Como jogar</Button>
              <Button onClick={quit}>Salvar e sair</Button>
            </div>
          </Dialog>
        )}
        {overlay === 'settings' && (
          <Dialog key="settings" title="Configurações" wide onClose={() => { openOverlay(null) }}>
            <div className="dialog-scroll"><SettingsPanel /></div>
            <div className="actions"><Button tone="primary" data-autofocus onClick={() => { openOverlay(null) }}>Voltar ao jogo</Button></div>
          </Dialog>
        )}
        {overlay === 'help' && (
          <Dialog key="help" title="Como jogar" wide onClose={() => { openOverlay(null) }}>
            <div className="dialog-scroll"><HelpPanel onPowers={() => { openOverlay('powers') }} /></div>
            <div className="actions"><Button tone="primary" data-autofocus onClick={() => { openOverlay(null) }}>Voltar ao jogo</Button></div>
          </Dialog>
        )}
        {overlay === 'powers' && (
          <Dialog key="powers" title="Poderes" wide tone="reward" onClose={() => { openOverlay(null) }}>
            <div className="dialog-scroll">
              <PowersPanel {...(session.kind === 'arcade' ? { session, onUse: (power) => { openOverlay(null); castPower(power) } } : {})} />
            </div>
            <div className="actions"><Button tone="primary" data-autofocus onClick={() => { openOverlay(null) }}>Voltar ao jogo</Button></div>
          </Dialog>
        )}
        {choosing && session.kind === 'arcade' && overlay === null && !confirm && <RoundIntro key={`intro-${session.run.round}`} session={session} onQuit={quit} />}
        {showOutcome && !confirm && <OutcomeDialog key={`outcome-${outcome.kind === 'arcade' ? outcome.run.phase : ''}`} session={session} outcome={outcome} onQuit={quit} />}
      </AnimatePresence>
    </>
  )
}

function Clock() {
  const seconds = useGame((s) => Math.floor(s.elapsed / 1000))
  return <>{formatTime(seconds * 1000)}</>
}

/** Rótulo abreviado no celular; leitores de tela ouvem sempre o nome inteiro. */
function Label({ full, short }: { full: string; short: string }) {
  return <><span className="label-full">{full}</span><span className="label-short" aria-hidden="true">{short}</span></>
}

/** Nível do fogo no medidor: 0 apagado, 3 em brasa. */
const comboHeat = (combo: number): number => (combo >= 12 ? 3 : combo >= 8 ? 2 : combo >= 4 ? 1 : 0)

/**
 * Combo e multiplicador. Cada subida dá um tranco torto no número; acima de 4
 * o medidor pega fogo, e o fogo cresce; ao quebrar, o número cai e treme.
 */
function ComboMeter({ combo, mult }: { combo: number; mult: number }) {
  const [seen, setSeen] = useState(combo)
  const [change, setChange] = useState<{ kind: 'up' | 'break'; lost: number; n: number } | null>(null)
  if (combo !== seen) {
    setSeen(combo)
    setChange({ kind: combo > seen ? 'up' : 'break', lost: seen - combo, n: (change?.n ?? 0) + 1 })
  }
  const heat = comboHeat(combo)
  useEffect(() => {
    document.documentElement.dataset['heat'] = String(heat)
    return () => { delete document.documentElement.dataset['heat'] }
  }, [heat])
  // Inclinação que varia a cada subida, sem sorteio no render.
  const tilt = ((combo * 37) % 13) - 6
  return (
    <div className="meter meter-mult" data-heat={heat} data-change={change?.kind} style={{ '--tilt': `${tilt}deg` } as React.CSSProperties}>
      {heat > 0 && (
        <span className="embers" aria-hidden="true">
          {Array.from({ length: 4 + heat * 3 }, (_, i) => <i key={i} style={{ '--i': i, '--x': `${(i * 41) % 100}%` } as React.CSSProperties} />)}
        </span>
      )}
      <dt>Combo <b key={`c${change?.n ?? 0}`} className="combo-num">{combo}</b></dt>
      <dd key={`m${change?.n ?? 0}`} className={change?.kind === 'break' ? 'mult-break' : change ? 'mult-pop' : undefined}>{formatMult(mult)}</dd>
      {change?.kind === 'break' && change.lost > 2 && <span key={`l${change.n}`} className="combo-lost" aria-hidden="true">-{change.lost}</span>}
    </div>
  )
}

function Hud({ session, onPause }: { session: Session; onPause: () => void }) {
  const snapshot = snapshotOf(session)
  const arcade = session.kind === 'arcade' ? arcadeSnapshotOf(session).arcade : null
  const goal = session.kind === 'arcade' ? session.config.target : null
  return (
    <header className="hud">
      <LogoLine />
      <dl>
        <div className="meter meter-score">
          <dt>{goal ? `Meta ${formatNumber(goal)}` : 'Pontos'}</dt>
          <dd><CountUp value={snapshot.score} /></dd>
          {goal && <i style={{ transform: `scaleX(${Math.min(1, snapshot.score / goal)})` }} />}
        </div>
        <div className="meter" data-alert={(arcade && arcade.movesLeft <= 10) || undefined}>
          <dt>{arcade ? 'Restam' : <Label full="Movimentos" short="Mov." />}</dt>
          <dd><CountUp value={arcade ? arcade.movesLeft : snapshot.moves} duration={0.2} /></dd>
          {!arcade && <RhythmBadge />}
        </div>
        {session.kind === 'arcade' && arcade
          ? (
<ComboMeter combo={arcade.combo} mult={multiplier(session.config, arcade.combo)} />
          )
          : <div className="meter"><dt>Tempo</dt><dd><Clock /></dd></div>}
        <div className="meter">
          <dt><Label full="Sequências" short="Seq." /></dt>
          <dd key={snapshot.table.completed.length} className="pop">{snapshot.table.completed.length}<small>/8</small></dd>
        </div>
      </dl>
      <Button icon={<PixelIcon name="pause" />} aria-label="Pausar" onClick={onPause} />
    </header>
  )
}

/** Nível do calor no Clássico, pelo ritmo de jogadas boas. */
const rhythmHeat = (rhythm: number): number => (rhythm >= 16 ? 3 : rhythm >= 10 ? 2 : rhythm >= 5 ? 1 : 0)

/** Selo de ritmo no Clássico: aparece a partir de 3 jogadas boas seguidas e aquece a mesa. */
function RhythmBadge() {
  const rhythm = useBoard((s) => s.rhythm)
  const heat = rhythmHeat(rhythm)
  useEffect(() => {
    document.documentElement.dataset['heat'] = String(heat)
    return () => { delete document.documentElement.dataset['heat'] }
  }, [heat])
  if (rhythm < 3) return null
  return (
    <span className="rhythm" data-heat={heat} key={rhythm} aria-label={`Ritmo ${rhythm}`}>
      <PixelIcon name="flame" />{rhythm}
    </span>
  )
}

function ArcadeBar({ session }: { session: ArcadeSession }) {
  const notify = useUi((s) => s.notify)
  const targeting = useBoard((s) => s.targeting)
  const state = arcadeSnapshotOf(session)
  const { config } = session
  const modifier = MODIFIERS[config.modifier]
  const boss = config.boss ? BOSSES[config.boss] : null
  const goal = objectiveProgress(config, state)
  const { powers, wild, spark } = state.arcade
  const slots = powerSlots(session.run.perks)
  return (
    <section className="arcade-bar" aria-label="Rodada do Arcade">
      <p className="chip chip-round">Rodada {config.round}<small>/{TOTAL_ROUNDS}</small></p>
      {boss
        ? (
          <button type="button" className="chip chip-boss" data-tone="bad" onClick={() => { notify(`${boss.name}: ${boss.text}`) }} title={boss.text}>
            <b><PixelIcon name="skull" />{boss.name}</b><span>{boss.text}</span>
          </button>
        )
        : (
          <button type="button" className="chip" data-tone={modifier.tone} onClick={() => { notify(modifier.text) }} title={modifier.text}>
            <b>{modifier.name}</b><span>{modifier.text}</span>
          </button>
        )}
      <button
        type="button"
        className="chip chip-goal"
        data-state={goal.done ? 'done' : goal.failed ? 'failed' : 'open'}
        onClick={() => { notify(`Objetivo: ${objectiveText(config.objective)}. Vale ${COINS.objective} moedas a mais`) }}
      >
        <b data-state-label={goal.done ? 'Cumprido' : goal.failed ? 'Perdido' : undefined}>{goal.done ? 'Objetivo cumprido' : goal.failed ? 'Objetivo perdido' : 'Objetivo'}</b>
        <span>{objectiveText(config.objective)}{!goal.done && !goal.failed && goal.goal > 1 && config.objective.id !== 'spare' ? ` (${goal.value}/${goal.goal})` : ''}</span>
      </button>
      <button
        type="button"
        className="chip chip-perks"
        aria-label={`${plural(session.run.coins, 'moeda', 'moedas')}. Talentos: ${session.run.perks.map((p) => PERKS[p].name).join(', ') || 'nenhum'}`}
        title="Talentos, na ordem da conta"
        onClick={() => { useUi.getState().openOverlay('powers') }}
      >
        <span className="coins"><PixelIcon name="coin" />{session.run.coins}</span>
        <span className="perk-icons" aria-hidden="true">
          {Array.from({ length: PERK_SLOTS }, (_, i) => {
            const perk = session.run.perks[i]
            return perk ? <span key={perk} data-perk={perk}><PerkIcon id={perk} /></span> : <i key={i} />
          })}
        </span>
      </button>
      <div className="powers" role="group" aria-label="Poderes">
        {wild && <span className="active-power">Salto pronto</span>}
        {spark > 0 && <span className="active-power">Faísca: {spark}</span>}
        {Array.from({ length: slots }, (_, i) => {
          const power = powers[i]
          if (!power) return <span key={i} className="power-slot" aria-hidden="true" />
          return (
            <button
              key={i}
              type="button"
              className="btn power"
              data-tone="reward"
              aria-pressed={targeting === power}
              disabled={config.modifier === 'eclipse'}
              title={`${POWERS[power].name}: ${POWERS[power].text}`}
              aria-label={`${POWERS[power].name}: ${POWERS[power].text}`}
              onClick={() => { castPower(power) }}
            >
              <PowerIcon id={power} />
              <span>{POWERS[power].name}</span>
            </button>
          )
        })}
        <Button className="power-info" icon={<PixelIcon name="help" />} aria-label="Guia de poderes" title="O que cada poder faz" aria-keyshortcuts="I" onClick={() => { useUi.getState().openOverlay('powers') }} />
      </div>
    </section>
  )
}

/** Mesa sem saída: oferece voltar jogadas, ou encerrar. Sem desfazer, a partida acaba sozinha. */
function StuckBanner({ session }: { session: Session }) {
  const { table } = snapshotOf(session)
  const stuck = useMemo(() => isStuck(table), [table])
  if (session.status !== 'playing' || !stuck || !undoLeft(session)) return null
  return (
    <div className="stuck" role="alert">
      <p><b>Acabou por aqui.</b> Nenhuma jogada vira carta nem fecha sequência. Volte jogadas para tentar outro caminho.</p>
      <div className="stuck-actions">
        <Button size="sm" tone="select" silent icon={<PixelIcon name="undo" />} onClick={undoMove}>Desfazer</Button>
        <Button size="sm" tone="danger" onClick={() => { useGame.getState().endStuck() }}>{session.kind === 'arcade' ? 'Encerrar corrida' : 'Encerrar partida'}</Button>
      </div>
    </div>
  )
}

function Controls({ session, onOptions }: { session: Session; onOptions: () => void }) {
  const { table } = snapshotOf(session)
  const left = session.kind === 'arcade' ? undoLimit(session.run, session.config.boss) - session.undos : null
  const dealError = validateDeal(table)
  return (
    <nav className="controls" aria-label="Ações da partida">
      <Button silent icon={<PixelIcon name="undo" />} disabled={!canUndo<unknown, unknown>(session.history) || left === 0} onClick={undoMove} aria-keyshortcuts="Z">
        Desfazer{left !== null && <em>{left}</em>}
      </Button>
      <Button silent icon={<PixelIcon name="redo" />} disabled={!canRedo<unknown, unknown>(session.history)} onClick={redoMove} aria-keyshortcuts="Y">Refazer</Button>
      <Button silent tone="select" icon={<PixelIcon name="bulb" />} onClick={hint} aria-keyshortcuts="H">Dica</Button>
      <Button silent tone="primary" icon={<PixelIcon name="cards" />} disabled={dealError === 'stock-empty'} onClick={deal} aria-keyshortcuts="D" className="deal-button">
        Distribuir<i> 10 cartas</i>
      </Button>
      <Button icon={<PixelIcon name="gear" />} onClick={onOptions}>Opções</Button>
    </nav>
  )
}
