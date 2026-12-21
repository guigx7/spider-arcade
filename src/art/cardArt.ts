import type { Rank, Suit } from '../game/types.ts'
import { COURTS, COURT_H, COURT_PALETTES, COURT_W } from './courts.ts'
import { HORROR_COURTS, HORROR_PALETTES, horrorAging, horrorBackCenter, horrorBackdrop, horrorPip, horrorSuit } from './horror.ts'
import { CAT_PAPER, catBack, catCourt, catPip, catSuit, catUnder } from './cats.ts'
import { bigSuit, PIPS, RANK_GLYPHS } from './glyphs.ts'
import { mix } from './logo.ts'
import { neonBack, neonCourt, neonPip, neonSuit, neonUnder } from './neon.ts'
import { drawWeb, PixelGrid } from './pixelGrid.ts'
import type { BackColors, DeckArt, DeckSkin } from './deckArt.ts'
import { ABISSAL } from './abissal.ts'
import { CELESTE } from './celeste.ts'
import { FLORESTA } from './floresta.ts'
import { RELOGIO } from './relogio.ts'
import { NATAL } from './natal.ts'
import { MONOCROMO } from './monocromo.ts'
import { DOURADO } from './dourado.ts'
import { REAL } from './real.ts'
export type { BackColors } from './deckArt.ts'

export const CARD_W = 51
export const CARD_H = 71
const CORNERS = [3, 2, 1]

export type DeckId = 'claro' | 'escuro' | 'neon' | 'gatos' | 'abissal' | 'celeste' | 'floresta' | 'relogio' | 'natal' | 'monocromo' | 'dourado' | 'real'

/** Baralhos temáticos, cada um num módulo próprio. */
export const DECK_ART: Partial<Record<DeckId, DeckArt>> = {
  abissal: ABISSAL, celeste: CELESTE, floresta: FLORESTA, relogio: RELOGIO, natal: NATAL, monocromo: MONOCROMO, dourado: DOURADO, real: REAL,
}

/**
 * No claro, copas e ouros são vermelhos e espadas e paus escuros. No sombrio, cada
 * naipe tem matiz própria sobre o preto: osso, sangue, veneno e brasa. Neon e
 * Gatos também usam quatro cores, uma por naipe.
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
  neon: {
    name: 'Neon', face: '#0b0a20', edge: '#5a55b8', shade: '#221f55', web: '#1c1a48', panel: '#0d0b26', dots: '#0d0b26',
    ink: {
      spades: { body: '#39c6ff', light: '#c4efff', dark: '#176a9e' },
      clubs: { body: '#5dff8f', light: '#d3ffdf', dark: '#22914a' },
      hearts: { body: '#ff4586', light: '#ffc2d8', dark: '#a31c50' },
      diamonds: { body: '#ffb02e', light: '#ffe6b3', dark: '#a5670c' },
    },
  },
  gatos: {
    name: 'Gatos', face: '#ffe9ef', edge: '#ffffff', shade: '#eba6ba', web: '#ffffff', panel: '#ffffff', dots: '#ffffff',
    ink: {
      spades: { body: '#4b3f94', light: '#8577d6', dark: '#332a6b' },
      clubs: { body: '#1c7457', light: '#4fb591', dark: '#12523d' },
      hearts: { body: '#cf2f66', light: '#ff7fa4', dark: '#971c48' },
      diamonds: { body: '#b4510e', light: '#ee9150', dark: '#7f3706' },
    },
  },
  abissal: ABISSAL.skin, celeste: CELESTE.skin, floresta: FLORESTA.skin, relogio: RELOGIO.skin,
  natal: NATAL.skin, monocromo: MONOCROMO.skin, dourado: DOURADO.skin, real: REAL.skin,
}


export function cardBase(face: string, edge: string, shade: string): PixelGrid {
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

/** Face de um baralho temático: o módulo desenha tudo, menos o índice. */
export function drawArtFace(art: DeckArt, suit: Suit, rank: Rank, compact: boolean): PixelGrid {
  const ink = art.skin.ink[suit]
  const paper = art.paper?.(suit) ?? art.skin
  const g = cardBase(paper.face, paper.edge, paper.shade)
  art.under?.(g, suit, rank, compact)
  if (compact) {
    const wide = (rows: readonly string[]) => rows.flatMap((row) => { const w = [...row].map((c) => c + c).join(''); return [w, w] })
    g.stamp(wide(RANK_GLYPHS[rank]), 4, 4, { '#': ink.body })
    g.stamp(wide(PIPS[suit]), CARD_W - 18, 6, { '#': ink.body })
    art.suit(g, suit, 31, 10, 31, ink)
    return g
  }
  const glyph = RANK_GLYPHS[rank]
  const pipX = 4 + (glyph[0]?.length ?? 7) + 2
  for (const flip of [false, true]) {
    g.stamp(glyph, 4, 4, { '#': ink.body }, flip)
    g.stamp(PIPS[suit], pipX, 5, { '#': ink.body }, flip)
  }
  if (rank >= 11 && art.courtBox) {
    const { w, h, y } = art.courtBox
    art.court(g, suit, rank, Math.floor((CARD_W - w) / 2), y, w, h)
    return g
  }
  if (rank >= 11) {
    const x = (CARD_W - COURT_W) / 2, y = (CARD_H - COURT_H) / 2
    art.court(g, suit, rank, x, y, COURT_W, COURT_H)
    g.frame(x - 1, y - 1, COURT_W + 2, COURT_H + 2, ink.body)
    return g
  }
  if (rank === 1) {
    art.ace?.(g, suit, ink)
    art.suit(g, suit, 29, 11, 21, ink)
    return g
  }
  for (const [column, height] of LAYOUT[rank] ?? []) art.pip(g, suit, [10, 22, 34][column] as number, Math.round(16 + height * 32), ink)
  return g
}

