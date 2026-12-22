import { columnOffsets, jolt, liveLayout, toScreen } from '../animation/layout.ts'
import { burst, floatText, webRing } from '../animation/particles.ts'
import { screenFlash, sequencePillar, slotRays } from '../animation/sequenceFx.ts'
import { currentPace, DUR, type FxCue } from '../animation/timeline.ts'
import type { RoundEvent, ScoreBreakdown } from '../modes/arcade/types.ts'
import { useGame } from '../store/gameStore.ts'
import { snapshotOf } from '../store/session.ts'
import { isReduced, useSettings } from '../store/settingsStore.ts'
import { useStage, type TitleAct } from '../store/stageStore.ts'
import { CONSUMABLES } from '../modes/arcade/content.ts'
import { useBoard } from '../store/boardStore.ts'
import { kick } from '../animation/energy.ts'
import { useUi } from '../store/uiStore.ts'
import { THEMES } from '../themes/themes.ts'
import { play, setMusicLayer } from './audio.ts'
import type { Moment } from '../game/moments.ts'
import { formatNumber, formatTime } from '../utils/format.ts'
import { listen } from './bus.ts'

/** Liga a linha do tempo a som, partículas e textos flutuantes. */

const pending = new Set<ReturnType<typeof setTimeout>>()
const later = (ms: number, fn: () => void) => {
  const timer = setTimeout(() => { pending.delete(timer); fn() }, ms)
  pending.add(timer)
}
const cancelPending = () => { pending.forEach(clearTimeout); pending.clear() }

/** Letreiro na fila do palco. */
const title = (act: Omit<TitleAct, 'kind'>) => { useStage.getState().push({ kind: 'title', ...act }) }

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

/** No Clássico a sequência vale sempre o mesmo: a conta é o próprio número, sem parcelas. */
const plainCount = (total: number): ScoreBreakdown => ({ id: 'classic', kind: 'sequence', base: total, entries: [], flat: 0, add: 0, final: 1, total, coins: 0 })

