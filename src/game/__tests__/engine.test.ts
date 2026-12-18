import { describe, expect, it } from 'vitest'
import { createBot } from '../bot.ts'
import { createDeck, dealTable } from '../deck.ts'
import { bestTarget, getHints, isStuck } from '../hints.ts'
import { createHistory, present, push, redo, replay, undo, canRedo } from '../history.ts'
import { findViolations } from '../invariants.ts'
import { createRng, shuffled } from '../rng.ts'
import { canPickUp, completeRunStart, dealRow, legalMoves, movableStart, moveCards, validTargets } from '../rules.ts'
import type { BaseSnapshot, CoreAction, SuitCount } from '../types.ts'
import { classicMode } from '../../modes/classic.ts'
import { cards, show, table } from './helpers.ts'

const RUN = 'Ks Qs Js 10s 9s 8s 7s 6s 5s 4s 3s 2s'
const FILL = ['5h', '5h', '5h', '5h', '5h', '5h', '5h', '5h', '5h', '5h']

describe('baralho', () => {
  it.each([1, 2, 4] as SuitCount[])('tem 104 cartas e 8 de cada valor com %i naipe(s)', (suits) => {
    const deck = createDeck(suits)
    expect(deck).toHaveLength(104)
    expect(new Set(deck.map((c) => c.suit)).size).toBe(suits)
    for (let rank = 1; rank <= 13; rank++) expect(deck.filter((c) => c.rank === rank)).toHaveLength(8)
  })

  it('distribui 54 na mesa e guarda 50, só com os topos revelados', () => {
    const t = dealTable('abc', 4)
    expect(t.columns.map((c) => c.length)).toEqual([6, 6, 6, 6, 5, 5, 5, 5, 5, 5])
    expect(t.stock).toHaveLength(50)
    for (const c of t.columns) expect(c.map((k) => k.faceUp)).toEqual(c.map((_, i) => i === c.length - 1))
    expect(findViolations(t)).toEqual([])
  })

  it('é determinístico por seed e muda entre seeds', () => {
    expect(dealTable('x', 2)).toEqual(dealTable('x', 2))
    expect(dealTable('x', 2)).not.toEqual(dealTable('y', 2))
  })

  it('mantém a sequência do gerador estável entre versões (os desafios diários dependem disso)', () => {
    const rng = createRng('spidercade')
    expect([rng(), rng(), rng()].map((n) => n.toFixed(6))).toMatchInlineSnapshot(`
      [
        "0.128596",
        "0.920514",
        "0.327293",
      ]
    `)
    expect(shuffled([1, 2, 3, 4, 5, 6], createRng('a')).toSorted()).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('movimentos', () => {
  it('só move grupos decrescentes do mesmo naipe', () => {
    const [column] = [cards('#4h 10s 9h 8h 7h')]
    expect(movableStart(column)).toBe(2)
    expect(canPickUp(column, 1)).toBe(false)
    expect(canPickUp(column, 2)).toBe(true)
    expect(movableStart([])).toBe(0)
  })

  it('aceita destino de qualquer naipe um valor acima e recusa o resto', () => {
    const t = table(['8s 7s', '8h', '9h', '7c', ''])
    expect(validTargets(t, 0, 1)).toEqual([1, 4, 5, 6, 7, 8, 9])
    expect(validTargets(t, 0, 0)).toEqual([2, 4, 5, 6, 7, 8, 9])
    expect(moveCards(t, { t: 'move', from: 0, index: 1, to: 2 })).toEqual({ ok: false, error: 'rank-mismatch' })
    expect(moveCards(t, { t: 'move', from: 0, index: 1, to: 0 })).toEqual({ ok: false, error: 'same-column' })
    expect(moveCards(t, { t: 'move', from: 0, index: 9, to: 1 })).toEqual({ ok: false, error: 'invalid-source' })
  })

  it('move o grupo e revela a carta oculta, sem alterar o estado anterior', () => {
    const t = table(['#Kh 8s 7s', '9d'])
    const before = structuredClone(t)
    const r = moveCards(t, { t: 'move', from: 0, index: 1, to: 1 })
    if (!r.ok) throw new Error(r.error)
    expect(show(r.state.columns[0])).toBe('Kh')
    expect(show(r.state.columns[1])).toBe('9d 8s 7s')
    expect(r.events.map((e) => e.type)).toEqual(['move', 'flip'])
    expect(t).toEqual(before)
  })

  it('recolhe a sequência completa e revela o que estava embaixo', () => {
    const t = table([`#4h ${RUN}`, '#9c As'])
    const r = moveCards(t, { t: 'move', from: 1, index: 1, to: 0 })
    if (!r.ok) throw new Error(r.error)
    expect(r.state.completed).toHaveLength(1)
    expect(show(r.state.columns[0])).toBe('4h')
    expect(show(r.state.columns[1])).toBe('9c')
    expect(r.events.map((e) => e.type)).toEqual(['move', 'complete', 'flip', 'flip'])
  })

  it('não recolhe sequência com naipes misturados', () => {
    expect(completeRunStart(cards(`${RUN} Ah`))).toBe(-1)
    expect(completeRunStart(cards(`${RUN} As`))).toBe(0)
    expect(completeRunStart(cards('Qs Js 10s 9s 8s 7s 6s 5s 4s 3s 2s As'))).toBe(-1)
  })
})

describe('distribuição', () => {
  it('é bloqueada com coluna vazia ou baralho vazio', () => {
    const stock = '#2s #2s #2s #2s #2s #2s #2s #2s #2s #2s'
    expect(dealRow(table(FILL.slice(0, 9), stock))).toEqual({ ok: false, error: 'empty-column' })
    expect(dealRow(table(FILL))).toEqual({ ok: false, error: 'stock-empty' })
  })

  it('põe uma carta revelada em cada coluna, e o baralho dura 5 vezes', () => {
    let t = dealTable('deal', 1)
    for (let i = 5; i > 0; i--) {
      const r = dealRow(t)
      if (!r.ok) throw new Error(r.error)
      t = r.state
      expect(t.stock).toHaveLength((i - 1) * 10)
      expect(findViolations(t)).toEqual([])
    }
    expect(dealRow(t)).toEqual({ ok: false, error: 'stock-empty' })
  })

  it('recolhe sequência completada pela própria distribuição', () => {
    const t = table([RUN, ...FILL.slice(1)], '#3h #3h #3h #3h #3h #3h #3h #3h #3h #As')
    const r = dealRow(t)
    if (!r.ok) throw new Error(r.error)
    expect(r.state.completed).toHaveLength(1)
    expect(r.state.columns[0]).toHaveLength(0)
  })
})

describe('modo clássico', () => {
  const config = { seed: 'score', suits: 1 as const }
  it('começa em 500, perde 1 por movimento e ganha 100 por sequência', () => {
    const start: BaseSnapshot = { ...classicMode.init(config), table: table([RUN, 'As', '9h']) }
    expect(start.score).toBe(500)
    const r = classicMode.apply(config, start, { t: 'move', from: 1, index: 0, to: 0 })
    if (!r.ok) throw new Error(r.error)
    expect(r.state).toMatchObject({ score: 599, moves: 1 })
  })

  it('distribuir não é movimento, e a pontuação não fica negativa', () => {
    const start = classicMode.init(config)
    const dealt = classicMode.apply(config, start, { t: 'deal' })
    if (!dealt.ok) throw new Error(dealt.error)
    expect(dealt.state).toMatchObject({ score: 500, moves: 0 })
    const zero: BaseSnapshot = { table: table(['8s', '9s']), score: 0, moves: 500 }
    const r = classicMode.apply(config, zero, { t: 'move', from: 0, index: 0, to: 1 })
    expect(r.ok && r.state.score).toBe(0)
  })

  it('vence na oitava sequência e encerra a partida', () => {
    const almost = table([RUN, 'As'])
    const run = { suit: 'spades' as const, cards: cards(`${RUN} As`) }
    const start: BaseSnapshot = { table: { ...almost, completed: Array(7).fill(run) }, score: 1000, moves: 90 }
    const r = classicMode.apply(config, start, { t: 'move', from: 1, index: 0, to: 0 })
    if (!r.ok) throw new Error(r.error)
    expect(classicMode.status(config, r.state)).toBe('won')
    expect(r.events.at(-1)).toEqual({ type: 'win' })
    expect(classicMode.apply(config, r.state, { t: 'deal' })).toEqual({ ok: false, error: 'finished' })
  })
})

describe('histórico e partidas inteiras', () => {
  it.each([1, 2, 4] as SuitCount[])('mantém a integridade, desfaz tudo e refaz tudo com %i naipe(s)', (suits) => {
    for (let game = 0; game < 12; game++) {
      const config = { seed: `full-${suits}-${game}`, suits }
      const bot = createBot()
      let h = createHistory<BaseSnapshot, CoreAction>(classicMode.init(config))
      for (let step = 0; step < 400; step++) {
        const action = bot(present(h).table)
        const r = action && classicMode.apply(config, present(h), action)
        if (!action || !r?.ok) break
        h = push(h, action, r.state)
        expect(findViolations(r.state.table)).toEqual([])
      }
      const end = present(h)
      const restored = replay(classicMode, config, h.actions, h.cursor)
      expect(restored && present(restored)).toEqual(end)

      let back = h
      while (back.cursor > 0) back = undo(back)
      expect(present(back)).toEqual(classicMode.init(config))
      while (canRedo(back)) back = redo(back)
      expect(present(back)).toBe(end)
    }
  })

  it('nova ação depois de desfazer descarta o futuro', () => {
    let h = createHistory<number, string>(0)
    h = push(push(h, 'a', 1), 'b', 2)
    h = push(undo(h), 'c', 3)
    expect(h).toEqual({ states: [0, 1, 3], actions: ['a', 'c'], cursor: 2 })
  })

  it('recusa um log adulterado', () => {
    const config = { seed: 'bad', suits: 1 as const }
    expect(replay(classicMode, config, [{ t: 'move', from: 0, index: 0, to: 1 }], 1)).toBeNull()
    expect(replay(classicMode, config, [], 4)).toBeNull()
  })
})

describe('dicas', () => {
  it('prefere completar a sequência', () => {
    const t = table([RUN, 'As', '2h'])
    expect(getHints(t)[0]).toEqual({ kind: 'move', move: { t: 'move', from: 1, index: 0, to: 0 } })
  })

  it('prefere ligar o mesmo naipe', () => {
    const t = table(['8s', '9h', '9s', '2c', '2c', '2c', '2c', '2c', '2c', '2c'])
    expect(bestTarget(t, 0, 0)).toBe(2)
  })

  it('toda dica de movimento é legal', () => {
    for (let i = 0; i < 40; i++) {
      const t = dealTable(`hint-${i}`, 4)
      for (const h of getHints(t)) {
        if (h.kind === 'move') expect(moveCards(t, h.move).ok).toBe(true)
      }
    }
  })

  it('reconhece mesa travada', () => {
    const t = table(['2s', '2s', '2s', '2s', '2s', '2s', '2s', '2s', '2s', '2s'])
    expect(legalMoves(t)).toEqual([])
    expect(isStuck(t)).toBe(true)
    expect(getHints(t)).toEqual([{ kind: 'none' }])
  })

  it('trata como travada a mesa em que só dá para mexer sem ganhar nada', () => {
    // Um 5♠ que vai e volta entre dois 6 de outro naipe não vira carta nem fecha sequência.
    const t = table(['6h', '6d 5s', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks'])
    expect(legalMoves(t).length).toBeGreaterThan(0)
    expect(isStuck(t)).toBe(true)
  })

  it('não trava se uma jogada ainda vira carta', () => {
    const t = table(['6h', '#2c 5s', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks', 'Ks'])
    expect(isStuck(t)).toBe(false)
  })
})
