import { FrameFire } from '../fx/FrameFire'
import { AnimatePresence } from 'motion/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useGameKeys } from '../../hooks/useGameKeys'
import { isStuck } from '../../game/hints'
import { canRedo, canUndo } from '../../game/history'
import { validateDeal } from '../../game/rules'
import { ARTIFACTS } from '../../modes/arcade/artifacts'
import { MAIN_ROUNDS } from '../../modes/arcade/balance'
import { BOSSES, CONSUMABLES, objectiveText } from '../../modes/arcade/content'
import { coinsNow, isEligible, objectiveMet, tollFor } from '../../modes/arcade/round'
import { heldNow, objectiveDone } from '../../modes/arcade/run'
import type { RoundConfig, RoundSnapshot } from '../../modes/arcade/types'
import { arcadeStuck, started, undoLeft, undoLimit, useGame } from '../../store/gameStore'
import { castPower, deal, hint, redoMove, undoMove } from '../../store/interactions'
import { arcadeSnapshotOf, snapshotOf, type ArcadeSession, type Session } from '../../store/session'
import { useBoard } from '../../store/boardStore'
import { useStage } from '../../store/stageStore'
import { useUi } from '../../store/uiStore'
import { formatNumber, formatTime } from '../../utils/format'
import { ArtifactIcon, ConsumableIcon } from '../game/arcadeIcons'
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
  const briefing = useGame((s) => s.briefing)
  const choosing = session?.kind === 'arcade' && briefing && outcome === null

  // O resultado espera a última carta pousar e o palco esvaziar: letreiro, conta e festa passam antes.
  const stageBusy = useStage((s) => s.current !== null)
  const [due, setDue] = useState<string | null>(null)
  useEffect(() => {
    if (!outcome || !id) return
    const timer = setTimeout(() => { setDue(id) }, outcomeDelay)
    return () => { clearTimeout(timer) }
  }, [outcome, outcomeDelay, id])
  useEffect(() => {
    if (!outcome || due !== id || !id || stageBusy) return
    const timer = setTimeout(() => { setRevealed(id) }, outcomeDelay === 0 ? 0 : 450)
    return () => { clearTimeout(timer) }
  }, [outcome, due, id, stageBusy, outcomeDelay])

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
    else if (now.kind === 'arcade') ask({ title: 'Começar outra corrida?', text: `Você volta à rodada 1 e a corrida atual, na rodada ${now.run.round}, conta como encerrada.`, yes: 'Começar outra', onYes: () => { navigate('game', () => { useGame.getState().giveUpRun(); useGame.getState().startArcade(undefined, now.run.deck, now.run.difficulty) }) } })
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
            {session.kind === 'arcade' && session.run.artifacts.length > 0 && (
              <ul className="codex codex-tight">{session.run.artifacts.map((a) => <li key={a.uid}><ArtifactIcon id={a.id} /><b>{ARTIFACTS[a.id].name}{a.level > 1 ? ' +' : ''}</b><span>{ARTIFACTS[a.id].text}</span></li>)}</ul>
            )}
            <div className="stack">
              <Button tone="primary" size="lg" data-autofocus onClick={() => { openOverlay(null) }}>Voltar ao jogo</Button>
              <Button onClick={askRestart}>{session.kind === 'arcade' ? 'Começar outra corrida' : 'Recomeçar partida'}</Button>
              <Button onClick={() => { openOverlay('settings') }}>Configurações</Button>
              {session.kind === 'arcade' && <Button onClick={() => { openOverlay('powers') }}>Guia do Arcade</Button>}
              {session.kind === 'arcade' && session.run.phase === 'round' && session.status === 'playing' && (
                <Button tone="danger" onClick={() => { ask({ title: 'Desistir da corrida?', text: 'A rodada conta como perdida e a corrida vai para o resumo.', yes: 'Desistir', onYes: () => { openOverlay(null); useGame.getState().giveUpRound() } }) }}>Desistir da corrida</Button>
              )}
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
          <Dialog key="powers" title="Guia do Arcade" wide tone="reward" onClose={() => { openOverlay(null) }}>
            <div className="dialog-scroll">
              <PowersPanel {...(session.kind === 'arcade' ? { session, onUse: (key: string) => { openOverlay(null); castPower(key) } } : {})} />
            </div>
            <div className="actions"><Button tone="primary" data-autofocus onClick={() => { openOverlay(null) }}>Voltar ao jogo</Button></div>
          </Dialog>
        )}
        {choosing && session.kind === 'arcade' && overlay === null && !confirm && <RoundIntro key={`intro-${session.run.round}`} session={session} onQuit={quit} />}
        {showOutcome && !confirm && overlay === null && <OutcomeDialog key={`outcome-${session.kind === 'arcade' ? `${session.run.round}-${session.run.phase}` : ''}`} session={session} outcome={outcome} onQuit={quit} />}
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