function perform(event: RoundEvent, comboLevel: number, bonus = 0): void {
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
      const done = event.slot + 1
      const p = columnPoint(event.column)
      const colors = [color('--reward'), color('--primary'), '#fff6dc', color('--selected')]
      const pace = currentPace().scale
      webRing(p.x, p.y, color('--reward'), 210, 0.7)
      const layout = liveLayout()
      // Pilar de luz da coluna, do pé da sequência até o alto da mesa.
      if (layout) {
        const top = toScreen(0, 0).y
        sequencePillar(p.x, top, p.y + layout.cardH * 0.6, layout.cardW * 1.25)
      }
      // As faíscas acompanham a onda; quando as cartas decolam, clarão e chuva de naipes. O letreiro entra na fila.
      const leave = (13 * DUR.cheerStep + DUR.cheer * 0.5) * pace
      later(leave, () => {
        burst({ ...p, count: 46, colors, speed: 420, size: 10, life: 0.9 })
        burst({ ...p, count: 30, colors: [color('--reward'), '#fff6dc', color('--danger'), color('--primary')], speed: 520, size: 16, life: 1.4, gravity: 620, spread: Math.PI * 0.9, suits: true })
        const total = layout?.slots.length ?? 8
        const last = done >= total, near = done === total - 1
        screenFlash()
        title({
          text: last ? 'Mesa limpa!' : near ? 'Falta uma!' : 'Sequência!',
          sub: `${done} de ${total}`,
          tone: last ? 'primary' : near ? 'danger' : 'reward', ms: 1150,
        })
        if (bonus > 0) useStage.getState().push({ kind: 'count', event: { type: 'tally', column: event.column, suit: event.suit, breakdown: plainCount(bonus) } })
        kick(1.6)
      })
      const slot = layout?.slots[event.slot]
      if (layout && slot) {
        const s = toScreen(slot.x + (layout.cardW * layout.slotScale) / 2, slot.y + (layout.cardH * layout.slotScale) / 2)
        const element = document.querySelector<HTMLElement>(`.run-slot[data-run="${event.slot}"]`)
        // Cada carta que pousa toca uma nota mais alta; o Rei, por último, fecha a pilha.
        for (let n = 0; n < 13; n++) {
          later(leave + (n * DUR.runStep + DUR.run) * pace, () => {
            if (n < 12) {
              play('runCard', n)
              burst({ ...s, count: 3 + Math.floor(n / 3), colors, speed: 120 + n * 8, size: 5, life: 0.35, gravity: 300 })
              if (pace > 0) element?.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 140, easing: 'ease-out' })
              return
            }
            play('runDone', done)
            webRing(s.x, s.y, color('--primary'), 110, 0.55)
            slotRays(s.x, s.y, layout.cardH * layout.slotScale * 2.6)
            burst({ ...s, count: 16, colors: [color('--reward'), '#fff6dc'], speed: 300, size: 12, life: 1, gravity: 500, suits: true })
            jolt()
            kick(1.4)
            burst({ ...s, count: 30, colors, speed: 260, size: 8, life: 0.75 })
            useBoard.getState().patch({ lit: done })
          })
        }
      } else useBoard.getState().patch({ lit: done })
      useUi.getState().announce(`Sequência completa: ${done} de ${liveLayout()?.slots.length ?? 8}`)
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
      useStage.getState().push({ kind: 'count', event })
      break
    }
    case 'points': {
      const { breakdown } = event
      if (breakdown.total <= 0) break
      const p = event.column === undefined ? { x: innerWidth / 2, y: innerHeight * 0.3 } : columnPoint(event.column)
      if (breakdown.kind === 'cascade') {
        // A cascata fala com a mesa toda: ganha letreiro próprio, depois da conta.
        title({ text: 'Cascata!', sub: `+${breakdown.total} pontos`, tone: 'danger', ms: 1150, onStart: () => { play('combo', comboLevel + 2); kick(1.2) } })
        break
      }
      // O objetivo já diz quanto vale no letreiro dele.
      if (breakdown.kind === 'objective') break
      if (breakdown.kind === 'clear') {
        const r = document.querySelector('.meter-score')?.getBoundingClientRect()
        play('gain', comboLevel)
        floatText(r ? r.left + r.width / 2 : p.x, r ? r.bottom + 30 : p.y, `Mesa limpa +${breakdown.total}`, color('--primary'), 24)
        break
      }
      const big = breakdown.total >= 100
      play('gain', comboLevel)
      floatText(p.x, p.y - 20, `+${breakdown.total}`, big ? color('--reward') : color('--primary'), big ? 40 : 24)
      break
    }
    case 'coins': {
      if (event.delta === 0) break
      const r = document.querySelector('.coins')?.getBoundingClientRect()
      const p = r ? { x: r.left + r.width / 2, y: r.bottom + 14 } : { x: innerWidth / 2, y: 80 }
      if (event.delta > 0) play('reward')
      floatText(p.x, p.y, `${event.delta > 0 ? '+' : ''}${event.delta}`, event.delta > 0 ? color('--reward') : color('--danger'), 20)
      break
    }
    case 'used': {
      play('power')
      kick(1.5)
      const p = event.column === undefined ? { x: innerWidth / 2, y: innerHeight * 0.4 } : columnPoint(event.column)
      webRing(p.x, p.y, color('--selected'), 240, 0.65)
      burst({ ...p, count: 34, colors: [color('--selected'), '#ffffff', color('--primary')], speed: 340, gravity: 0 })
      break
    }
    case 'gained':
      useUi.getState().announce(`Poder novo: ${CONSUMABLES[event.id].name}`)
      useStage.getState().push({ kind: 'power', id: event.id })
      break
    case 'objective':
      useUi.getState().announce('Objetivo especial cumprido')
      title({ text: 'Objetivo cumprido!', sub: '+50 pontos e 3 moedas', tone: 'primary', onStart: () => { play('reward'); kick(1.4) } })
      break
    case 'eligible':
      useUi.getState().announce('Meta batida. Avance quando quiser, ou siga pontuando')
      title({ text: 'Meta batida!', sub: 'Avance quando quiser, ou siga pontuando', ms: 1700, onStart: () => { play('milestone', 6); kick(2) } })
      break
    case 'lifted':
      useUi.getState().announce('A maldição do Rei se quebrou')
      title({ text: 'Maldição quebrada!', sub: 'As sequências voltam a render tudo', tone: 'select', onStart: () => { play('reward'); kick(1.4) } })
      break
    case 'stash': play('move'); break
    case 'unstash': play('move'); kick(0.2); break
    case 'win': celebrate(); break
  }
}

/** Centro de uma coluna vazia, ou o ponto da última carta. */
function slotPoint(column: number): { x: number; y: number } {
  const layout = liveLayout()
  if (!layout) return columnPoint(column)
  return toScreen((layout.columnX[column] ?? 0) + layout.cardW / 2, layout.columnY + layout.cardH / 2)
}

