import { describe, expect, it } from 'vitest'
import { table } from '../../game/__tests__/helpers'
import { dealTable } from '../../game/deck'
import { dealRow, moveCards } from '../../game/rules'
import { columnOffsets, computeLayout, placeCards } from '../layout'
import { buildTimeline } from '../timeline'

const SCREENS = [[1248, 548], [1408, 700], [2000, 1100], [744, 780], [380, 690], [350, 480], [740, 320]] as const

describe('geometria', () => {
  it.each(SCREENS)('mantém dez colunas visíveis em %i×%i', (w, h) => {
    const layout = computeLayout(w, h, 2)
    expect(layout.columnX).toHaveLength(10)
    expect(layout.columnX[0]).toBeGreaterThanOrEqual(0)
    expect((layout.columnX[9] ?? 0) + layout.cardW).toBeLessThanOrEqual(w)
    layout.columnX.slice(1).forEach((x, i) => { expect(x - (layout.columnX[i] ?? 0)).toBeGreaterThanOrEqual(layout.cardW) })
    // Cinco distribuições sem nenhum movimento: colunas de até 11 cartas.
    let t = dealTable('layout', 4)
    for (let i = 0; i < 5; i++) {
      const r = dealRow(t)
      if (r.ok) t = r.state
    }
    const places = [...placeCards(t, layout).values()]
    expect(places).toHaveLength(104)
    places.forEach((p) => { expect(p.y + layout.cardH * p.scale).toBeLessThanOrEqual(h + 1) })
  })

  it('comprime as ocultas antes das reveladas', () => {
    const layout = computeLayout(1248, 548, 1)
    const [column] = table(['#Ks #Ks #Ks #Ks #Ks Ks Qs Js 10s 9s 8s 7s 6s']).columns
    const o = columnOffsets(column ?? [], layout)
    expect((o[1] ?? 0)).toBeLessThan((o[7] ?? 0) - (o[6] ?? 0))
    expect((o.at(-1) ?? 0) + layout.cardH).toBeLessThanOrEqual(layout.columnH + 1)
  })
})

describe('linha do tempo', () => {
  it('a carta que completa a sequência pousa na coluna antes de recolher', () => {
    const t = table(['Ks Qs Js 10s 9s 8s 7s 6s 5s 4s 3s 2s', '#4h As'])
    const r = moveCards(t, { t: 'move', from: 1, index: 1, to: 0 })
    if (!r.ok) throw new Error(r.error)
    const line = buildTimeline(t, r.events, { scale: 1 })
    const ace = t.columns[1]?.[1]
    const cue = line.cards.get(ace?.id ?? -1)
    expect(cue?.via).toMatchObject({ column: 0, index: 12 })
    expect(cue?.via?.hold).toBeGreaterThanOrEqual(170)
    // A onda passa pela sequência inteira antes de a primeira carta ser recolhida.
    const king = line.cards.get(t.columns[0]?.[0]?.id ?? -1)
    expect(king?.cheer?.index).toBe(0)
    expect(cue?.cheer?.at).toBeGreaterThan(king?.cheer?.at ?? Infinity)
    expect(cue?.via?.hold).toBeGreaterThan(cue?.cheer?.at ?? Infinity)
    expect(line.fx.map((f) => f.event.type)).toEqual(['move', 'complete', 'flip'])
  })

  it('sem movimento tudo é imediato', () => {
    const t = dealTable('x', 1)
    const r = dealRow(t)
    if (!r.ok) throw new Error(r.error)
    const line = buildTimeline(t, r.events, { scale: 0 })
    expect(line.end).toBe(0)
    expect(line.lock).toBe(0)
  })
})
