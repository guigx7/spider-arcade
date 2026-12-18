import type { Rank, Suit } from '../game/types.ts'
import type { BackColors, DeckArt, Ink } from './deckArt.ts'
import { Figure, tone, type Tone } from './figure.ts'
import { bigSuit, PIPS } from './glyphs.ts'
import { mix } from './logo.ts'
import type { PixelGrid } from './pixelGrid.ts'

/**
 * Baralho Dourado: laca preta com folha de ouro, ornamentos art déco e uma
 * pedra por naipe (safira, rubi, esmeralda e ametista). A corte é uma festa
 * dos anos 20: magnata de cartola, melindrosa e trompetista de jazz.
 */
const LACQUER = '#15110c'
const OUT = '#0a0705'
/** Ouro do mais claro ao mais escuro. */
const G = ['#fff4c9', '#f6d77a', '#d9a940', '#a87526', '#6b4818', '#3a2710'] as const
const g0 = G[0], g1 = G[1], g2 = G[2], g3 = G[3], g4 = G[4], g5 = G[5]

const GEM: Record<Suit, string> = { spades: '#3f72e0', hearts: '#e0344f', clubs: '#22b06c', diamonds: '#a35ee2' }
const gemLight = (s: Suit) => mix(GEM[s], '#ffffff', 0.55)
const gemDark = (s: Suit) => mix(GEM[s], '#000000', 0.45)

const GOLD_INK: Ink = { body: '#e9be5c', light: g0, dark: g3 }
const INK: Record<Suit, Ink> = { spades: GOLD_INK, hearts: GOLD_INK, clubs: GOLD_INK, diamonds: GOLD_INK }

/** Ouro em faixas: claro no alto, escuro embaixo, com um reflexo diagonal. */
const goldAt = (i: number, j: number, size: number): string => {
  const t = j / Math.max(1, size - 1)
  const sheen = (i + j) % Math.max(6, Math.round(size / 2.5)) === 0 && t < 0.7
  if (sheen) return g0
  return t < 0.18 ? g1 : t < 0.5 ? g2 : t < 0.8 ? g3 : g4
}

/** Leque de raios de sol, no canto (cx, cy), abrindo para dentro da carta. */
function fan(g: PixelGrid, cx: number, cy: number, r: number, from: number, to: number): void {
  for (let k = 0; k <= 6; k++) {
    const a = from + ((to - from) * k) / 6
    g.line(cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, k % 2 === 0 ? g3 : g4)
  }
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    const d = Math.hypot(x - cx, y - cy)
    const a = Math.atan2(y - cy, x - cx)
    const inside = from < to ? a >= from - 0.05 && a <= to + 0.05 : a >= from - 0.05 || a <= to + 0.05
    if (inside && Math.abs(d - r) < 0.6) g.set(x, y, g2)
    if (inside && d < 3) g.set(x, y, g2)
  }
}

function under(g: PixelGrid, _suit: Suit, rank: Rank, compact: boolean): void {
  const { w, h } = g
  // Filete duplo de ouro com quinas em degrau, ao gosto déco.
  g.frame(2, 2, w - 4, h - 4, g3)
  g.frame(4, 4, w - 8, h - 8, g4)
  for (const [x, y, sx, sy] of [[4, 4, 1, 1], [w - 5, 4, -1, 1], [4, h - 5, 1, -1], [w - 5, h - 5, -1, -1]] as const) {
    for (let k = 0; k < 3; k++) { g.set(x + sx * (k + 1), y + sy * 2, g2); g.set(x + sx * 2, y + sy * (k + 1), g2) }
  }
  // Índices sobre laca limpa.
  g.rect(3, 3, compact ? w - 6 : 17, compact ? 24 : 18, LACQUER)
  if (!compact) g.rect(w - 20, h - 21, 17, 18, LACQUER)
  if (compact) { fan(g, w - 5, h - 5, 13, Math.PI, Math.PI * 1.5); return }
  if (rank >= 11) return
  fan(g, w - 5, 4, 11, Math.PI / 2, Math.PI)
  fan(g, 4, h - 5, 11, -Math.PI / 2, 0)
}