export function drawFace(suit: Suit, rank: Rank, compact = false, deck: DeckId = 'claro'): PixelGrid {
  const art = DECK_ART[deck]
  if (art) return drawArtFace(art, suit, rank, compact)
  const skin = DECKS[deck]
  const ink = skin.ink[suit]
  const paper = deck === 'gatos' ? CAT_PAPER[suit] : skin
  const g = cardBase(paper.face, paper.edge, paper.shade)
  const dark = deck === 'escuro'
  if (deck === 'neon') neonUnder(g, suit, compact)
  if (deck === 'gatos') catUnder(g, suit)
  if (dark) horrorAging(g, suit, rank, CARD_W, CARD_H, compact ? 29 : undefined)
  const fill = { '#': ink.body, '+': ink.light, '-': ink.dark }
  const emblem = (size: number, x: number, y: number) => {
    if (dark) horrorSuit(g, suit, size, x, y, fill)
    else if (deck === 'neon') neonSuit(g, suit, size, x, y)
    else if (deck === 'gatos') catSuit(g, suit, size, x, y, fill)
    else g.stamp(bigSuit(suit, size), x, y, fill)
  }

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
    emblem(31, 10, 31)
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
    if (deck === 'neon' || deck === 'gatos') {
      (deck === 'neon' ? neonCourt : catCourt)(g, suit, rank, x, y, COURT_W, COURT_H)
      g.frame(x - 1, y - 1, COURT_W + 2, COURT_H + 2, ink.body)
      return g
    }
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
    if (deck !== 'gatos') drawWeb(g, 25, 35, [7, 13, 19], 8, skin.web, 1.1)
    if (deck === 'claro') emblem(25, 13, 23)
    else emblem(29, 11, deck === 'gatos' ? 23 : 21)
    return g
  }

  for (const [column, height] of LAYOUT[rank] ?? []) {
    const px = [10, 22, 34][column] as number
    const py = Math.round(16 + height * 32)
    if (dark) {
      horrorPip(g, suit, px, py, ink.body, skin.face)
      continue
    }
    if (deck === 'neon') neonPip(g, suit, px, py)
    else if (deck === 'gatos') catPip(g, suit, px, py, ink.body, ink.light)
    else {
      g.stamp(PIPS[suit], px, py, { '#': ink.body })
      g.set(px + 2, py + 2, ink.light)
    }
  }
  return g
}

export type BackMotif = 'web' | 'spiral' | 'astral'

