import type { Rank, Suit } from '../game/types.ts'
import type { BackColors, DeckArt, Ink } from './deckArt.ts'
import { REAL_COURT, realCourt } from './realCourt.ts'
import { bigSuit, PIPS } from './glyphs.ts'
import { mix } from './logo.ts'
import { drawWeb, type PixelGrid } from './pixelGrid.ts'

/**
 * Baralho Real: a corte do Rei Amaldiçoado. Pergaminho marfim, tinta de duas
 * cores como num baralho de sempre (violeta-noite e carmim), filete roxo com
 * quinas de ouro e teias finas nos cantos. Os naipes grandes são aranhas: oito
 * patas e olhos acesos. A corte é de aranhas nobres: escudeiro, dama e rei.
 */
const PAPER = '#f3ead6'
const PAPER_EDGE = '#fffaf0'
const PAPER_SHADE = '#d9caa8'
const OUT = '#170d22'
const PURPLE = '#4a1f6b'
const SILK = '#e3d6b8'
/** Ouro da coroa, do mais claro ao mais escuro. */
const G = ['#fff0b0', '#f2c14e', '#c98a1c', '#7a4a10'] as const
const EYE = '#ff4f6d'

const NIGHT: Ink = { body: '#2c1d4a', light: '#5d4590', dark: '#170d22' }
const CRIMSON: Ink = { body: '#b3243f', light: '#e3607a', dark: '#6e1026' }
const INK: Record<Suit, Ink> = { spades: NIGHT, clubs: NIGHT, hearts: CRIMSON, diamonds: CRIMSON }

/** Linha grossa com contorno: primeiro o escuro em volta, depois o miolo. */
function strand(g: PixelGrid, pts: readonly (readonly [number, number])[], core: string, edge = OUT): void {
  const walk = (fn: (x: number, y: number) => void) => {
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, y0] = pts[k] as readonly [number, number], [x1, y1] = pts[k + 1] as readonly [number, number]
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
      for (let t = 0; t <= n; t++) fn(Math.round(x0 + ((x1 - x0) * t) / n), Math.round(y0 + ((y1 - y0) * t) / n))
    }
  }
  walk((x, y) => { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.set(x + dx, y + dy, edge) })
  walk((x, y) => { g.set(x, y, core) })
}

/** Oito patas saindo de (cx, cy) em leque: as da frente sobem, as de trás descem; `r` é o alcance. */
function legs(g: PixelGrid, cx: number, cy: number, r: number, color: string, knee: string): void {
  // Ângulo da coxa (graus acima da horizontal) e quanto a canela cai até o pé.
  const spread = [[62, 0.5], [30, 0.55], [6, 0.5], [-22, 0.4]] as const
  for (const side of [-1, 1]) spread.forEach(([deg, fall], k) => {
    const a = (deg * Math.PI) / 180
    const hip: [number, number] = [cx + side * r * 0.2, cy - r * 0.12 + k * r * 0.1]
    const thigh = r * (k === 0 || k === 3 ? 0.55 : 0.62)
    const kn: [number, number] = [hip[0] + side * Math.cos(a) * thigh, hip[1] - Math.sin(a) * thigh]
    const foot: [number, number] = [kn[0] + side * r * 0.22, kn[1] + r * fall + (k === 0 ? -r * 0.05 : 0)]
    strand(g, [hip, kn, foot], color)
    g.set(Math.round(kn[0]), Math.round(kn[1]), knee)
  })
}

/** Naipe com volume e contorno, em (x, y). */
function solid(g: PixelGrid, s: Suit, size: number, x: number, y: number, ink: Ink): void {
  const rows = bigSuit(s, size)
  const on = (i: number, j: number) => (rows[j]?.[i] ?? '.') !== '.'
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    if (!on(i, j)) continue
    const edge = !on(i - 1, j) || !on(i + 1, j) || !on(i, j - 1) || !on(i, j + 1)
    const c = rows[j]?.[i]
    g.set(x + i, y + j, edge ? OUT : c === '+' ? ink.light : c === '-' ? ink.dark : ink.body)
  }
  // Brilho de verniz no alto à esquerda.
  const hx = x + Math.round(size * 0.3), hy = y + Math.round(size * (s === 'spades' ? 0.38 : 0.24))
  if (on(hx - x, hy - y) && on(hx - x + 1, hy - y + 1)) { g.set(hx, hy, '#ffffff'); g.set(hx + 1, hy, ink.light); g.set(hx, hy + 1, ink.light) }
}

/** Naipe grande vivo: patas atrás, o naipe por cima e dois olhos acesos. */
function suit(g: PixelGrid, s: Suit, size: number, x: number, y: number, ink: Ink): void {
  const cx = x + (size - 1) / 2, cy = y + size * 0.5
  legs(g, cx, cy, size * 0.78, ink.body, ink.light)
  solid(g, s, size, x, y, ink)
  const ey = y + Math.round(size * (s === 'spades' ? 0.55 : s === 'hearts' ? 0.42 : 0.5))
  const gap = Math.max(2, Math.round(size * 0.12))
  for (const side of [-1, 1]) {
    const ex = Math.round(cx + side * gap) - (side < 0 ? 1 : 0)
    g.rect(ex - 1, ey - 1, 4, 3, OUT)
    g.rect(ex, ey, 2, 1, EYE)
    g.set(side < 0 ? ex + 1 : ex, ey, '#ffd1d9')
    // Sobrancelha de rei bravo, puxada para o meio.
    g.set(ex + (side < 0 ? 2 : -1), ey - 2, OUT)
  }
}

