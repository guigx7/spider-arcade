import { columnOffsets, jolt, liveLayout, toScreen } from '../animation/layout.ts'
import { burst, floatText, webRing } from '../animation/particles.ts'
import { currentPace, DUR, type FxCue } from '../animation/timeline.ts'
import { POWERS, TAGS } from '../modes/arcade/catalog.ts'
import type { ArcadeEvent } from '../modes/arcade/types.ts'
import { useGame } from '../store/gameStore.ts'
import { snapshotOf } from '../store/session.ts'
import { useSettings } from '../store/settingsStore.ts'
import { tallyLength, useTally } from '../store/tallyStore.ts'
import { useBanner } from '../store/bannerStore.ts'
import { kick } from '../animation/energy.ts'
import { formatMult } from '../utils/format.ts'
import { multiplier } from '../modes/arcade/mode.ts'
import { useUi } from '../store/uiStore.ts'
import { THEMES } from '../themes/themes.ts'
import { play } from './audio.ts'
import { listen } from './bus.ts'

/** Liga a linha do tempo a som, partículas e textos flutuantes. */

let pending: ReturnType<typeof setTimeout>[] = []
/** Até quando uma conta de sequência ocupa a tela. */
let tallyUntil = 0
const later = (ms: number, fn: () => void) => { pending.push(setTimeout(fn, ms)) }

const color = (name: string) => THEMES[useSettings.getState().theme].css[name] as string

/** Ponto na tela sobre a última carta da coluna. */
function columnPoint(column: number): { x: number; y: number } {
  const layout = liveLayout()
  if (!layout) return { x: innerWidth / 2, y: innerHeight / 2 }
  const { session } = useGame.getState()
  const cards = session ? (snapshotOf(session).table.columns[column] ?? []) : []
  const depth = columnOffsets(cards, layout).at(-1) ?? 0
  return toScreen((layout.columnX[column] ?? 0) + layout.cardW / 2, layout.columnY + depth + layout.cardH / 2)
}

function perform(event: ArcadeEvent, comboLevel: number): void {
  switch (event.type) {
    case 'move': {
      play('move')
      kick(0.2)
      const p = columnPoint(event.to)
      burst({ ...p, count: 6, colors: [color('--table-line'), '#f2e9ce'], speed: 110, size: 5, life: 0.35, gravity: 200 })
      break
    }
    case 'deal':
      event.cardIds.forEach((_, i) => { later(i * DUR.dealStep * currentPace().scale, () => { play('dealCard', i) }) })
      break
    case 'flip': play('flip'); kick(0.3); break
    case 'complete': {
      play('run')
      kick(2.2)
      {
        const session = useGame.getState().session
        // No Arcade a conta da sequência é o grande momento; nos outros modos, a faixa.
        if (session && session.kind !== 'arcade') {
          const done = snapshotOf(session).table.completed.length
          later(260 * currentPace().scale, () => { useBanner.getState().show('Sequência!', 'primary', `${done} de 8`) })
        }
      }
      const p = columnPoint(event.column)
      const colors = [color('--reward'), color('--primary'), '#fff6dc', color('--selected')]
      const pace = currentPace().scale
      webRing(p.x, p.y, color('--reward'), 210, 0.7)
      // As faíscas acompanham a onda, e a explosão sai quando as cartas decolam.
      later((13 * DUR.cheerStep + DUR.cheer * 0.5) * pace, () => { burst({ ...p, count: 46, colors, speed: 420, size: 10, life: 0.9 }) })
      const layout = liveLayout()
      const slot = layout?.slots[event.slot]
      if (layout && slot) {
        const s = toScreen(slot.x + (layout.cardW * layout.slotScale) / 2, slot.y + (layout.cardH * layout.slotScale) / 2)
        later((13 * (DUR.cheerStep + DUR.runStep) + DUR.cheer * 0.5 + DUR.run) * pace, () => {
          webRing(s.x, s.y, color('--primary'), 95, 0.5)
          jolt()
          burst({ ...s, count: 22, colors, speed: 200, size: 7, life: 0.6 })
        })
      }
      useUi.getState().announce('Sequência completa')
      break
    }
    case 'score': {
      const p = event.column === undefined ? { x: innerWidth / 2, y: 90 } : columnPoint(event.column)
      const big = event.delta >= 100
      if (event.delta > 0) {
        play('gain', comboLevel)
        floatText(p.x, p.y - 20, `+${event.delta}`, big ? color('--reward') : color('--primary'), big ? 44 : 26)
      } else {
        play('lose')
        floatText(p.x, p.y - 10, String(event.delta), color('--danger'), 18)
      }
      break
    }
    case 'tally': {
      useTally.getState().show(event)
      break
    }
    case 'combo': comboFx(event); break
    case 'power':
      play('power')
      kick(1.5)
      { const p = event.column === undefined ? { x: innerWidth / 2, y: innerHeight * 0.4 } : columnPoint(event.column); webRing(p.x, p.y, color('--selected'), 240, 0.65) }
      burst({ ...(event.column === undefined ? { x: innerWidth / 2, y: innerHeight * 0.4 } : columnPoint(event.column)), count: 34, colors: [color('--selected'), '#ffffff', color('--primary')], speed: 340, gravity: 0 })
      break
    case 'reward': play('reward'); useUi.getState().notify(`Poder novo: ${POWERS[event.power].name}`, 'reward'); break
    case 'objective': play('reward'); useUi.getState().notify('Objetivo cumprido: 3 moedas a mais', 'reward'); break
    case 'win': celebrate(); break
  }
}

/** Centro do medidor de combo na tela. */
function meterPoint(): { x: number; y: number } | null {
  const rect = document.querySelector('.meter-mult')?.getBoundingClientRect()
  return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null
}

