import { describe, expect, it } from 'vitest'
import { RANKS, SUITS_BY_COUNT } from '../../game/constants'
import { CARD_H, CARD_W, DECKS, drawBack, drawCatBack, drawDarkBack, drawNeonBack, drawFace, type DeckId } from '../cardArt'
import { CAT_COURTS } from '../cats'
import { HORROR_COURTS } from '../horror'
import { COURT_H, COURT_W } from '../courts'
import { ICONS } from '../icons'
import { NEON_COURTS } from '../neon'
import { drawLetter, LOGO, LOGO_H, LOGO_LINE, LOGO_W, logoInk, TINY_SPIDER } from '../logo'

const hash = (data: Uint8ClampedArray) => Array.from(data).join()

describe('baralhos', () => {
  it.each(Object.keys(DECKS) as DeckId[])('%s tem 52 faces distintas, nas duas versões', (deck) => {
    for (const compact of [false, true]) {
      const faces = SUITS_BY_COUNT[4].flatMap((suit) => RANKS.map((rank) => hash(drawFace(suit, rank, compact, deck).data)))
      expect(new Set(faces).size).toBe(52)
    }
  })
  it('a arte é estável: a mesma carta sempre sai igual', () => {
    expect(hash(drawFace('hearts', 13, false, 'escuro').data)).toBe(hash(drawFace('hearts', 13, false, 'escuro').data))
  })
  it('as figuras sombrias cabem na moldura', () => {
    Object.values(HORROR_COURTS).forEach((c) => {
      expect(c.rows).toHaveLength(COURT_H)
      c.rows.forEach((r) => { expect(r).toHaveLength(COURT_W) })
    })
  })
  it.each([['gatos', CAT_COURTS], ['neon', NEON_COURTS]])('as figuras de %s cabem na moldura', (_, courts) => {
    Object.values(courts).forEach((rows) => {
      expect(rows).toHaveLength(COURT_H)
      rows.forEach((r) => { expect(r).toHaveLength(COURT_W) })
    })
  })
  it('os versos têm o tamanho da carta', () => {
    const colors = { base: '#4a3a78', deep: '#37295e', line: '#9d86d6', edge: '#d9ccf5' }
    for (const g of [drawBack(colors), drawDarkBack(colors), drawNeonBack(colors), drawCatBack(colors)]) expect([g.w, g.h]).toEqual([CARD_W, CARD_H])
  })
})

it('todo ícone tem 12 por 12', () => {
  for (const [name, rows] of Object.entries(ICONS)) expect([name, ...rows.map((r) => r.length)]).toEqual([name, ...Array<number>(12).fill(12)])
})

describe('logo', () => {
  it('escreve SPIDER ARCADE, com a aranha no lugar do segundo A, dentro da área', () => {
    expect(LOGO.map((p) => p.letter ?? '*').join('')).toBe('SPIDERARC*DE')
    LOGO.forEach((p) => {
      expect(p.x + p.w).toBeLessThanOrEqual(LOGO_W + 1)
      expect(p.y + p.h).toBeLessThanOrEqual(LOGO_H + 4)
      if (p.letter) expect(drawLetter(p.letter, p.row, logoInk('#9cf5cd', '#4b9f7f'))).toMatchObject({ w: p.w, h: p.h })
    })
    expect(new Set(LOGO_LINE.map((p) => p.id)).size).toBe(LOGO.length)
  })
  it('o favicon tem 16 por 16', () => {
    expect(TINY_SPIDER.map((r) => r.length)).toEqual(Array(16).fill(16))
  })
})
