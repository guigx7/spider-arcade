import { beforeEach, describe, expect, it } from 'vitest'
import { createBot } from '../../game/bot'
import { dateKey } from '../../modes/daily'
import { explorePath } from '../../modes/arcade/simulate'
import { isEligible } from '../../modes/arcade/round'
import { loadRun, loadSession, retireLegacyArcade, savedSessions } from '../../services/sessionStorage'
import { useGame } from '../gameStore'
import { arcadeSnapshotOf, snapshotOf } from '../session'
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
  const arcade = () => {
    const { session } = game()
    if (session?.kind !== 'arcade') throw new Error('sem corrida')
    return session
  }
  /** Joga o melhor caminho de várias partidas exploratórias. */
  function playToGoal(): boolean {
    game().beginRound()
    for (const action of explorePath(arcade().config, 'teste', 48)) {
      if (isEligible(arcade().config, arcadeSnapshotOf(arcade())) || game().dispatch(action) !== null) break
    }
    return isEligible(arcade().config, arcadeSnapshotOf(arcade()))
  }

  it('o briefing segura a mesa até começar', () => {
    game().startArcade('BRIEF')
    expect(game().briefing).toBe(true)
    expect(game().dispatch({ t: 'deal' })).toBe('finished')
    game().beginRound()
    expect(game().dispatch({ t: 'deal' })).toBeNull()
  })

  it('limita o desfazer por rodada, pela dificuldade', () => {
    game().startArcade('LIM', 'classic', 3)
    playSome(8)
    let n = 0
    while (game().undo()) n++
    expect(n).toBe(3)
  })

  it('meta batida: avança, escolhe recompensa, passa pela loja e abre a rodada 2', () => {
    game().startArcade('RUN1')
    expect(playToGoal()).toBe(true)
    game().advanceRound()
    expect(arcade().run.phase).toBe('reward')
    expect(game().outcome?.kind).toBe('arcade')
    expect(loadRun()?.phase).toBe('reward')
    // Recarregar entre rodadas volta ao mesmo ponto.
    useGame.setState({ session: null, outcome: null })
    expect(game().resume('arcade')).toBe(true)
    expect(arcade().run.phase).toBe('reward')
    expect(game().reward(null)).toBeNull()
    expect(arcade().run.phase).toBe('shop')
    expect(game().shop({ t: 'leave' })).toBeNull()
    expect([arcade().run.round, arcade().run.phase]).toEqual([2, 'round'])
    expect(useStats.getState().classic[1].played).toBe(0)
  })

  it('poder usado não volta com o desfazer', () => {
    game().startArcade('POWER', 'spectral')
    game().beginRound()
    const key = arcadeSnapshotOf(arcade()).round.hand.find((h) => h.id === 'dig')?.key ?? ''
    const column = arcadeSnapshotOf(arcade()).table.columns.findIndex((c) => c.some((k) => !k.faceUp))
    playSome(1)
    expect(game().dispatch({ t: 'use', key, column })).toBeNull()
    expect(game().undo()).toBe(true)
    expect(arcade().spent).toContain(key)
    expect(game().dispatch({ t: 'use', key, column })).toBe('not-available')
  })

  it('baralho e dificuldade ficam na corrida e no recorde', () => {
    game().startArcade('DIF', 'golden', 2)
    expect([arcade().run.deck, arcade().run.difficulty, arcade().run.coins]).toEqual(['golden', 2, 14])
    game().giveUpRun()
    expect(useStats.getState().arcadeBy['golden:2']?.played).toBe(1)
    expect(useStats.getState().arcadeBy['classic:1']).toBeUndefined()
    expect(useStats.getState().arcadeLog[0]?.seed).toBe('DIF')
  })

  it('desistir no meio da rodada leva ao resumo e registra uma vez', () => {
    game().startArcade('QUIT')
    game().beginRound()
    game().giveUpRound()
    expect(arcade().run.phase).toBe('summary')
    expect(arcade().run.end).toEqual({ won: false, reason: 'gave-up' })
    expect(useStats.getState().arcade.played).toBe(1)
    expect(loadRun()).toBeNull()
  })

  it('corrida de um Arcade antigo sai do save sem apagar estatística', () => {
    localStorage.setItem('spidercade:session:arcade', JSON.stringify({ v: 2, kind: 'arcade', savedAt: 1, run: {}, log: null }))
    expect(retireLegacyArcade()).toBe(true)
    expect(loadRun()).toBeNull()
    expect(retireLegacyArcade()).toBe(false)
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