/** Momentos do Clássico: cada um com som, partículas e um texto próprio. */
function moment(m: Moment): void {
  const colors = [color('--reward'), color('--primary'), '#fff6dc']
  switch (m.kind) {
    case 'free': {
      const p = slotPoint(m.column)
      play('reward')
      kick(1.2)
      webRing(p.x, p.y, color('--primary'), 180, 0.7)
      burst({ ...p, count: 26, colors, speed: 300, size: 8, life: 0.7 })
      floatText(p.x, p.y, 'Coluna livre!', color('--primary'), 30)
      document.querySelector<HTMLElement>(`.column-slot[data-column="${m.column}"] > span`)?.animate(
        [{ boxShadow: `0 0 0 0 ${color('--primary')}`, background: `color-mix(in srgb, ${color('--primary')} 40%, transparent)` }, { boxShadow: `0 0 0 14px transparent`, background: 'transparent' }],
        { duration: 900, easing: 'ease-out' },
      )
      break
    }
    case 'revealed': {
      const p = columnPoint(m.column)
      play('hint')
      kick(0.6)
      burst({ ...p, count: 12, colors: [color('--selected'), '#fff6dc'], speed: 180, size: 6, life: 0.5, gravity: -60 })
      floatText(p.x, p.y - 30, 'Revelada!', color('--selected'), 22)
      break
    }
    case 'all-revealed': {
      play('milestone', 6)
      kick(3)
      jolt()
      title({ text: 'Tudo à mostra!', tone: 'select', sub: 'Nenhuma carta escondida', big: true })
      // Todas as cartas da mesa dão um pulo em onda, coluna por coluna.
      document.querySelectorAll<HTMLElement>('.card[data-zone="column"] .card-body').forEach((body) => {
        const column = Number(body.parentElement?.dataset['column'] ?? 0)
        body.animate([{ translate: '0 0' }, { translate: '0 -14px', filter: 'brightness(1.35)' }, { translate: '0 0' }], { duration: 420, delay: column * 55, easing: 'cubic-bezier(0.3, 1.6, 0.5, 1)' })
      })
      break
    }
    case 'suited': {
      const p = columnPoint(m.column)
      play('combo', m.length)
      kick(0.9)
      floatText(p.x, p.y - 40, `${m.length} do mesmo naipe!`, color('--reward'), 24)
      const cards = [...document.querySelectorAll<HTMLElement>(`.card[data-zone="column"][data-column="${m.column}"]`)]
        .sort((a, b) => Number(a.dataset['index']) - Number(b.dataset['index'])).slice(-m.length)
      cards.forEach((card, i) => {
        card.querySelector('.card-body')?.animate([{ filter: 'none' }, { filter: 'brightness(1.5) saturate(1.3)' }, { filter: 'none' }], { duration: 380, delay: i * 45 })
      })
      break
    }
  }
}

const RHYTHM_MARKS = [5, 10, 15, 20, 30, 40]

function rhythmFx(rhythm: number, was: number): void {
  const meter = document.querySelector('.rhythm')?.getBoundingClientRect()
  const p = meter ? { x: meter.left + meter.width / 2, y: meter.top + meter.height / 2 } : { x: innerWidth / 2, y: 90 }
  if (rhythm === 0 && was >= 5) {
    play('comboBreak')
    floatText(p.x, p.y + 40, 'Ritmo perdido', color('--danger'), 18)
    return
  }
  if (rhythm <= was) return
  if (rhythm >= 3) burst({ ...p, count: 3 + Math.min(10, rhythm), colors: [color('--reward'), color('--danger'), '#fff6dc'], speed: 120 + rhythm * 6, size: 5, life: 0.5, gravity: -140, angle: -Math.PI / 2, spread: Math.PI * 0.8 })
  if (RHYTHM_MARKS.includes(rhythm)) {
    // O marco fala com a mesa toda: entra na fila do palco, sem cair em cima de outro letreiro.
    title({
      text: `Ritmo ${rhythm}!`, sub: `${rhythm} jogadas boas seguidas`, tone: 'danger', ms: 950,
      onStart: () => { play('milestone', rhythm / 5); kick(1.4) },
    })
  }
}

/** O fantasma: chegou na sequência antes ou depois da sua vitória mais rápida. */
function ghostFx(run: number, diff: number): void {
  const layout = liveLayout()
  const slot = layout?.slots[run - 1]
  if (!layout || !slot) return
  const p = toScreen(slot.x + (layout.cardW * layout.slotScale) / 2, slot.y + layout.cardH * layout.slotScale * 1.9)
  const ahead = diff >= 0
  if (ahead) play('reward')
  floatText(p.x, p.y, ahead ? `À frente do recorde: ${formatTime(diff)}` : `Atrás do recorde: ${formatTime(-diff)}`, ahead ? color('--primary') : color('--danger'), ahead ? 20 : 16)
  if (ahead) burst({ ...p, count: 14, colors: [color('--primary'), '#fff6dc'], speed: 200, size: 6, life: 0.6 })
}

