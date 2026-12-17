import type { Rank, Suit } from '../game/types.ts'
import { COURTS, COURT_H, COURT_PALETTES, COURT_W } from './courts.ts'
import { HORROR_COURTS, HORROR_PALETTES, horrorAging, horrorBackCenter, horrorBackdrop, horrorPip, horrorSuit } from './horror.ts'
import { bigSuit, PIPS, RANK_GLYPHS } from './glyphs.ts'
import { mix } from './logo.ts'
import { drawWeb, PixelGrid } from './pixelGrid.ts'

export const CARD_W = 51
export const CARD_H = 71
const CORNERS = [3, 2, 1]

interface Ink { readonly body: string; readonly light: string; readonly dark: string }

export type DeckId = 'claro' | 'escuro'

interface DeckSkin {
  readonly name: string
  readonly face: string
  readonly edge: string
  readonly shade: string
  readonly web: string
  readonly panel: string
  readonly dots: string
  readonly ink: Readonly<Record<Suit, Ink>>
}

/**
 * No claro, copas e ouros são vermelhos e espadas e paus escuros. No sombrio, cada
 * naipe tem matiz própria sobre o preto: osso, sangue, veneno e brasa.
 */
export const DECKS: Record<DeckId, DeckSkin> = {
  claro: {
    name: 'Claro', face: '#f2e9ce', edge: '#fffaea', shade: '#d9cba6', web: '#ddcfa8', panel: '#e6d8b0', dots: '#d6c493',
    ink: {
      spades: { body: '#222541', light: '#4a4f80', dark: '#15172b' },
      clubs: { body: '#1b4a46', light: '#3c7d72', dark: '#0f2f2e' },
      hearts: { body: '#b13f59', light: '#dd6f81', dark: '#7f2a44' },
      diamonds: { body: '#c4502f', light: '#ea8658', dark: '#8d3523' },
    },
  },
  escuro: {
    name: 'Sombrio', face: '#120b11', edge: '#7c5f5c', shade: '#3b2327', web: '#352028', panel: '#0b070c', dots: '#0b070c',
    ink: {
      spades: { body: '#d9ceb6', light: '#fff8e2', dark: '#85786a' },
      clubs: { body: '#86b34a', light: '#cdef8c', dark: '#48652a' },
      hearts: { body: '#ee3349', light: '#ff8f8a', dark: '#8f1023' },
      diamonds: { body: '#ee8526', light: '#ffd07a', dark: '#93480f' },
    },
  },
}

export interface BackColors { readonly base: string; readonly deep: string; readonly line: string; readonly edge: string }

function cardBase(face: string, edge: string, shade: string): PixelGrid {
  const g = new PixelGrid(CARD_W, CARD_H)
  g.rect(0, 0, CARD_W, CARD_H, face)
  g.frame(0, 0, CARD_W, CARD_H, edge)
  g.rect(1, CARD_H - 2, CARD_W - 2, 1, shade)
  g.rect(CARD_W - 2, 1, 1, CARD_H - 2, shade)
  // Preenche a diagonal do contorno que os degraus do canto deixariam aberta.
  const steps: [number, number][] = [[2, 1], [1, 2], [3, 0], [0, 3]]
  for (const [x, y] of steps) {
    for (const px of [x, CARD_W - 1 - x]) for (const py of [y, CARD_H - 1 - y]) g.set(px, py, edge)
  }
  g.roundCorners(CORNERS)
  return g
}

/** Posições tradicionais dos símbolos: [coluna 0–2, altura 0–1]. */
const LAYOUT: Partial<Record<Rank, readonly (readonly [number, number])[]>> = {
  2: [[1, 0], [1, 1]],
  3: [[1, 0], [1, 0.5], [1, 1]],
  4: [[0, 0], [2, 0], [0, 1], [2, 1]],
  5: [[0, 0], [2, 0], [1, 0.5], [0, 1], [2, 1]],
  6: [[0, 0], [2, 0], [0, 0.5], [2, 0.5], [0, 1], [2, 1]],
  7: [[0, 0], [2, 0], [1, 0.25], [0, 0.5], [2, 0.5], [0, 1], [2, 1]],
  8: [[0, 0], [2, 0], [1, 0.25], [0, 0.5], [2, 0.5], [1, 0.75], [0, 1], [2, 1]],
  9: [[0, 0], [2, 0], [0, 1 / 3], [2, 1 / 3], [1, 0.5], [0, 2 / 3], [2, 2 / 3], [0, 1], [2, 1]],
  10: [[0, 0], [2, 0], [1, 1 / 6], [0, 1 / 3], [2, 1 / 3], [0, 2 / 3], [2, 2 / 3], [1, 5 / 6], [0, 1], [2, 1]],
}