/** Combo: brasas no medidor, marcos a cada 5 e o estalo de quando quebra. */
function comboFx(event: Extract<ArcadeEvent, { type: 'combo' }>): void {
  const meter = meterPoint()
  const fire = [color('--reward'), color('--danger'), '#fff6dc']
  if (event.broken) {
    play(event.previous >= 3 ? 'comboBreak' : 'lose')
    if (event.previous >= 3 && meter) {
      burst({ ...meter, count: 18, colors: [color('--danger'), '#6b6478', '#3a3346'], speed: 220, size: 7, life: 0.7, gravity: 900, angle: Math.PI / 2, spread: Math.PI * 1.4 })
      floatText(meter.x, meter.y + 46, 'Combo perdido', color('--danger'), 20)
    }
    return
  }
  play('combo', event.value)
  if (meter && event.value >= 4) {
    burst({ ...meter, count: 4 + Math.min(16, event.value), colors: fire, speed: 160 + event.value * 8, size: 6, life: 0.6, gravity: -120, angle: -Math.PI / 2, spread: Math.PI * 0.9 })
  }
  if (event.value > 0 && event.value % 5 === 0) {
    const layout = liveLayout()
    const p = layout ? toScreen(layout.width / 2, layout.columnY + layout.cardH * 0.9) : { x: innerWidth / 2, y: innerHeight * 0.4 }
    later(90, () => {
      play('milestone', event.value / 5)
      jolt()
      webRing(p.x, p.y, color('--reward'), 260, 0.8)
      burst({ ...p, count: 40, colors: fire, speed: 460, size: 10, life: 0.9, gravity: 420 })
      kick(1.6)
      const session = useGame.getState().session
      // Se a conta de uma sequência está na tela, a faixa daria briga: vai o texto flutuante.
      // A faixa fica para as dezenas; as outras marcas e as que coincidem com uma conta vão como texto.
      if (useTally.getState().shown || performance.now() < tallyUntil || event.value % 10 !== 0 || session?.kind !== 'arcade') floatText(p.x, p.y, `Combo ${event.value}!`, color('--reward'), Math.min(76, 44 + event.value * 1.6))
      else useBanner.getState().show(`Combo ${event.value}!`, event.value >= 15 ? 'danger' : 'reward', `mult ${formatMult(multiplier(session.config, event.value))}`)
    })
  }
}

/** Fogos curtos; a tela de resultado já pode ser usada durante eles. */
function celebrate(): void {
  play('win')
  kick(4)
  const session = useGame.getState().session
  const boss = session?.kind === 'arcade' && session.config.boss !== null
  useBanner.getState().show(session?.kind === 'arcade' ? (boss ? 'Chefe derrotado!' : 'Rodada vencida!') : 'Vitória!', 'reward', session?.kind === 'arcade' ? 'Meta batida' : undefined, true)
  const colors = [color('--reward'), color('--primary'), color('--selected'), color('--danger'), '#fff6dc']
  for (let i = 0; i < 9; i++) {
    later(i * 170, () => {
      burst({ x: innerWidth * (0.12 + Math.random() * 0.76), y: innerHeight * (0.15 + Math.random() * 0.4), count: 34, colors, speed: 380, size: 10, life: 1.1, gravity: 340 })
    })
  }
}

function schedule(fx: readonly FxCue[]): void {
  let combo = 0
  let gains = 0
  let tally: Extract<ArcadeEvent, { type: 'tally' }> | null = null
  let counted = 0
  for (const { at, event } of fx) {
    if (event.type === 'combo') combo = event.value
    if (event.type === 'tally') { tally = event; counted = at + tallyLength(event.steps.length); tallyUntil = performance.now() + counted }
    // A festa da vitória espera a conta da sequência acabar.
    if (event.type === 'win') { later(Math.max(at, counted), () => { perform(event, combo) }); continue }
    // O total da sequência sobe quando a conta termina, não junto com os outros ganhos.
    if (event.type === 'score' && tally && event.delta === tally.total && event.column === tally.column) {
      // A própria conta mostra o total e o leva ao placar.
      tally = null
      continue
    }
    // Vários ganhos no mesmo lance sobem em escadinha em vez de empilhar.
    const extra = event.type === 'score' && event.delta > 0 ? gains++ * 130 : 0
    const level = combo + gains
    later(at + extra, () => { perform(event, level) })
  }
}

export function startFeedback(): () => void {
  const stop = listen((signal) => {
    switch (signal.type) {
      case 'timeline':
        // Uma jogada rápida não engole a fanfarra da anterior; desfazer e recomeçar, sim.
        if (signal.cause !== 'action') pending.forEach(clearTimeout)
        pending = []
        if (signal.cause === 'undo' || signal.cause === 'redo') play('undo')
        if (signal.cause === 'intro') {
          const steps = Math.min(27, Math.floor(signal.timeline.end / 60))
          for (let i = 0; i < steps; i++) later(i * (signal.timeline.end / Math.max(1, steps)), () => { play('dealCard', i % 10) })
        }
        schedule(signal.timeline.fx)
        break
      case 'invalid': play('invalid'); break
      case 'select': play('select'); break
      case 'hint': play('hint'); break
      case 'skip': play('reward'); useUi.getState().notify(`Etiqueta ${TAGS[signal.tag].name}: ${TAGS[signal.tag].text}`, 'reward'); break
      case 'round-lost': later(350, () => { play('defeat'); useBanner.getState().show('Sem movimentos', 'danger', 'Fim da corrida', true) }); break
    }
  })
  return () => {
    stop()
    pending.forEach(clearTimeout)
    pending = []
  }
}