/** Naipe de ouro maciço com uma pedra lapidada no meio. */
function suit(g: PixelGrid, s: Suit, size: number, x: number, y: number): void {
  const rows = bigSuit(s, size)
  const on = (i: number, j: number) => (rows[j]?.[i] ?? '.') !== '.'
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    if (!on(i, j)) continue
    const edge = !on(i - 1, j) || !on(i + 1, j) || !on(i, j - 1) || !on(i, j + 1)
    const rim = !on(i - 2, j) || !on(i + 2, j) || !on(i, j - 2) || !on(i, j + 2)
    g.set(x + i, y + j, edge ? OUT : rim ? (j < size / 2 ? g0 : g2) : goldAt(i, j, size))
  }
  // Pedra: o mesmo naipe, menor, com facetas.
  let gs = Math.round(size * 0.42)
  if (gs % 2 === 0) gs++
  const gem = bigSuit(s, gs)
  const ox = x + (size - gs) / 2, oy = y + Math.round((size - gs) / 2 - (s === 'spades' ? 1 : s === 'hearts' ? 1 : 0))
  const gon = (i: number, j: number) => (gem[j]?.[i] ?? '.') !== '.'
  for (let j = 0; j < gs; j++) for (let i = 0; i < gs; i++) {
    if (!gon(i, j)) continue
    const edge = !gon(i - 1, j) || !gon(i + 1, j) || !gon(i, j - 1) || !gon(i, j + 1)
    const facet = (i + j) < gs * 0.75 ? gemLight(s) : (i - j) > gs * 0.15 ? gemDark(s) : GEM[s]
    g.set(ox + i, oy + j, edge ? g4 : facet)
  }
  g.set(ox + Math.round(gs * 0.33), oy + Math.round(gs * 0.33), '#ffffff')
}

function pip(g: PixelGrid, s: Suit, x: number, y: number): void {
  const rows = PIPS[s]
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== '#') continue
      const below = (rows[j + 1]?.[i] ?? '.') === '#'
      g.set(x + i, y + j, j < 2 ? g1 : below ? g2 : g3)
    }
  })
  const [cx, cy] = s === 'hearts' ? [3, 2] : s === 'spades' ? [3, 4] : s === 'clubs' ? [3, 3] : [3, 3]
  g.set(x + cx, y + cy, GEM[s])
  g.set(x + cx, y + cy - 1, gemLight(s))
}

/** Ás: sol déco de raios alternados e arcos em degrau. */
function ace(g: PixelGrid): void {
  const cx = 25, cy = 35
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2
    const r1 = k % 2 === 0 ? 22 : 19
    g.line(cx + Math.cos(a) * 16.5, cy + Math.sin(a) * 16.5, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, k % 4 === 0 ? g2 : g3)
  }
  for (let y = cy - 17; y <= cy + 17; y++) for (let x = cx - 17; x <= cx + 17; x++) {
    const d = Math.max(Math.abs(x - cx), Math.abs(y - cy)) * 0.6 + Math.hypot(x - cx, y - cy) * 0.4
    if (Math.abs(d - 15.5) < 0.5) g.set(x, y, g2)
  }
}

/* ---------- A corte: uma festa dos anos 20 ---------- */

const SKIN = tone('#f0c9a4', 0.3, 0.22, '#7a3a20')
const SUIT_BLACK: Tone = { base: '#1f1a22', light: '#3a3242', dark: '#0e0b10' }
const GOLDT: Tone = { base: g2, light: g0, dark: g4 }
const gemTone = (s: Suit): Tone => ({ base: GEM[s], light: gemLight(s), dark: gemDark(s) })

