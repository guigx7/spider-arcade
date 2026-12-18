import { beforeEach, describe, expect, it } from 'vitest'
import { createBot } from '../../game/bot'
import { dateKey } from '../../modes/daily'
import { loadRun, loadSession, savedSessions } from '../../services/sessionStorage'
import { useGame } from '../gameStore'
import { snapshotOf } from '../session'
import { addClassic, betterDaily, dailyStreak, emptyStats, useStats } from '../statsStore'

const game = () => useGame.getState()
const table = () => {
  const { session } = game()
  if (!session) throw new Error('sem partida')
  return snapshotOf(session).table
}
function playSome(n: number): void {
  game().beginRound()
  const bot = createBot()
  for (let i = 0; i < n; i++) {
    const action = bot(table())
    if (!action || game().dispatch(action) !== null) return
  }
}

beforeEach(() => {
  localStorage.clear()
  useStats.getState().clear()
  useGame.setState({ session: null, outcome: null, elapsed: 0 })
})

describe('persistência', () => {
  it('restaura a partida idêntica, com desfazer e refazer', () => {
    game().startClassic(2, 'SAVE')
    playSome(20)
    game().undo()
    game().undo()
    game().tick(1234)
    game().persist()
    const before = game()
    useGame.setState({ session: null })
    expect(game().resume('classic')).toBe(true)
    expect(game().session?.history).toEqual(before.session?.history)
    expect(game().elapsed).toBe(1234)
    expect(game().redo()).toBe(true)
  })

  it.each([
    ['JSON quebrado', '{oops'],
    ['versão desconhecida', JSON.stringify({ v: 99, kind: 'classic' })],
    ['ação ilegal', JSON.stringify({ v: 1, kind: 'classic', savedAt: 1, config: { seed: 'a', suits: 1 }, log: { id: 'x', actions: [{ t: 'move', from: 0, index: 0, to: 1 }], cursor: 1, elapsed: 0, hints: 0, undos: 0 } })],
    ['naipes inválidos', JSON.stringify({ v: 1, kind: 'classic', savedAt: 1, config: { seed: 'a', suits: 3 }, log: { id: 'x', actions: [], cursor: 0, elapsed: 0, hints: 0, undos: 0 } })],
  ])('descarta save com %s', (_name, raw) => {
    localStorage.setItem('spidercade:session:classic', raw)
    expect(loadSession('classic')).toBeNull()
    expect(game().resume('classic')).toBe(false)
  })

  it('guarda os modos em separado', () => {
    game().startClassic(1, 'A')
    playSome(3)
    game().startDaily()
    game().startArcade('B')
    expect(savedSessions(dateKey()).map((s) => s.kind).toSorted()).toEqual(['arcade', 'classic', 'daily'])
    expect(savedSessions('1999-01-01').map((s) => s.kind)).not.toContain('daily')
    expect(loadSession('classic')?.session.history.cursor).toBe(3)
  })
})

describe('fim de partida', () => {
  it('vitória registra recordes e apaga o save', () => {
    game().startClassic(1, 'W76')
    playSome(900)
    expect(game().session?.status).toBe('won')
    const { outcome } = game()
    expect(outcome?.kind === 'solitaire' && outcome.records).toMatchObject({ score: true, previousBest: null })
    expect(useStats.getState().classic[1]).toMatchObject({ played: 1, won: 1, runs: 8 })
    expect(loadSession('classic')).toBeNull()
    expect(game().undo()).toBe(false)
  })

  it('trocar uma partida jogada conta derrota; trocar uma intocada, não', () => {
    game().startClassic(1, 'A')
    game().startClassic(1, 'B')
    expect(useStats.getState().classic[1].played).toBe(0)
    playSome(2)
    game().startClassic(4, 'C')
    expect(useStats.getState().classic[1]).toMatchObject({ played: 1, won: 0, bestTime: null })
  })

  it('reiniciar repete o mesmo baralho', () => {
    game().startClassic(4, 'SAME')
    const first = table()
    playSome(5)
    game().restart()
    expect(table()).toEqual(first)
  })
})

describe('arcade na store', () => {
  it('limita o desfazer por rodada', () => {
    game().startArcade('LIM')
    playSome(8)
    let n = 0
    while (game().undo()) n++
    expect(n).toBe(5)
  })

  it('vence, guarda a loja, retoma e avança', () => {
    game().startArcade('RUN1')
    playSome(300)
    expect(game().session?.status).toBe('won')
    expect(loadRun()?.phase).toBe('shop')
    useGame.setState({ session: null, outcome: null })
    expect(game().resume('arcade')).toBe(true)
    game().shop({ t: 'leave' })
    const { session } = game()
    expect(session?.kind === 'arcade' && session.run.round).toBe(2)
    expect(useStats.getState().classic[1].played).toBe(0)
  })

  it('dificuldade fica na corrida, no save e no recorde', () => {
    game().startArcade('DIF', 'hard')
    const s = game().session
    expect(s?.kind === 'arcade' && s.run.difficulty).toBe('hard')
    game().giveUpRun()
    expect(useStats.getState().arcadeBy.hard.played).toBe(1)
    expect(useStats.getState().arcadeBy.normal.played).toBe(0)
  })

  it('pular rodada troca a mesa e não pula chefe', () => {
    game().startArcade('SKIP')
    game().skipRound()
    let s = game().session
    expect(s?.kind === 'arcade' && [s.run.round, s.run.phase]).toEqual([2, 'choose'])
    expect(game().dispatch({ t: 'deal' })).toBe('finished')
    game().skipRound()
    game().skipRound()
    s = game().session
    expect(s?.kind === 'arcade' && s.run.round).toBe(3)
    expect(s?.kind === 'arcade' && s.config.boss).not.toBeNull()
  })

  it('desistir registra a corrida', () => {
    game().startArcade('QUIT')
    game().giveUpRun()
    expect(useStats.getState().arcade.played).toBe(1)
    expect(loadRun()).toBeNull()
  })
})

describe('estatísticas', () => {
  const win = { won: true, score: 1000, time: 60000, moves: 120, runs: 8 }
  it('derrota não mexe em recordes e zera a sequência', () => {
    const a = addClassic(emptyStats().classic[1], win).next
    const b = addClassic(a, { won: false, score: 499, time: 5, moves: 1, runs: 0 }).next
    expect(b).toMatchObject({ bestScore: 1000, bestTime: 60000, fewestMoves: 120, streak: 0, bestStreak: 1, played: 2 })
  })
  it('compara tentativas diárias por vitória, pontos e tempo', () => {
    expect(betterDaily(win, { ...win, won: false, score: 5000 })).toBe(true)
    expect(betterDaily({ ...win, time: 1 }, win)).toBe(true)
    expect(betterDaily({ ...win, score: 999 }, win)).toBe(false)
  })
  it('sequência de dias tolera o dia de hoje em aberto', () => {
    const day = { ...win, suits: 1 as const, attempts: 1 }
    const today = new Date(2026, 11, 17)
    expect(dailyStreak({ '2026-12-16': day, '2026-12-15': day }, today, dateKey)).toBe(2)
    expect(dailyStreak({ '2026-12-15': day }, today, dateKey)).toBe(0)
  })
})
