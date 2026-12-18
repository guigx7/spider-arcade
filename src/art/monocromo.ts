import type { Rank, Suit } from '../game/types.ts'
import type { BackColors, DeckArt, Ink } from './deckArt.ts'
import { bayer, Figure, type Tone } from './figure.ts'
import { bigSuit, PIPS } from './glyphs.ts'
import type { PixelGrid } from './pixelGrid.ts'

/**
 * Baralho Monocromático: impressão de 1 bit, só tinta e papel. Os naipes
 * vermelhos viram retícula; a corte é um jogo de xadrez (peças pretas nos
 * naipes pretos, brancas nos vermelhos) e o verso é um tabuleiro que estufa.
 */
const PAPER = '#ecebe3'
const INKC = '#141416'
const RED_SUITS: readonly Suit[] = ['hearts', 'diamonds']
const isRed = (suit: Suit) => RED_SUITS.includes(suit)

const INK: Record<Suit, Ink> = {
  spades: { body: INKC, light: PAPER, dark: INKC },
  clubs: { body: INKC, light: PAPER, dark: INKC },
  hearts: { body: INKC, light: PAPER, dark: INKC },
  diamonds: { body: INKC, light: PAPER, dark: INKC },
}

/** Moldura de gravura: filete cheio rente à beira e outro pontilhado por dentro. */
function under(g: PixelGrid, _suit: Suit, rank: Rank, compact: boolean): void {
  const { w, h } = g
  g.frame(2, 2, w - 4, h - 4, INKC)
  for (let x = 4; x < w - 4; x += 2) { g.set(x, 4, INKC); g.set(x, h - 5, INKC) }
  for (let y = 4; y < h - 4; y += 2) { g.set(4, y, INKC); g.set(w - 5, y, INKC) }
  // Os índices ficam em papel limpo, recortados da moldura pontilhada.
  g.rect(3, 3, compact ? w - 6 : 17, compact ? 24 : 18, PAPER)
  if (!compact) g.rect(w - 20, h - 21, 17, 18, PAPER)
  if (compact || rank >= 11 || rank === 1) return
  // Retícula que se desfaz nas quinas livres.
  for (const [cx, cy] of [[w - 5, 5], [4, h - 6]] as const) {
    for (let y = cy - 12; y <= cy + 12; y++) for (let x = cx - 12; x <= cx + 12; x++) {
      const d = Math.hypot(x - cx, y - cy)
      if (d < 12 && x > 4 && y > 4 && x < w - 5 && y < h - 5 && bayer(x, y) < 0.32 * (1 - d / 12)) g.set(x, y, INKC)
    }
  }
}

/** Naipe grande: preto maciço com hachura de luz, ou vermelho em retícula de meio-tom. */
function suit(g: PixelGrid, s: Suit, size: number, x: number, y: number): void {
  const rows = bigSuit(s, size)
  const on = (i: number, j: number) => (rows[j]?.[i] ?? '.') !== '.'
  const ring = (i: number, j: number, d: number) => {
    for (let a = -d; a <= d; a++) if (!on(i + a, j - d) || !on(i + a, j + d) || !on(i - d, j + a) || !on(i + d, j + a)) return true
    return false
  }
  const half = (size - 1) / 2
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    if (!on(i, j)) continue
    const edge = ring(i, j, 1)
    let ink: boolean
    if (isRed(s)) {
      // Contorno de 2 px e meio-tom que clareia para o alto à esquerda.
      const light = ((i - half) + (j - half)) / size
      ink = edge || ring(i, j, 2) ? !(ring(i, j, 2) && !edge && ring(i, j, 3) === false && false) : bayer(i, j) < 0.42 + light * 0.55
      if (!edge && ring(i, j, 2)) ink = true
      if (!ring(i, j, 2) && ring(i, j, 3)) ink = false
    } else {
      // Preto cheio; a luz é uma hachura de linhas no alto à esquerda, e um filete de papel por dentro.
      ink = true
      if (!edge && ring(i, j, 3) && !ring(i, j, 2)) ink = false
      if (rows[j]?.[i] === '+' || (i + j < size * 0.62 && !ring(i, j, 4) && (i - j + size) % 3 === 0)) ink = j % 2 === 1
    }
    g.set(x + i, y + j, ink ? INKC : PAPER)
  }
}

function pip(g: PixelGrid, s: Suit, x: number, y: number): void {
  const rows = PIPS[s]
  const on = (i: number, j: number) => (rows[j]?.[i] ?? '.') === '#'
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (!on(i, j)) continue
      const edge = !on(i - 1, j) || !on(i + 1, j) || !on(i, j - 1) || !on(i, j + 1)
      g.set(x + i, y + j, !isRed(s) || edge || (i + j) % 2 === 0 ? INKC : PAPER)
    }
  })
}

/** Ás: anéis concêntricos de gravura, abertos em quatro pontos como uma mira. */
function ace(g: PixelGrid): void {
  const cx = 25, cy = 35
  for (let y = cy - 23; y <= cy + 23; y++) for (let x = cx - 23; x <= cx + 23; x++) {
    const d = Math.hypot(x - cx, y - cy)
    if (d < 16 || d > 22.5) continue
    const notch = Math.min(Math.abs(x - cx), Math.abs(y - cy)) < 1.5
    if (notch) continue
    if (Math.floor(d) % 2 === 0 || d > 22) g.set(x, y, INKC)
  }
}