export function drawFace(suit: Suit, rank: Rank, compact = false, deck: DeckId = 'claro'): PixelGrid {
  const skin = DECKS[deck]
  const ink = skin.ink[suit]
  const g = cardBase(skin.face, skin.edge, skin.shade)
  const dark = deck === 'escuro'
  if (dark) horrorAging(g, suit, rank, CARD_W, CARD_H, compact ? 29 : undefined)
  const fill = { '#': ink.body, '+': ink.light, '-': ink.dark }

  if (compact) {
    // Cartas estreitas (celular): índice em dobro e um único naipe grande.
    const glyph = RANK_GLYPHS[rank].flatMap((row) => {
      const wide = [...row].map((c) => c + c).join('')
      return [wide, wide]
    })
    g.stamp(glyph, 4, 4, { '#': ink.body })
    const pip = PIPS[suit].flatMap((row) => {
      const wide = [...row].map((c) => c + c).join('')
      return [wide, wide]
    })
    g.stamp(pip, CARD_W - 18, 6, { '#': ink.body })
    if (dark) horrorSuit(g, suit, 31, 10, 31, fill)
    else g.stamp(bigSuit(suit, 31), 10, 31, fill)
    return g
  }

  const glyph = RANK_GLYPHS[rank]
  const pipX = 4 + (glyph[0]?.length ?? 7) + 2
  for (const flip of [false, true]) {
    g.stamp(glyph, 4, 4, { '#': ink.body }, flip)
    g.stamp(PIPS[suit], pipX, 5, { '#': ink.body }, flip)
  }

  if (rank >= 11) {
    const x = (CARD_W - COURT_W) / 2
    const y = (CARD_H - COURT_H) / 2
    const palette = (dark ? HORROR_PALETTES : COURT_PALETTES)[suit]
    const court = (dark ? HORROR_COURTS : COURTS)[rank as 11 | 12 | 13]
    g.rect(x - 1, y - 1, COURT_W + 2, COURT_H + 2, skin.panel)
    if (dark) horrorBackdrop(g, suit, x, y, COURT_W, COURT_H)
    else for (let j = 0; j < COURT_H; j += 2) {
      for (let i = (j / 2) % 2 === 0 ? 0 : 3; i < COURT_W; i += 6) g.set(x + i, y + j, skin.dots)
    }
    g.stamp(court.rows, x, y, palette)
    g.stamp(court.prop.rows, x + court.prop.x, y + court.prop.y, palette)
    g.frame(x - 1, y - 1, COURT_W + 2, COURT_H + 2, ink.body)
    return g
  }

  if (rank === 1) {
    drawWeb(g, 25, 35, [7, 13, 19], 8, skin.web, 1.1)
    if (dark) horrorSuit(g, suit, 29, 11, 21, fill)
    else g.stamp(bigSuit(suit, 25), 13, 23, fill)
    return g
  }

  for (const [column, height] of LAYOUT[rank] ?? []) {
    const px = [10, 22, 34][column] as number
    const py = Math.round(16 + height * 32)
    if (dark) {
      horrorPip(g, suit, px, py, ink.body, skin.face)
      continue
    }
    g.stamp(PIPS[suit], px, py, { '#': ink.body })
    g.set(px + 2, py + 2, ink.light)
  }
  return g
}

export function drawBack(colors: BackColors): PixelGrid {
  const g = cardBase(colors.base, colors.edge, colors.deep)
  for (let y = 4; y < CARD_H - 4; y++) {
    for (let x = 4; x < CARD_W - 4; x++) if ((x + y) % 4 === 0 && (x - y) % 4 === 0) g.set(x, y, colors.deep)
  }
  g.frame(4, 4, CARD_W - 8, CARD_H - 8, colors.line)
  g.frame(6, 6, CARD_W - 12, CARD_H - 12, colors.deep)
  // Teia inteira no centro e quatro menores nos cantos.
  drawWeb(g, 25, 35, [5, 10, 15], 8, colors.line, 1.12, 1.15)
  for (const [cx, cy] of [[5, 5], [45, 5], [5, 65], [45, 65]] as const) {
    const sx = cx < 25 ? 1 : -1
    const sy = cy < 35 ? 1 : -1
    g.line(cx, cy, cx + 8 * sx, cy + 8 * sy, colors.line)
    g.line(cx + 4 * sx, cy, cx, cy + 4 * sy, colors.line)
    g.line(cx + 8 * sx, cy, cx, cy + 8 * sy, colors.line)
  }
  g.rect(24, 33, 3, 4, colors.edge)
  g.rect(24, 37, 3, 1, colors.deep)
  return g
}

/** Verso do baralho sombrio: a teia do tema, apagada, e uma caveira-aranha no centro. */
export function drawDarkBack(colors: BackColors): PixelGrid {
  const line = mix(colors.line, '#120b11', 0.45)
  const g = cardBase('#120b11', mix(colors.line, '#5d4b4d', 0.5), '#0a0509')
  g.frame(4, 4, CARD_W - 8, CARD_H - 8, line)
  // Espinhos na moldura.
  for (let y = 8; y < CARD_H - 8; y += 6) for (const [x, d] of [[5, 1], [CARD_W - 6, -1]] as const) g.line(x, y, x + d * 2, y - 2, line)
  for (let x = 9; x < CARD_W - 8; x += 6) for (const [y, d] of [[5, 1], [CARD_H - 6, -1]] as const) g.line(x, y, x + 2, y + d * 2, line)
  drawWeb(g, 25, 35, [9, 15, 21], 8, line, 1.25, 1.1)
  horrorBackCenter(g, 25, 35)
  return g
}
