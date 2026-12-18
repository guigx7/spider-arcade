import { describe, expect, it } from 'vitest'
import { readMoments, suitedRun } from '../moments.ts'
import { moveCards } from '../rules.ts'
import type { CoreEvent, TableState } from '../types.ts'
import { cards, table } from './helpers.ts'
import { decksBetween, levelOf, starsFor, winAchievements, xpToNext } from '../../modes/progress.ts'

const FILL = '5h'

function play(before: TableState, from: number, index: number, to: number) {
  const r = moveCards(before, { t: 'move', from, index, to })
  if (!r.ok) throw new Error(r.error)
  return { after: r.state, events: r.events as readonly CoreEvent[] }
}

describe('momentos do Clássico', () => {
  it('conta a sequência do mesmo naipe no topo', () => {
    expect(suitedRun(cards('#3h 9s 8s 7h 6h 5h'))).toBe(3)
    expect(suitedRun(cards('#9s 8s'))).toBe(1)
    expect(suitedRun([])).toBe(0)
  })

  it('libera a coluna e revela a última carta escondida', () => {
    const before = table(['#9c 4h', '5s', FILL, FILL, FILL, FILL, FILL, FILL, FILL, '#2d 8d'])
    const { after, events } = play(before, 0, 1, 1)
    const { moments, good, broke } = readMoments(before, after, events, 2)
    expect(moments).toContainEqual({ kind: 'revealed', column: 0 })
    expect(good).toBe(true)
    expect(broke).toBe(false)

    const free = table(['4h', '5s', FILL])
    const done = play(free, 0, 0, 1)
    expect(readMoments(free, done.after, done.events).moments).toContainEqual({ kind: 'free', column: 0 })
  })

  it('anuncia tudo à mostra no lugar da revelação comum', () => {
    const before = table(['#9c 4h', '5s', FILL])
    const { after, events } = play(before, 0, 1, 1)
    expect(readMoments(before, after, events).moments).toEqual([{ kind: 'all-revealed' }])
  })

  it('marca 6 do mesmo naipe e quebra o ritmo com naipe trocado', () => {
    const before = table(['7s 6s 5s 4s 3s', '8s', '9h', FILL])
    const { after, events } = play(before, 0, 0, 1)
    expect(readMoments(before, after, events, 2).moments).toContainEqual({ kind: 'suited', column: 1, length: 6 })

    const off = table(['3c 8s', '9h', '#3c 9d'])
    const mixed = play(off, 0, 1, 1)
    const reading = readMoments(off, mixed.after, mixed.events, 2)
    expect(reading.good).toBe(false)
    expect(reading.broke).toBe(true)
  })
})

describe('progresso', () => {
  it('sobe de nível somando a experiência de cada degrau', () => {
    expect(levelOf(0)).toEqual({ level: 1, into: 0, need: xpToNext(1) })
    expect(levelOf(xpToNext(1)).level).toBe(2)
    expect(levelOf(xpToNext(1) + xpToNext(2) + 10)).toEqual({ level: 3, into: 10, need: xpToNext(3) })
  })

  it('libera baralhos entre dois níveis', () => {
    expect(decksBetween(1, 3)).toEqual(expect.arrayContaining(['abissal', 'floresta']))
    expect(decksBetween(3, 4)).toEqual([])
  })

  it('dá as estrelas pelas metas e as conquistas da vitória', () => {
    expect(starsFor(1, 60_000, 90).map((s) => s.earned)).toEqual([true, true, true])
    expect(starsFor(4, 60 * 60_000, 900).map((s) => s.earned)).toEqual([true, false, false])
    const list = winAchievements({ suits: 4, time: 4 * 60_000, moves: 200, hints: 0, undos: 2, stars: 3, record: false, dailyStreak: 7 })
    expect(list).toEqual(expect.arrayContaining(['first-win', 'four-suits', 'no-hint', 'three-stars', 'lightning', 'daily-three', 'daily-seven']))
    expect(list).not.toContain('no-undo')
  })
})