/* ---------- A corte: peças de xadrez ---------- */

const piece = (red: boolean): Tone => (red ? { base: INKC, dither: 0.06 } : { base: INKC, dither: 1 })
const trim = (red: boolean): Tone => (red ? { base: INKC, dither: 0.5 } : { base: INKC, dither: 0.75 })

function base(f: Figure, red: boolean): void {
  f.ellipse(15, 38, 11, 2.6, piece(red))
  f.rect(6, 34, 19, 4, piece(red))
  f.ellipse(15, 33.5, 8.5, 1.6, trim(red))
}

function king(red: boolean): Figure {
  const f = new Figure(31, 41)
  base(f, red)
  f.poly([[9, 33], [21, 33], [18, 20], [12, 20]], piece(red))
  f.ellipse(15, 19.5, 6.5, 1.8, trim(red))
  f.ellipse(15, 14.5, 7.5, 5, piece(red))
  f.rect(13, 2, 5, 9, piece(red)).rect(10, 4, 11, 4, piece(red), true)
  return f
}

function queen(red: boolean): Figure {
  const f = new Figure(31, 41)
  base(f, red)
  f.poly([[9, 33], [21, 33], [18, 20], [12, 20]], piece(red))
  f.ellipse(15, 19.5, 6.5, 1.8, trim(red))
  f.poly([[8, 18], [22, 18], [25, 7], [20, 13], [18, 5], [15, 12], [12, 5], [10, 13], [5, 7]], piece(red))
  for (const [x, y] of [[5, 6], [12, 4], [18, 4], [25, 6]] as const) f.ellipse(x, y, 2.3, 2.3, piece(red), true)
  f.ellipse(15, 3.5, 2.6, 2.6, piece(red))
  return f
}

/** Cavalo de perfil, olhando para a esquerda. */
function knight(red: boolean): Figure {
  const f = new Figure(31, 41)
  base(f, red)
  f.poly([[8, 33], [23, 33], [24, 22], [22, 12], [18, 6], [15, 6], [13, 3], [11, 7], [6, 13], [3, 19], [5, 22], [10, 20], [13, 21], [9, 28]], piece(red))
  f.dot(13, 11, red ? INKC : PAPER).dot(12, 11, red ? INKC : PAPER)
  f.dot(5, 19, red ? INKC : PAPER)
  // Crina em degraus no pescoço.
  for (let k = 0; k < 6; k++) f.dot(22 - Math.floor(k / 2), 10 + k * 2, red ? INKC : PAPER)
  return f
}

function court(g: PixelGrid, s: Suit, rank: Rank, x: number, y: number, w: number, h: number): void {
  // Piso de tabuleiro em perspectiva; atrás das peças pretas, céu em retícula que escurece para baixo.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let ink: boolean
    if (j >= 29) {
      const depth = j - 29
      const cell = 2.4 + depth * 0.55
      const col = Math.floor((i - (w - 1) / 2) / cell + 100), row = Math.floor(Math.sqrt(depth) * 1.6)
      ink = (col + row) % 2 === 0 ? bayer(i, j) < 0.38 : false
      if (j === 29) ink = true
    } else ink = !isRed(s) && bayer(i, j) < 0.04 + (j / 29) * 0.16
    g.set(x + i, y + j, ink ? INKC : PAPER)
  }
  const red = isRed(s)
  const figure = rank === 13 ? king(red) : rank === 12 ? queen(red) : knight(red)
  figure.draw(g, x, y, INKC, PAPER)
}

/**
 * Verso: tabuleiro que estufa no centro, como uma lente, em tinta pura.
 * O tema da mesa entra só no filete da borda.
 */
function back(colors: BackColors, cardBase: (face: string, edge: string, shade: string) => PixelGrid): PixelGrid {
  const g = cardBase(PAPER, colors.edge, colors.deep)
  const { w, h } = g
  const cx = 25, cy = 35
  for (let y = 5; y < h - 5; y++) for (let x = 5; x < w - 5; x++) {
    const dx = x - cx + 0.5, dy = y - cy + 0.5
    const r = Math.hypot(dx, dy)
    const s = 1 + 1.4 * Math.exp(-((r / 13) ** 2))
    const cell = Math.floor(dx / (4 * s) + 100) + Math.floor(dy / (4 * s) + 100)
    g.set(x, y, cell % 2 === 0 ? INKC : PAPER)
  }
  g.frame(3, 3, w - 6, h - 6, INKC)
  g.frame(4, 4, w - 8, h - 8, PAPER)
  g.frame(2, 2, w - 4, h - 4, colors.line)
  return g
}

export const MONOCROMO: DeckArt = {
  skin: { name: 'Monocromático', face: PAPER, edge: '#ffffff', shade: '#a9a89f', web: '#c9c8bf', panel: PAPER, dots: PAPER, ink: INK },
  under,
  suit: (g, s, size, x, y) => { suit(g, s, size, x, y) },
  pip: (g, s, x, y) => { pip(g, s, x, y) },
  court,
  ace: (g) => { ace(g) },
  back,
}