/** Magnata: cartola com faixa, bigode, smoking de lapela dourada e gravata-borboleta de pedra. */
function magnate(s: Suit): Figure {
  const f = new Figure(31, 41)
  f.poly([[3, 41], [27, 41], [24, 25], [6, 25]], SUIT_BLACK)
  f.poly([[11, 25], [19, 25], [15, 41]], { base: '#f4efe4', light: '#ffffff', dark: '#c9c2b2' })
  f.poly([[7, 25], [11, 25], [14, 37], [10, 34]], GOLDT).poly([[23, 25], [19, 25], [16, 37], [20, 34]], GOLDT, true)
  f.poly([[11, 25], [19, 25], [17, 27], [15, 26], [13, 27]], gemTone(s))
  for (const yy of [30, 33, 36]) f.dot(15, yy, g1)
  f.ellipse(15, 17, 6, 6.5, SKIN)
  f.poly([[11, 21], [14, 20], [15, 21], [16, 20], [19, 21], [18, 22], [15, 21.5], [12, 22]], tone('#3a2a20'))
  f.rect(8, 10, 15, 2, SUIT_BLACK)
  f.rect(10, 1, 11, 10, SUIT_BLACK)
  f.rect(10, 7, 11, 2, GOLDT)
  f.dot(13, 16, '#1a120c', true)
  f.dot(18, 16, g1).dot(19, 16, g1).dot(17, 15, g1).dot(18, 18, g3).dot(19, 17, g1).dot(20, 17, g3)
  f.line(20, 17, 21, 25, g2)
  return f
}

/** Melindrosa: cabelo chanel, tiara com pena, colar de pérolas e vestido de franjas douradas. */
function flapper(s: Suit): Figure {
  const hair = tone('#1d1820', 0.25, 0.4)
  const f = new Figure(31, 41)
  f.poly([[5, 41], [25, 41], [22, 24], [8, 24]], GOLDT)
  f.fill({ ...gemTone(s), flat: true }, (x, y) => y >= 31 && y <= 39 && (x % 2 === 0 || y < 33) && Math.abs(x - 15) <= 5 + (y - 24) * 0.22)
  f.ellipse(15, 15, 8, 8, hair)
  f.rect(7, 15, 17, 7, hair, true)
  f.ellipse(15, 17, 5, 5.8, SKIN)
  f.ellipse(15, 11.5, 6, 2.8, hair)
  f.rect(7, 10, 17, 2, GOLDT)
  f.ellipse(21, 10.5, 1.8, 1.8, gemTone(s))
  f.poly([[21, 9], [24, 1], [26, 2], [23, 9]], { base: mix(GEM[s], '#ffffff', 0.25), light: gemLight(s), dark: GEM[s] })
  f.poly([[12, 23], [18, 23], [15, 26]], SKIN)
  for (let k = -4; k <= 4; k++) f.dot(15 + k, 24 + Math.round((k * k) / 6), '#fbf4e4')
  f.dot(13, 17, '#1a120c', true).dot(13, 16, '#1a120c', true)
  f.dot(14, 21, '#c32b46').dot(15, 21, '#c32b46').dot(16, 21, '#c32b46')
  f.dot(11, 19, '#e79c90', true)
  return f
}