function pip(g: PixelGrid, s: Suit, x: number, y: number, ink: Ink): void {
  const rows = PIPS[s]
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== '#') continue
      const below = (rows[j + 1]?.[i] ?? '.') === '#'
      const right = (row[i + 1] ?? '.') === '#'
      g.set(x + i, y + j, !below || !right ? ink.dark : j < 2 && i < 4 ? ink.light : ink.body)
    }
  })
  const [hx, hy] = s === 'spades' ? [2, 3] : s === 'hearts' ? [1, 1] : s === 'clubs' ? [2, 1] : [3, 2]
  g.set(x + hx, y + hy, '#ffffff')
}

/** Quarto de teia num canto, abrindo para dentro da carta. */
function cornerWeb(g: PixelGrid, cx: number, cy: number, sx: number, sy: number, r: number): void {
  for (let k = 0; k <= 3; k++) {
    const a = (k / 3) * (Math.PI / 2)
    g.line(cx, cy, cx + sx * Math.cos(a) * r, cy + sy * Math.sin(a) * r, SILK)
  }
  for (const ring of [r * 0.45, r * 0.8]) {
    for (let k = 0; k < 3; k++) {
      const a0 = (k / 3) * (Math.PI / 2), a1 = ((k + 1) / 3) * (Math.PI / 2)
      g.line(cx + sx * Math.cos(a0) * ring, cy + sy * Math.sin(a0) * ring, cx + sx * Math.cos(a1) * ring * 0.92, cy + sy * Math.sin(a1) * ring * 0.92, SILK)
    }
  }
}

function under(g: PixelGrid, _s: Suit, rank: Rank, compact: boolean): void {
  const { w, h } = g
  // Filete roxo com quinas de ouro.
  g.frame(2, 2, w - 4, h - 4, PURPLE)
  for (const [x, y] of [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]] as const) {
    g.rect(x - 1, y - 1, 3, 3, G[2])
    g.set(x, y, G[0])
  }
  for (const [x, y] of [[(w - 1) / 2, 2], [(w - 1) / 2, h - 3]] as const) { g.rect(x - 1, y, 3, 1, G[1]); g.set(x, y, G[0]) }
  if (compact) { cornerWeb(g, w - 4, h - 4, -1, -1, 12); return }
  if (rank >= 11) return
  cornerWeb(g, w - 4, 3, -1, 1, 10)
  cornerWeb(g, 3, h - 4, 1, -1, 10)
}

/** Coroa de cinco pontas com rubis, centrada em cx, base em `base`. */
function crown(g: PixelGrid, cx: number, base: number, wide: number): void {
  const half = Math.floor(wide / 2)
  g.rect(cx - half - 1, base - 3, wide + 2, 4, OUT)
  g.rect(cx - half, base - 2, wide, 2, G[2])
  g.rect(cx - half, base - 2, wide, 1, G[1])
  const tips = [-half, -Math.round(half / 2), 0, Math.round(half / 2), half]
  tips.forEach((dx, k) => {
    const tall = k === 2 ? 4 : k % 2 === 0 ? 3 : 2
    g.rect(cx + dx - 1, base - 3 - tall, 3, tall + 1, OUT)
    g.rect(cx + dx, base - 2 - tall, 1, tall, k === 2 ? G[0] : G[1])
    g.set(cx + dx, base - 3 - tall, G[0])
  })
  for (const dx of [-Math.round(half / 2), Math.round(half / 2)]) g.set(cx + dx, base - 1, EYE)
  g.set(cx, base - 1, '#ffd1d9')
}

/** Ás: teia de seda atrás e a coroa do rei sobre a aranha-naipe. */
function ace(g: PixelGrid): void {
  drawWeb(g, 25, 36, [8, 14, 20], 8, SILK, 1.1, 1.1)
  crown(g, 25, 21, 13)
}

function court(g: PixelGrid, s: Suit, rank: Rank, x: number, y: number): void {
  realCourt(g, s, rank, x, y, INK[s].body)
}

/**
 * Verso: veludo roxo com teia de ouro, filete na cor da mesa e o coração
 * coroado do Rei no centro, com as oito patas.
 */
function back(colors: BackColors, cardBase: (face: string, edge: string, shade: string) => PixelGrid): PixelGrid {
  const base = '#2a1240'
  const g = cardBase(base, G[2], '#12071f')
  const { w, h } = g
  for (let y = 5; y < h - 5; y++) for (let x = 5; x < w - 5; x++) {
    if ((x + y) % 4 === 0 && (x - y) % 4 === 0) g.set(x, y, '#3a1a58')
  }
  drawWeb(g, 25, 36, [6, 12, 18, 24], 12, mix(G[3], base, 0.15), 1.25, 1.3)
  g.frame(3, 3, w - 6, h - 6, G[2])
  g.frame(5, 5, w - 10, h - 10, colors.line)
  for (const [x, y] of [[3, 3], [w - 4, 3], [3, h - 4], [w - 4, h - 4]] as const) { g.rect(x - 1, y - 1, 3, 3, G[1]); g.set(x, y, G[0]) }
  // Fio de seda do alto até o rei.
  g.rect(25, 5, 1, 22, mix(G[0], base, 0.25))
  const heart: Ink = { body: '#7b3f8f', light: '#d79bea', dark: '#4a1f6b' }
  suit(g, 'hearts', 19, 16, 28, heart)
  crown(g, 25, 28, 11)
  return g
}

export const REAL: DeckArt = {
  skin: { name: 'Real', face: PAPER, edge: PAPER_EDGE, shade: PAPER_SHADE, web: SILK, panel: PAPER, dots: PAPER_SHADE, ink: INK },
  under,
  suit,
  pip,
  court,
  courtBox: REAL_COURT,
  ace: (gr) => { ace(gr) },
  back,
}