function Hud({ session, onPause }: { session: Session; onPause: () => void }) {
  return session.kind === 'arcade' ? <ArcadeHud session={session} onPause={onPause} /> : <ClassicHud session={session} onPause={onPause} />
}

/** Placar do Clássico e do Desafio diário. Também espera a conta entregar os pontos da sequência. */
function ClassicHud({ session, onPause }: { session: Exclude<Session, ArcadeSession>; onPause: () => void }) {
  const snapshot = snapshotOf(session)
  const held = useStage((s) => s.held)
  return (
    <header className="hud">
      <LogoLine />
      <dl>
        <div className="meter meter-score">
          <dt>Pontos</dt>
          <dd><CountUp value={Math.max(0, snapshot.score - held)} /></dd>
        </div>
        <div className="meter">
          <dt><Label full="Movimentos" short="Mov." /></dt>
          <dd><CountUp value={snapshot.moves} duration={0.2} /></dd>
          <RhythmBadge />
        </div>
        <div className="meter"><dt>Tempo</dt><dd><Clock /></dd></div>
        <div className="meter">
          <dt><Label full="Sequências" short="Seq." /></dt>
          <dd key={snapshot.table.completed.length} className="pop">{snapshot.table.completed.length}<small>/8</small></dd>
        </div>
      </dl>
      <Button icon={<PixelIcon name="pause" />} aria-label="Pausar" onClick={onPause} />
    </header>
  )
}

/** Placar do Arcade: meta com barra, sequências contra o mínimo, moedas e o que resta no monte. */
function ArcadeHud({ session, onPause }: { session: ArcadeSession; onPause: () => void }) {
  const state = arcadeSnapshotOf(session)
  const { config } = session
  // A conta em cena ainda está levando os pontos: o placar só soma quando eles chegam.
  const score = Math.max(0, state.score - useStage((s) => s.held))
  const done = state.table.completed.length
  const deals = state.table.stock.length / state.table.columns.length
  const eligible = isEligible(config, state)
  return (
    <header className="hud">
      <LogoLine />
      <dl>
        <div className="meter meter-score" data-done={score >= config.target || undefined}>
          <dt>Meta {formatNumber(config.target)}</dt>
          <dd><CountUp value={score} /></dd>
          <i style={{ transform: `scaleX(${Math.min(1, score / config.target)})` }} />
        </div>
        <div className="meter" data-done={done >= config.minSequences || undefined}>
          <dt><Label full="Sequências" short="Seq." /></dt>
          <dd key={done} className="pop">{done}<small>/{config.minSequences}</small></dd>
        </div>
        <div className="meter meter-coins">
          <dt>Moedas</dt>
          <dd className="coins"><PixelIcon name="coin" />{coinsNow(config, state.round)}</dd>
        </div>
        <div className="meter">
          <dt>Monte</dt>
          <dd>{deals}<small>{deals === 1 ? ' vez' : ' vezes'}</small></dd>
        </div>
      </dl>
      <Button icon={<PixelIcon name="pause" />} aria-label="Pausar" onClick={onPause} data-eligible={eligible || undefined} />
    </header>
  )
}