/** Fogos curtos; a tela de resultado já pode ser usada durante eles. */
function celebrate(): void {
  const session = useGame.getState().session
  const boss = session?.kind === 'arcade' && session.config.boss !== null
  title({
    text: session?.kind === 'arcade' ? (boss ? 'Chefe derrotado!' : 'Rodada vencida!') : 'Vitória!',
    ...(session?.kind === 'arcade' ? { sub: `${formatNumber(session.run.lastRoundScore)} pontos na rodada` } : {}),
    big: true, ms: 2100, onStart: fireworks,
  })
}

function fireworks(): void {
  play('win')
  kick(4)
  const colors = [color('--reward'), color('--primary'), color('--selected'), color('--danger'), '#fff6dc']
  for (let i = 0; i < 9; i++) {
    later(i * 170, () => {
      burst({ x: innerWidth * (0.12 + Math.random() * 0.76), y: innerHeight * (0.15 + Math.random() * 0.4), count: 34, colors, speed: 380, size: 10, life: 1.1, gravity: 340 })
    })
  }
}

/**
 * Passa a linha do tempo para som, partículas e palco. Letreiros, conta e poder
 * novo só entram na fila aqui: quem garante um de cada vez é o palco.
 */
function schedule(fx: readonly FxCue[]): void {
  const stage = useStage.getState()
  const winning = fx.some((cue) => cue.event.type === 'win')
  const bonus = new Map<RoundEvent, number>()
  const told = new Set<RoundEvent>()
  let closed: RoundEvent | null = null
  for (const { event } of fx) {
    if (event.type === 'complete') closed = event
    // Os pontos da sequência no Clássico também passam pela conta, logo depois do letreiro.
    if (event.type === 'score' && event.delta >= 100 && closed) {
      bonus.set(closed, event.delta)
      told.add(event)
      closed = null
      if (!isReduced()) stage.hold(event.delta)
    }
    // O placar espera a conta entregar os pontos, e o espaço de poder espera a carta.
    if (event.type === 'tally' && !isReduced()) stage.hold(event.breakdown.total)
    if (event.type === 'gained') stage.expect(event.id)
  }
  let gains = 0
  for (const { at, event } of fx) {
    if (told.has(event)) continue
    // Vencer a rodada já diz que a meta foi batida.
    if (event.type === 'eligible' && winning) continue
    // A conta entra logo depois do letreiro da sequência.
    if (event.type === 'tally') { later(at + 40, () => { perform(event, gains) }); continue }
    // Vários ganhos no mesmo lance sobem em escadinha em vez de empilhar.
    const extra = (event.type === 'score' && event.delta > 0) || (event.type === 'points' && event.breakdown.kind !== 'cascade') ? gains++ * 130 : 0
    const level = gains
    later(at + extra, () => { perform(event, level, bonus.get(event)) })
  }
}

export function startFeedback(): () => void {
  const stop = listen((signal) => {
    switch (signal.type) {
      case 'timeline':
        // Uma jogada rápida não engole a fanfarra da anterior, só a apressa; desfazer e recomeçar, sim.
        if (signal.cause === 'action') useStage.getState().rush()
        else {
          cancelPending()
          useStage.getState().clear()
        }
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
      case 'moments':
        later(signal.at, () => {
          signal.moments.forEach((m, i) => { later(i * 260, () => { moment(m) }) })
          rhythmFx(signal.rhythm, signal.was)
        })
        break
      case 'ghost': later(signal.at, () => { ghostFx(signal.run, signal.diff) }); break
      case 'round-won': later(signal.at, celebrate); break
      case 'round-lost':
        later(signal.at, () => {
          title({ text: 'Sem movimentos', tone: 'danger', sub: useGame.getState().session?.kind === 'arcade' ? 'Rodada perdida' : 'Fim de jogo', big: true, ms: 2200, onStart: () => { play('defeat') } })
        })
        break
    }
  })
  // A trilha ganha camadas conforme as sequências acendem; fora da mesa, volta ao básico.
  const music = useBoard.subscribe((s, prev) => { if (s.lit !== prev.lit) setMusicLayer(Math.min(3, Math.floor(s.lit / 2))) })
  const away = useGame.subscribe((s, prev) => {
    if (s.session || !prev.session) return
    setMusicLayer(0)
    cancelPending()
    useStage.getState().clear()
  })
  return () => {
    music()
    away()
    stop()
    cancelPending()
  }
}