/** Trompetista: boina, colete e um trompete de ouro erguido para o lado. */
function trumpeter(s: Suit): Figure {
  const f = new Figure(31, 41)
  f.poly([[4, 41], [26, 41], [24, 25], [6, 25]], tone('#2b2430', 0.2, 0.4))
  f.poly([[9, 25], [21, 25], [20, 41], [10, 41]], gemTone(s))
  for (const yy of [29, 33, 37]) f.dot(15, yy, g1)
  f.ellipse(4, 31, 3, 5.5, tone('#2b2430', 0.2, 0.4))
  f.ellipse(14, 17, 6, 6.5, SKIN)
  f.ellipse(14, 10.5, 7.5, 3.2, tone('#3a3240', 0.25, 0.4))
  f.rect(6, 12, 16, 1, tone('#3a3240', 0.25, 0.4), true)
  f.rect(18, 19, 8, 3, GOLDT)
  f.poly([[25, 19], [29, 15], [30, 15], [30, 26], [29, 26], [25, 22]], GOLDT, true)
  f.rect(20, 16, 1, 3, GOLDT, true).rect(22, 16, 1, 3, GOLDT, true).rect(24, 16, 1, 3, GOLDT, true)
  f.ellipse(22, 24, 2.6, 2.2, SKIN)
  f.dot(11, 16, '#1a120c').dot(15, 16, '#1a120c')
  f.dot(17, 19, '#d06a6a').dot(17, 20, '#d06a6a')
  f.dot(28, 17, g0).dot(28, 18, g0)
  // Notas que saem da campana.
  f.dot(27, 6, g1).dot(27, 7, g1).dot(26, 8, g1).dot(28, 6, g1)
  return f
}

function court(g: PixelGrid, s: Suit, rank: Rank, x: number, y: number, w: number, h: number): void {
  g.rect(x, y, w, h, LACQUER)
  // Raios de holofote saindo do chão do palco.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = Math.atan2(j - (h + 6), i - (w - 1) / 2)
    if (Math.floor((a + Math.PI) * 9) % 2 === 0) g.set(x + i, y + j, mix(LACQUER, g4, 0.55))
  }
  const figure = rank === 13 ? magnate(s) : rank === 12 ? flapper(s) : trumpeter(s)
  figure.draw(g, x, y, OUT)
}

/**
 * Verso: laca preta, moldura em degraus e um sol déco com a pedra no centro.
 * A pedra e os filetes de dentro tomam a cor da mesa.
 */
function back(colors: BackColors, cardBase: (face: string, edge: string, shade: string) => PixelGrid): PixelGrid {
  const g = cardBase(LACQUER, g2, OUT)
  const { w, h } = g
  const cx = 25, cy = 35
  // Chevrons finos no campo.
  for (let y = 6; y < h - 6; y++) for (let x = 6; x < w - 6; x++) {
    if ((y + Math.abs(x - cx)) % 6 === 0) g.set(x, y, mix(LACQUER, g4, 0.6))
  }
  // Raios do sol, longos e curtos alternados.
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2
    const r1 = k % 2 === 0 ? 19 : 14
    g.line(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, k % 2 === 0 ? g2 : g3)
  }
  // Medalhão em losango escalonado com a pedra no meio.
  for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) {
    const d = Math.abs(i) + Math.abs(j)
    if (d > 7) continue
    g.set(cx + i, cy + j, d === 7 ? OUT : d >= 5 ? (j < 0 ? g1 : g3) : d === 4 ? OUT : d >= 2 ? (i + j < 0 ? mix(colors.line, '#ffffff', 0.45) : colors.line) : mix(colors.line, '#ffffff', 0.7))
  }
  g.frame(3, 3, w - 6, h - 6, g3)
  g.frame(5, 5, w - 10, h - 10, colors.line)
  for (const [x, y, sx, sy] of [[5, 5, 1, 1], [w - 6, 5, -1, 1], [5, h - 6, 1, -1], [w - 6, h - 6, -1, -1]] as const) {
    for (let k = 0; k <= 4; k++) { g.set(x + sx * k, y + sy * 2, g1); g.set(x + sx * 2, y + sy * k, g1) }
    g.set(x + sx * 2, y + sy * 2, g0)
  }
  return g
}

export const DOURADO: DeckArt = {
  skin: { name: 'Dourado', face: LACQUER, edge: g2, shade: OUT, web: g5, panel: LACQUER, dots: LACQUER, ink: INK },
  under,
  suit: (gr, s, size, x, y) => { suit(gr, s, size, x, y) },
  pip: (gr, s, x, y) => { pip(gr, s, x, y) },
  court,
  ace: (gr) => { ace(gr) },
  back,
}