/** Progresso do objetivo, quando dá para contar. */
function objectiveProgress(config: RoundConfig, state: RoundSnapshot): string {
  const o = config.objective
  if (!o) return ''
  if (o.id === 'free-three') return ` (${Math.min(3, state.round.freed.length)}/3)`
  if (o.id === 'reveal') return ` (${Math.min(o.goal, state.round.revealed.length)}/${o.goal})`
  return ''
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
  const { config, run } = session
  const boss = config.boss ? BOSSES[config.boss] : null
  const objective = config.objective
  const goalDone = objective ? state.round.objectiveDone || objectiveMet(config, state) : false
  const purityKept = objective?.id === 'no-consumables' && objectiveDone(config, state)
  const goalFailed = objective?.id === 'no-consumables' && state.round.used > 0
  const hand = heldNow(state, session.spent)
  const playing = session.status === 'playing'
  const arriving = useStage((s) => s.arriving)
  const incoming = arriving ? hand.findLast((h) => h.id === arriving)?.key : undefined
  const rules = boss ? config.rules.map((r) => `${BOSSES[r].name}: ${BOSSES[r].text}`).join(' ') : ''
  return (
    <section className="arcade-bar" aria-label="Rodada do Arcade">
      <p className="chip chip-round">
        {run.round > MAIN_ROUNDS ? <>Infinito {run.round - MAIN_ROUNDS}</> : <>Rodada {run.round}<small>/{MAIN_ROUNDS}</small></>}
      </p>
      {boss && (
        <button type="button" className="chip chip-boss" data-tone="bad" onClick={() => { notify(rules) }} title={rules}>
          <b><PixelIcon name="skull" />{boss.name}</b><span>{config.boss === 'weaver' ? config.rules.map((r) => BOSSES[r].name).join(' e ') : boss.text}</span>
        </button>
      )}
      {objective && (
        <button
          type="button"
          className="chip chip-goal"
          data-state={goalDone || purityKept ? 'done' : goalFailed ? 'failed' : 'open'}
          onClick={() => { notify(`Objetivo: ${objectiveText(objective)}. Vale 50 pontos e 3 moedas a mais`) }}
        >
          <b>{goalDone ? 'Objetivo cumprido' : goalFailed ? 'Objetivo perdido' : 'Objetivo'}</b>
          <span>{objectiveText(objective)}{goalDone ? '' : objectiveProgress(config, state)}</span>
        </button>
      )}
      <button
        type="button"
        className="chip chip-perks"
        aria-label={`Artefatos: ${run.artifacts.map((a) => ARTIFACTS[a.id].name).join(', ') || 'nenhum'}`}
        title="Artefatos, na ordem da conta"
        onClick={() => { useUi.getState().openOverlay('powers') }}
      >
        <span className="perk-icons artifact-row" aria-hidden="true">
          {Array.from({ length: run.artifactSlots }, (_, i) => {
            const artifact = run.artifacts[i]
            return artifact
              ? <span key={artifact.uid} data-artifact={artifact.id} data-level={artifact.level > 1 || undefined} title={`${ARTIFACTS[artifact.id].name}: ${ARTIFACTS[artifact.id].text}`}><ArtifactIcon id={artifact.id} /></span>
              : <i key={i} />
          })}
        </span>
      </button>
      <div className="powers" role="group" aria-label="Poderes">
        {state.round.teleport && <span className="active-power">Teleporte pronto</span>}
        {Array.from({ length: config.consumableSlots }, (_, i) => {
          const held = hand[i]
          if (!held) return <span key={i} className="power-slot" aria-hidden="true" />
          const info = CONSUMABLES[held.id]
          const toll = tollFor(config, state.round, held.id)
          const blocked = (info.info && config.rules.includes('fog')) || !playing
          const text = `${info.name}: ${info.text}${toll > 0 ? ` Pedágio: ${toll} moedas.` : ''}`
          return (
            <button
              key={held.key}
              type="button"
              className="btn power"
              data-tone="reward"
              data-arriving={held.key === incoming || undefined}
              aria-pressed={targeting === held.key}
              disabled={blocked}
              title={text}
              aria-label={text}
              aria-keyshortcuts={String(i + 1)}
              onClick={() => { castPower(held.key) }}
            >
              <ConsumableIcon id={held.id} />
              <span>{info.name}</span>
              {toll > 0 && <em className="toll"><PixelIcon name="coin" />{toll}</em>}
            </button>
          )
        })}
        <Button className="power-info" icon={<PixelIcon name="help" />} aria-label="Guia do Arcade" title="Artefatos, poderes e chefes" aria-keyshortcuts="I" onClick={() => { useUi.getState().openOverlay('powers') }} />
      </div>
    </section>
  )
}