/** Espiral de oito braços com losangos na moldura. */
function drawSpiralBack(colors: BackColors): PixelGrid {
  const g = cardBase(colors.edge, colors.edge, colors.line)
  g.rect(4, 4, CARD_W - 8, CARD_H - 8, colors.base)
  for (let y = 5; y < CARD_H - 5; y++) for (let x = 5; x < CARD_W - 5; x++) {
    const dx = x - 25, dy = (y - 35) * 0.82
    const d = Math.hypot(dx, dy)
    const turn = Math.atan2(dy, dx) * 4 + d * 0.42
    if (d > 4 && d < 24 && Math.sin(turn) > 0.1) g.set(x, y, colors.deep)
    if (d > 5 && d < 22 && Math.sin(turn) > 0.93) g.set(x, y, colors.line)
    if (d >= 24 && (x + y) % 4 === 0 && (x - y) % 4 === 0) g.set(x, y, colors.deep)
  }
  g.frame(6, 6, CARD_W - 12, CARD_H - 12, colors.line)
  for (const [x, y] of [[6, 6], [44, 6], [6, 64], [44, 64]] as const) {
    for (let j = -3; j <= 3; j++) g.rect(x - (3 - Math.abs(j)), y + j, 7 - 2 * Math.abs(j), 1, Math.abs(j) < 2 ? colors.deep : colors.edge)
    g.set(x, y, colors.edge)
  }
  // Olho do redemoinho: naipe de espadas com oito patas, a mesma aranha da casa.
  g.rect(21, 31, 9, 9, colors.edge)
  g.rect(20, 33, 11, 5, colors.edge)
  g.rect(23, 29, 5, 13, colors.edge)
  for (const s of [-1, 1]) for (const [x, y] of [[4, -3], [5, 0], [4, 3]] as const) g.rect(25 + s * x, 35 + y, 1, 1, colors.base)
  g.stamp(['...#...', '..###..', '.#####.', '#######', '#.###.#', '..###..', '.#####.'], 22, 32, { '#': colors.deep })
  return g
}

/** Sol e lua de tarô, estrelas e moldura dupla. */
function drawAstralBack(colors: BackColors): PixelGrid {
  const g = cardBase(colors.base, colors.edge, colors.deep)
  const glow = mix(colors.base, colors.line, 0.35)
  g.frame(3, 3, CARD_W - 6, CARD_H - 6, colors.line)
  g.frame(5, 5, CARD_W - 10, CARD_H - 10, glow)
  const cx = 25, cy = 35
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2
    const long = k % 2 === 0
    const [r0, r1] = [11, long ? 19 : 15]
    g.line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, long ? colors.line : glow)
  }
  for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) {
    const d = Math.hypot(x, y)
    if (d > 9.6) continue
    const moon = Math.hypot(x - 4, y + 1) > 7.6
    if (d > 8.6) g.set(cx + x, cy + y, colors.edge)
    else g.set(cx + x, cy + y, moon ? colors.line : colors.deep)
  }
  // Rosto adormecido da lua e a estrela que ela guarda.
  g.rect(cx - 6, cy - 1, 2, 1, colors.deep)
  g.rect(cx - 5, cy + 3, 2, 1, colors.deep)
  const star = (x: number, y: number, size: number, color: string) => {
    g.rect(x - size, y, size * 2 + 1, 1, color)
    g.rect(x, y - size, 1, size * 2 + 1, color)
    if (size > 1) g.rect(x - 1, y - 1, 3, 3, color)
  }
  star(cx + 4, cy, 3, colors.edge)
  for (const [x, y] of [[11, 12], [39, 12], [11, 58], [39, 58]] as const) star(x, y, 2, colors.line)
  for (const [x, y] of [[25, 10], [25, 60], [18, 15], [32, 15], [18, 55], [32, 55], [8, 22], [42, 22], [8, 48], [42, 48], [8, 35], [42, 35]] as const) g.set(x, y, colors.edge)
  return g
}

export function drawBack(colors: BackColors, motif: BackMotif = 'web'): PixelGrid {
  if (motif === 'spiral') return drawSpiralBack(colors)
  if (motif === 'astral') return drawAstralBack(colors)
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

export function drawNeonBack(colors: BackColors): PixelGrid {
  const g = cardBase('#0b0a20', mix(colors.edge, colors.line, 0.5), '#06050f')
  neonBack(g, mix(colors.line, '#ffffff', 0.1), mix(colors.edge, '#ffffff', 0.2))
  return g
}

export function drawCatBack(colors: BackColors): PixelGrid {
  const base = mix(colors.base, colors.line, 0.32)
  const g = cardBase(base, colors.edge, colors.deep)
  catBack(g, { ...colors, base })
  return g
}

/** Verso de qualquer baralho, nas cores do tema da mesa. */
export function drawDeckBack(deck: DeckId, colors: BackColors, motif: BackMotif = 'web'): PixelGrid {
  const art = DECK_ART[deck]
  if (art) return art.back(colors, cardBase)
  if (deck === 'escuro') return drawDarkBack(colors)
  if (deck === 'neon') return drawNeonBack(colors)
  if (deck === 'gatos') return drawCatBack(colors)
  return drawBack(colors, motif)
}