/** Mesa sem saída: oferece voltar jogadas, ou encerrar. Sem desfazer, a partida acaba sozinha. */
function StuckBanner({ session }: { session: Session }) {
  const { table } = snapshotOf(session)
  const stuck = useMemo(() => (session.kind === 'arcade' ? arcadeStuck(session) : isStuck(table)), [session, table])
  if (session.status !== 'playing' || !stuck || !undoLeft(session)) return null
  // No Arcade com a meta batida, travar não é derrota: basta avançar.
  if (session.kind === 'arcade' && isEligible(session.config, arcadeSnapshotOf(session))) return null
  return (
    <div className="stuck" role="alert">
      <p><b>Acabou por aqui.</b> Nenhuma jogada vira carta nem fecha sequência. Volte jogadas para tentar outro caminho.</p>
      <div className="stuck-actions">
        <Button size="sm" tone="select" silent icon={<PixelIcon name="undo" />} onClick={undoMove}>Desfazer</Button>
        <Button size="sm" tone="danger" onClick={() => { useGame.getState().endStuck() }}>{session.kind === 'arcade' ? 'Perder a rodada' : 'Encerrar partida'}</Button>
      </div>
    </div>
  )
}

function Controls({ session, onOptions }: { session: Session; onOptions: () => void }) {
  const { table } = snapshotOf(session)
  const left = session.kind === 'arcade' ? undoLimit(session) - session.undos : null
  const size = table.columns.length
  const dealError = validateDeal(table)
  const eligible = session.kind === 'arcade' && session.status === 'playing' && isEligible(session.config, arcadeSnapshotOf(session))
  return (
    <nav className="controls" aria-label="Ações da partida">
      {eligible && (
        <Button tone="reward" className="advance" icon={<PixelIcon name="arrow" />} aria-keyshortcuts="A" onClick={() => { useGame.getState().advanceRound() }}>
          Avançar<i> rodada</i>
        </Button>
      )}
      <Button silent icon={<PixelIcon name="undo" />} disabled={!canUndo<unknown, unknown>(session.history) || left === 0} onClick={undoMove} aria-keyshortcuts="Z">
        Desfazer{left !== null && <em>{left}</em>}
      </Button>
      <Button silent icon={<PixelIcon name="redo" />} disabled={!canRedo<unknown, unknown>(session.history)} onClick={redoMove} aria-keyshortcuts="Y">Refazer</Button>
      <Button silent tone="select" icon={<PixelIcon name="bulb" />} onClick={hint} aria-keyshortcuts="H">Dica</Button>
      <Button silent tone="primary" icon={<PixelIcon name="cards" />} disabled={dealError === 'stock-empty'} onClick={deal} aria-keyshortcuts="D" className="deal-button">
        Distribuir<i> {size} cartas</i>
      </Button>
      <Button icon={<PixelIcon name="gear" />} onClick={onOptions}>Opções</Button>
    </nav>
  )
}
