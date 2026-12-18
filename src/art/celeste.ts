import type { Rank, Suit } from '../game/types.ts'
import type { BackColors, DeckArt, Ink } from './deckArt.ts'
import { bigSuit, PIPS } from './glyphs.ts'
import { mix } from './logo.ts'
import type { PixelGrid } from './pixelGrid.ts'

/**
 * Baralho Celeste: papel azul-meia-noite com poeira de estrelas e filetes de
 * ouro. A corte é o céu: o Rei é o Sol coroado, a Dama é a Lua e o Valete é o
 * mensageiro do Cometa. Tudo é desenhado por código e é determinístico.
 */
const NIGHT = '#141535'
const GOLD = '#e0b85a'
const GOLD_L = '#fff0b4'
const GOLD_D = '#8f6a2c'
const DIM_GOLD = mix(NIGHT, GOLD, 0.5)
const OUTLINE = '#07071a'
const WHITE = '#ffffff'

const INK: Record<Suit, Ink> = {
  spades: { body: '#b4c6ff', light: '#eef2ff', dark: '#5b6cb8' },
  hearts: { body: '#ff5d7e', light: '#ffc6d2', dark: '#a8284c' },
  clubs: { body: '#43e0a0', light: '#c8ffe6', dark: '#1d8a5e' },
  diamonds: { body: '#ffcf45', light: '#fff3bd', dark: '#b4841a' },
}

/** Ruído determinístico em [0, 1) a partir de coordenadas inteiras. */
function hash(x: number, y: number, seed = 0): number {
  let n = Math.imul(x + 101, 374761393) ^ Math.imul(y + 37, 668265263) ^ Math.imul(seed + 7, 1274126177)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

const SUIT_SEED: Record<Suit, number> = { spades: 1, hearts: 2, clubs: 3, diamonds: 4 }

/** Brilho de quatro pontas: miolo claro e braços que esmaecem. */
function sparkle(put: (i: number, j: number, c: string) => void, cx: number, cy: number, arm: number, core: string, ray: string): void {
  for (let k = 1; k <= arm; k++) {
    const c = k === arm && arm > 1 ? mix(ray, NIGHT, 0.35) : ray
    put(cx - k, cy, c); put(cx + k, cy, c); put(cx, cy - k, c); put(cx, cy + k, c)
  }
  put(cx, cy, core)
}

/** Fundo da face: poeira de estrelas, filete dourado e cantoneiras. */
function under(g: PixelGrid, suit: Suit, rank: Rank, compact: boolean): void {
  const { w, h } = g
  const seed = SUIT_SEED[suit] * 31 + rank
  const blocked = (x: number, y: number) => compact
    ? (x < 26 && y < 24) || (x > 30 && y < 22)
    : (x < 25 && y < 15) || (x > 25 && y > 55)
  const dust = mix(NIGHT, '#8d95d8', 0.42)
  const bright = '#c9cff7'
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
    if (blocked(x, y)) continue
    const r = hash(x, y, seed)
    if (r < 0.006) g.set(x, y, bright)
    else if (r < 0.04) g.set(x, y, dust)
  }
  // Duas estrelinhas em cruz, em lugares diferentes a cada carta.
  for (let k = 0; k < 2; k++) {
    const x = 8 + Math.floor(hash(k, rank, seed) * (w - 16)), y = 16 + Math.floor(hash(rank, k, seed) * (h - 32))
    if (!blocked(x, y)) sparkle((i, j, c) => { g.set(i, j, c) }, x, y, 1, bright, dust)
  }
  // Filete dourado duplo: fio claro por fora e fio apagado por dentro.
  const line = mix(NIGHT, GOLD, 0.62)
  g.frame(2, 2, w - 4, h - 4, line)
  // Cantoneiras: arco com brilho nos cantos livres, pontinho nos do índice.
  const corner = (cx: number, cy: number, sx: number, sy: number) => {
    const put = (i: number, j: number, c: string) => { g.set(cx + i * sx, cy + j * sy, c) }
    put(1, 1, GOLD); put(2, 1, line); put(1, 2, line)
    put(3, 1, DIM_GOLD); put(1, 3, DIM_GOLD); put(2, 2, DIM_GOLD)
    sparkle(put, 4, 4, 1, GOLD_L, GOLD)
  }
  if (!compact) corner(w - 3, 2, -1, 1)
  corner(2, h - 3, 1, -1)
  if (compact) corner(w - 3, h - 3, -1, -1)
  for (const [x, y] of [[2, 2], [w - 3, h - 3]] as const) g.set(x, y, GOLD_L)
  if (compact) g.set(w - 3, 2, GOLD_L)
  // Losangos no meio de cada lado.
  const mids: [number, number][] = compact ? [[2, 40], [w - 3, 40], [25, h - 3]] : [[25, 2], [25, h - 3], [2, 35], [w - 3, 35]]
  for (const [x, y] of mids) {
    g.set(x, y, GOLD_L)
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) g.set(x + dx, y + dy, GOLD)
  }
}

/** Naipe grande: halo na cor do naipe, contorno de ouro, volume e brilho de estrela. */
function suit(g: PixelGrid, s: Suit, size: number, x: number, y: number, ink: Ink): void {
  const rows = bigSuit(s, size)
  const on = (i: number, j: number) => (rows[j]?.[i] ?? '.') !== '.'
  for (let j = -3; j < size + 3; j++) for (let i = -3; i < size + 3; i++) {
    if (on(i, j)) continue
    const near = (d: number) => on(i - d, j) || on(i + d, j) || on(i, j - d) || on(i, j + d) || on(i - d + 1, j - d + 1) || on(i + d - 1, j + d - 1)
    if (near(1)) g.set(x + i, y + j, mix(NIGHT, ink.body, 0.3))
    else if (near(2) && (i + j) % 2 === 0) g.set(x + i, y + j, mix(NIGHT, ink.body, 0.18))
  }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    if (!on(i, j)) continue
    const edge = !on(i - 1, j) || !on(i + 1, j) || !on(i, j - 1) || !on(i, j + 1)
    let c: string
    if (edge) {
      const lit = !on(i - 1, j) || !on(i, j - 1)
      c = lit ? GOLD_L : GOLD
      if (!lit && (!on(i + 1, j + 1) && j > size / 2)) c = GOLD_D
    } else {
      const code = rows[j]?.[i]
      const inner = !on(i - 2, j) || !on(i + 2, j) || !on(i, j - 2) || !on(i, j + 2)
      c = code === '+' ? ink.light : code === '-' ? ink.dark : ink.body
      if (inner && code !== '+') c = mix(c, ink.dark, 0.45)
    }
    g.set(x + i, y + j, c)
  }
  // Pó de estrela dentro do naipe.
  for (let j = 2; j < size - 2; j++) for (let i = 2; i < size - 2; i++) {
    if (on(i - 2, j) && on(i + 2, j) && on(i, j - 2) && on(i, j + 2) && hash(i, j, size) < 0.03) g.set(x + i, y + j, ink.light)
  }
  const half = (size - 1) / 2
  const sx = Math.round(half - 0.42 * half), sy = Math.round(half - 0.36 * half)
  const arm = Math.max(1, Math.round(size / 9))
  sparkle((i, j, c) => { if (on(i, j)) g.set(x + i, y + j, c) }, sx, sy, arm, WHITE, ink.light)
}

const PIP_SHINE: Record<Suit, readonly (readonly [number, number])[]> = {
  spades: [[2, 3], [3, 2]], hearts: [[1, 1], [1, 2]], clubs: [[2, 0], [1, 3]], diamonds: [[2, 2], [3, 1]],
}

function pip(g: PixelGrid, s: Suit, x: number, y: number, ink: Ink): void {
  const rows = PIPS[s]
  const halo = mix(NIGHT, ink.body, 0.22)
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) g.stamp(rows, x + dx, y + dy, { '#': halo })
  g.stamp(rows, x, y, { '#': ink.body })
  // Sombra no pé e brilho no alto: volume em 7 pixels.
  rows.forEach((row, j) => {
    for (let i = 0; i < 7; i++) if (row[i] === '#' && rows[j + 1]?.[i] !== '#') g.set(x + i, y + j, ink.dark)
  })
  const [a, b] = PIP_SHINE[s]
  if (a) g.set(x + a[0], y + a[1], WHITE)
  if (b) g.set(x + b[0], y + b[1], ink.light)
}

/* ------------------------------------------------------------------ corte */

type Put = (i: number, j: number, c: string) => void

/** Cores da figura por naipe: veste, céu, cabelo e detalhe. */
interface CourtInk { readonly robe: string; readonly robeL: string; readonly robeD: string; readonly sky: string; readonly skyLo: string; readonly star: string; readonly hair: string; readonly hairL: string }
const courtInk = (s: Suit): CourtInk => {
  const ink = INK[s]
  const hair: Record<Suit, readonly [string, string]> = {
    spades: ['#2c2f6e', '#5660a8'], hearts: ['#5a1a3a', '#9a3a62'], clubs: ['#163f3a', '#2f7464'], diamonds: ['#5a3412', '#9a6226'],
  }
  return {
    robe: mix(ink.body, s === 'diamonds' ? '#6a1c10' : '#1a1440', 0.38), robeL: mix(ink.body, WHITE, 0.12), robeD: mix(ink.dark, '#0c0a26', 0.45),
    sky: mix('#070820', ink.dark, 0.16), skyLo: mix('#0d0f30', ink.dark, 0.34), star: ink.light,
    hair: hair[s][0], hairL: hair[s][1],
  }
}

/** Constelações diferentes por naipe, nos cantos do céu. */
const CONSTELLATIONS: Record<Suit, readonly (readonly (readonly [number, number])[])[]> = {
  spades: [[[2, 2], [5, 5], [3, 9], [7, 12]], [[28, 3], [25, 7], [28, 11]]],
  hearts: [[[2, 9], [4, 4], [8, 2]], [[24, 2], [27, 5], [29, 2], [28, 10]]],
  clubs: [[[3, 3], [7, 3], [5, 7], [2, 11]], [[27, 2], [28, 7], [25, 11]]],
  diamonds: [[[2, 5], [6, 2], [8, 7]], [[29, 4], [25, 3], [27, 9], [29, 12]]],
}

function sky(put: Put, s: Suit, w: number, h: number, c: CourtInk, seed: number): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let col = mix(c.sky, c.skyLo, j / (h - 1))
    if (hash(i, j, seed) < 0.035) col = mix(col, c.star, 0.45)
    put(i, j, col)
  }
  const lineC = mix(c.sky, c.star, 0.28)
  for (const chain of CONSTELLATIONS[s]) {
    chain.slice(1).forEach((p, k) => {
      const a = chain[k] as readonly [number, number]
      linePut(put, a[0], a[1], p[0], p[1], lineC)
    })
    chain.forEach(([x, y], k) => { if (k === 1) sparkle(put, x, y, 1, WHITE, mix(c.star, c.sky, 0.3)); else put(x, y, c.star) })
  }
}

function linePut(put: Put, x0: number, y0: number, x1: number, y1: number, color: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
  for (let k = 0; k <= n; k++) put(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n), color)
}

/** Desenha um bloco de texto com paleta; '.' é transparente. */
function stampPut(put: Put, rows: readonly string[], x: number, y: number, pal: Readonly<Record<string, string>>): void {
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const col = pal[row[i] as string]; if (col) put(x + i, y + j, col) } })
}

/** Espelha a metade esquerda (com a coluna do meio) para formar a peça inteira. */
const sym = (rows: readonly string[]): string[] => rows.map((r) => r + [...r.slice(0, -1)].reverse().join(''))

/** Veste com ombros: trapézio sombreado, com contorno. */
function robe(put: Put, c: CourtInk, top: number, h: number, start: number, grow: number, cx = 15): void {
  for (let j = top; j < h; j++) {
    const half = Math.min(16, start + (j - top) * grow)
    for (let i = Math.ceil(cx - half); i <= Math.floor(cx + half); i++) {
      const d = Math.abs(i - cx)
      let col = c.robe
      if (d > half - 1 || j === top) col = OUTLINE
      else if (i < cx && d > half - 3) col = c.robeL
      else if (i > cx && d > half - 3) col = c.robeD
      else if ((i + j) % 7 === 0 && hash(i, j, 9) < 0.5) col = mix(c.robe, GOLD, 0.6)
      put(i, j, col)
    }
  }
}

const SUN_FACE = sym([
  '..ddd.',
  '......',
  '.wo...',
  '.oo...',
  '.....e',
  'cc...e',
  '..e...',
  '...eee',
])
const KING_CROWN = sym([
  'L...L',
  'g..gL',
  'g..gj',
  'gg.gg',
  'gjggg',
  'ddddd',
])

function king(put: Put, s: Suit, w: number, h: number, c: CourtInk): void {
  const ink = INK[s]
  const cx = 15, cy = 14
  // Coroa solar: oito raios longos de ouro e oito curtos na cor do naipe.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = i - cx, dy = j - cy, d = Math.hypot(dx, dy)
    if (d < 8.5) continue
    const a = Math.atan2(dy, dx), k = Math.cos(8 * a)
    const R = 9 + 6.5 * Math.max(0, k) ** 3 + 3 * Math.max(0, -k) ** 3
    if (d >= R) {
      if (d < R + 1 && d < 16) put(i, j, mix(c.sky, k > 0 ? GOLD : ink.body, 0.35))
      continue
    }
    const t = (d - 8.5) / 6.5
    put(i, j, k > 0 ? mix('#ff9a2a', GOLD_L, t) : mix(ink.dark, ink.light, t))
  }
  // Disco do sol, com borda escura e luz no alto à esquerda.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = i - cx, dy = j - cy, d = Math.hypot(dx, dy)
    if (d >= 8.5) continue
    let col = '#ffc94a'
    if (d > 7.6) col = '#c46a1c'
    else if (dx + dy < -6 && d > 4.5) col = '#ffeaa0'
    else if (dx + dy > 6 && d > 5) col = '#f0a33a'
    put(i, j, col)
  }
  robe(put, c, 23, h, 7, 0.55)
  // Gola de ouro em arco sob o rosto do sol.
  for (let j = 20; j < 27; j++) for (let i = 4; i < 27; i++) {
    const d = Math.hypot(i - cx, j - cy)
    if (d >= 8.5 && d < 10.5 && j >= 22) put(i, j, d < 9.5 ? GOLD_L : GOLD_D)
  }
  // Fecho central e arminho na barra.
  for (let j = 26; j < h - 1; j++) put(cx, j, j % 3 === 0 ? GOLD_L : GOLD)
  for (let i = 0; i < w; i++) {
    const half = Math.min(16, 7 + (h - 3 - 23) * 0.55)
    if (Math.abs(i - cx) < half - 0.5) { put(i, h - 3, '#eef0ff'); put(i, h - 2, '#eef0ff'); if (i % 4 === 1) put(i, h - 2, OUTLINE) }
  }
  stampPut(put, SUN_FACE, 10, 9, { d: '#9a4a12', w: '#fff7da', o: '#4a1e08', e: '#8a3a10', c: '#ff8a5a' })
  stampPut(put, KING_CROWN, 11, 0, { L: GOLD_L, g: GOLD, d: GOLD_D, j: ink.body })
  // Cetro com estrela, seguro pela luva de ouro.
  for (let j = 17; j < h - 3; j++) put(26, j, j % 2 ? GOLD : GOLD_D)
  sparkle(put, 26, 15, 2, WHITE, ink.light)
  put(25, 14, ink.body); put(27, 14, ink.body); put(25, 16, ink.body); put(27, 16, ink.body)
  stampPut(put, ['ooo.', 'oggo', 'ogLo', '.oo.'], 24, 28, { o: OUTLINE, g: GOLD, L: GOLD_L })
}

const QUEEN_FACE = sym([
  '.......',
  '.......',
  '..ooo..',
  '..we...',
  '.......',
  '..b....',
  '......n',
  '.......',
  '.....ll',
  '.......',
])
const QUEEN_TIARA = sym([
  'm.....',
  'mm....',
  '.mm...',
  '..mm.L',
  '...mmm',
  'GgGgGg',
])

function queen(put: Put, s: Suit, w: number, h: number, c: CourtInk): void {
  const ink = INK[s]
  const cx = 15
  // Lua crescente enorme atrás da rainha.
  const moon = '#e8ebff', moonD = '#a8afe0'
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = Math.hypot(i - 12, j - 16), b = Math.hypot(i - 18, j - 12)
    if (a < 13.5 && b >= 12) put(i, j, a > 12.6 || b < 13 ? moonD : hash(i, j, 5) < 0.08 ? moonD : moon)
    else if (a < 14.6 && b >= 11 && a >= 13.5) put(i, j, mix(c.sky, moon, 0.3))
  }
  // Cabelo longo por trás.
  for (let j = 4; j < 32; j++) for (let i = 5; i < 26; i++) {
    const top = Math.hypot((i - cx) / 8, (j - 12) / 8.5) < 1
    const side = j >= 12 && Math.abs(i - cx) <= 8.5 - Math.max(0, j - 27) * 0.9
    if (!top && !side) continue
    const edge = Math.abs(i - cx) > 7.5 || (j < 12 && Math.hypot((i - cx) / 8, (j - 12) / 8.5) > 0.88)
    put(i, j, edge ? OUTLINE : (i * 3 + j) % 5 === 0 ? c.hairL : c.hair)
  }
  robe(put, c, 20, h, 6, 0.6)
  // Decote em V com pele e colar de crescente.
  const skin = '#efe3f4', skinD = '#bba9d6'
  for (let j = 20; j < 25; j++) for (let i = cx - 4; i <= cx + 4; i++) if (Math.abs(i - cx) <= 4 - (j - 20)) put(i, j, Math.abs(i - cx) === 4 - (j - 20) ? skinD : skin)
  for (let j = 15; j < 21; j++) for (let i = cx - 1; i <= cx + 1; i++) put(i, j, i === cx + 1 ? skinD : skin)
  for (const [i, j] of [[11, 20], [12, 21], [13, 22], [14, 23], [15, 23], [16, 23], [17, 22], [18, 21], [19, 20]] as const) put(i, j, GOLD)
  put(cx, 24, moon); put(cx - 1, 24, moon); put(cx - 1, 25, moonD)
  // Rosto oval.
  for (let j = 5; j < 18; j++) for (let i = 9; i < 22; i++) {
    const d = Math.hypot((i - cx) / 4.6, (j - 11) / 5.6)
    if (d >= 1) continue
    put(i, j, d > 0.82 && i > cx ? skinD : skin)
  }
  // Franja repartida no meio.
  for (let j = 4; j < 9; j++) for (let i = 9; i < 22; i++) {
    const d = Math.abs(i - cx)
    if (Math.hypot((i - cx) / 5, (j - 10) / 6) < 1 && j < 6 + d * 0.5 && d > 0) put(i, j, d % 3 === 0 ? c.hairL : c.hair)
  }
  // Mechas que caem à frente dos ombros.
  for (let j = 14; j < 31; j++) for (const side of [-1, 1]) {
    const x0 = cx + side * (6 + Math.floor(Math.max(0, j - 18) / 5))
    put(x0, j, c.hair); put(x0 + side, j, (j % 3 === 0) ? c.hairL : c.hair); put(x0 + 2 * side, j, OUTLINE)
  }
  stampPut(put, QUEEN_FACE, 9, 6, { o: '#2a1840', w: WHITE, e: ink.dark, b: mix(skin, ink.body, 0.35), n: skinD, l: mix(ink.body, '#c0305a', 0.5) })
  stampPut(put, QUEEN_TIARA, 10, 0, { m: moon, L: GOLD_L, G: GOLD_L, g: GOLD })
  // Estrela nas mãos.
  sparkle(put, cx, 31, 3, WHITE, ink.light)
  for (const [i, j] of [[cx - 1, 30], [cx + 1, 30], [cx - 1, 32], [cx + 1, 32]] as const) put(i, j, mix(ink.light, GOLD, 0.4))
  stampPut(put, ['ssS', '.sS'], cx - 5, 32, { s: skin, S: skinD })
  stampPut(put, ['Sss', 'Ss.'], cx + 3, 32, { s: skin, S: skinD })
}

const JACK_FACE = sym([
  '.......',
  '..dd...',
  '..we...',
  '.......',
  '.b....n',
  '.......',
  '.....mm',
])
const WING = ['....ww', '..wwwW', '.wwwWW', 'wwwWW.', '.wWW..']

function jack(put: Put, s: Suit, w: number, h: number, c: CourtInk): void {
  const ink = INK[s]
  const cx = 15
  // Cometa cruzando o alto do céu: cabeça à direita, cauda larga para a esquerda.
  const hx = 26, hy = 4
  const ux = -hx / Math.hypot(hx, hy - 1), uy = -(hy - 1) / Math.hypot(hx, hy - 1)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = i - hx, dy = j - hy
    const t = dx * ux + dy * uy, p = Math.abs(dx * uy - dy * ux)
    const width = 0.8 + t * 0.17
    if (t < 0 || t > 30 || p > width) continue
    const f = t / 30, core = p < width * 0.35
    put(i, j, mix(core ? mix(WHITE, ink.light, f * 2) : ink.body, c.sky, Math.min(0.85, f * 0.8 + (core ? 0 : 0.25))))
  }
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
    const d = Math.hypot(i, j)
    if (d < 2.6) put(hx + i, hy + j, d < 1.2 ? WHITE : d < 2 ? ink.light : mix(ink.body, c.sky, 0.3))
  }
  sparkle(put, hx, hy, 3, WHITE, ink.light)
  // A figura fica três pixels abaixo, para o cometa passar por cima do chapéu.
  const fig: Put = (i, j, col) => { put(i, j + 3, col) }
  // Capa atrás e túnica.
  robe(fig, { ...c, robe: c.robeD, robeL: c.robe, robeD: mix(c.robeD, OUTLINE, 0.4) }, 20, h - 3, 9, 0.45)
  robe(fig, c, 21, h - 3, 5, 0.3)
  // Cinto com fivela de estrela.
  for (let i = 9; i <= 21; i++) { fig(i, 32, GOLD); fig(i, 33, GOLD_D) }
  sparkle(fig, cx, 32, 1, GOLD_L, GOLD)
  // Gola e bolsa de mensageiro com o selo.
  for (let i = 11; i <= 19; i++) fig(i, 21, GOLD)
  linePut(fig, 10, 22, 20, 31, mix(GOLD_D, OUTLINE, 0.2))
  stampPut(fig, ['oooooo', 'owwwwo', 'owwrwo', 'oooooo'], 18, 32, { o: OUTLINE, w: '#efe6c8', r: ink.dark })
  // Pescoço e rosto.
  const skin = '#f2c9a0', skinD = '#c98d64'
  for (let j = 17; j < 21; j++) for (let i = cx - 1; i <= cx + 1; i++) fig(i, j, i === cx + 1 ? skinD : skin)
  for (let j = 6; j < 19; j++) for (let i = 9; i < 22; i++) {
    const d = Math.hypot((i - cx) / 4.5, (j - 12.5) / 5.2)
    if (d < 1) fig(i, j, d > 0.8 && i > cx ? skinD : skin)
  }
  // Cabelo curto ao lado das orelhas.
  for (let j = 8; j < 14; j++) for (const i of [10, 20]) { fig(i, j, '#c98a3a'); fig(i + (i < cx ? -1 : 1), j, OUTLINE) }
  // Chapéu alado com estrela.
  for (let j = 2; j < 9; j++) for (let i = 8; i < 23; i++) {
    const d = Math.hypot((i - cx) / 6, (j - 8) / 6)
    if (d < 1) fig(i, j, d > 0.86 ? OUTLINE : i < cx - 2 ? c.robeL : c.robe)
  }
  for (let i = 8; i <= 22; i++) { fig(i, 8, GOLD); fig(i, 9, GOLD_D) }
  sparkle(fig, cx, 5, 1, GOLD_L, GOLD)
  stampPut(fig, WING, 3, 3, { w: '#f4f6ff', W: '#a9b2de' })
  stampPut(fig, JACK_FACE, 9, 10, { d: '#7a4a1a', w: WHITE, e: '#20183a', b: '#f09a86', n: skinD, m: '#a8503a' })
  // Cajado com estrela, à esquerda.
  for (let j = 14; j < h - 4; j++) fig(4, j, j % 2 ? GOLD : GOLD_D)
  sparkle(fig, 4, 12, 2, WHITE, ink.light)
  stampPut(fig, ['oooo', 'osso', '.oo.'], 3, 27, { o: OUTLINE, s: skin })
}

function court(g: PixelGrid, s: Suit, rank: Rank, x: number, y: number, w: number, h: number): void {
  const put: Put = (i, j, col) => { if (i >= 0 && j >= 0 && i < w && j < h) g.set(x + i, y + j, col) }
  const c = courtInk(s)
  sky(put, s, w, h, c, SUIT_SEED[s] * 13 + rank)
  if (rank === 13) king(put, s, w, h, c)
  else if (rank === 12) queen(put, s, w, h, c)
  else jack(put, s, w, h, c)
  // Filete dourado interno.
  for (let i = 0; i < w; i++) { put(i, 0, mix(c.sky, GOLD, 0.35)); put(i, h - 1, mix(c.sky, GOLD, 0.35)) }
}

/** Ás: rosa dos ventos de ouro com anel pontilhado atrás do naipe. */
function ace(g: PixelGrid, s: Suit, ink: Ink): void {
  const cx = 25, cy = 35
  for (let j = 12; j < 59; j++) for (let i = 3; i < 48; i++) {
    const d = Math.hypot(i - cx, j - cy)
    if (Math.abs(d - 18) < 0.55) g.set(i, j, Math.round(Math.atan2(j - cy, i - cx) * 18) % 2 ? GOLD : mix(NIGHT, ink.body, 0.6))
    if (Math.abs(d - 20.5) < 0.5 && hash(i, j, SUIT_SEED[s]) < 0.5) g.set(i, j, mix(NIGHT, GOLD, 0.35))
  }
  // Pontas da rosa: cada uma com metade clara e metade escura.
  const point = (ang: number, len: number, wide: number) => {
    const ux = Math.cos(ang), uy = Math.sin(ang)
    for (let j = -len; j <= len; j++) for (let i = -len; i <= len; i++) {
      const t = i * ux + j * uy, p = i * -uy + j * ux
      if (t < 0 || t > len) continue
      const lim = wide * (1 - t / len) ** 0.8
      if (Math.abs(p) > lim) continue
      g.set(cx + i, cy + j, Math.abs(p) > lim - 0.9 ? GOLD_D : p < 0 ? GOLD_L : GOLD)
    }
  }
  for (let k = 0; k < 4; k++) point(Math.PI / 4 + (k * Math.PI) / 2, 20, 5)
  for (let k = 0; k < 4; k++) point((k * Math.PI) / 2, 22, 6)
  sparkle((i, j, c) => { g.set(i, j, c) }, cx, cy - 22, 1, WHITE, GOLD_L)
}

/* ------------------------------------------------------------------ verso */

function back(colors: BackColors, base: (face: string, edge: string, shade: string) => PixelGrid): PixelGrid {
  const g = base(colors.base, colors.edge, colors.deep)
  const { w, h } = g
  const cx = (w - 1) / 2, cy = (h - 1) / 2
  const gold = mix(GOLD, colors.edge, 0.15)
  const soft = mix(colors.base, colors.line, 0.45)
  // Céu estrelado simétrico por meia-volta.
  for (let j = 4; j <= cy; j++) for (let i = 4; i < w - 4; i++) {
    const r = hash(i, j, 77)
    const col = r < 0.01 ? colors.edge : r < 0.05 ? soft : null
    if (col) { g.set(i, j, col); g.set(w - 1 - i, h - 1 - j, col) }
  }
  g.frame(3, 3, w - 6, h - 6, colors.line)
  g.frame(5, 5, w - 10, h - 10, mix(colors.base, colors.line, 0.4))
  for (const [x, y] of [[3, 3], [w - 4, 3], [3, h - 4], [w - 4, h - 4]] as const) sparkle((i, j, c) => { g.set(i, j, c) }, x, y, 1, GOLD_L, gold)
  // Astrolábio: faixa do zodíaco com marcas de ouro, anéis e rete.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = i - cx, dy = j - cy, d = Math.hypot(dx, dy)
    const a = Math.atan2(dy, dx)
    if (d > 20.6) continue
    if (d > 19.6) g.set(i, j, colors.edge)
    else if (d > 16) {
      const tick = Math.abs(Math.sin(a * 6)) < 0.1
      g.set(i, j, tick ? gold : d > 18.8 || d < 16.8 ? colors.line : colors.deep)
      if (!tick && Math.abs(Math.sin(a * 12)) < 0.09 && d > 17.5 && d < 18.5) g.set(i, j, mix(colors.deep, colors.edge, 0.6))
    } else if (d > 15.2) g.set(i, j, colors.line)
    else {
      const ring = Math.abs(d - 10) < 0.5 && Math.round(a * 16) % 2 === 0
      const spoke = d > 6.5 && Math.abs(Math.sin(a * 4)) < 0.06
      const col = ring ? colors.line : spoke ? mix(colors.base, colors.line, 0.6) : mix(colors.base, colors.deep, 0.5)
      g.set(i, j, col)
    }
  }
  // Sol no centro.
  for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) {
    const d = Math.hypot(i, j), a = Math.atan2(j, i), k = Math.cos(8 * a)
    const R = 4 + 2.8 * Math.max(0, k) ** 4
    if (d < 3.6) g.set(cx + i, cy + j, d > 2.8 ? GOLD_D : i + j < -1 ? GOLD_L : gold)
    else if (d < R) g.set(cx + i, cy + j, gold)
  }
  // Luas crescentes acima e abaixo, em meia-volta.
  const moon = mix(colors.edge, WHITE, 0.5)
  for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
    const a = Math.hypot(i, j), b = Math.hypot(i - 2, j - 1.5)
    if (a < 4.6 && b >= 3.8) {
      const col = a > 3.8 ? colors.edge : moon
      g.set(cx + i, 10 + j, col)
      g.set(w - 1 - (cx + i), h - 1 - (10 + j), col)
    }
  }
  for (const [x, y] of [[cx - 13, 10], [cx + 12, 11]] as const) {
    sparkle((i, j, c) => { g.set(i, j, c); g.set(w - 1 - i, h - 1 - j, c) }, x, y, 1, WHITE, gold)
  }
  return g
}

export const CELESTE: DeckArt = {
  skin: {
    name: 'Celeste', face: NIGHT, edge: GOLD, shade: '#0a0b22', web: '#0a0b22', panel: '#0d0e2c', dots: '#0d0e2c',
    ink: INK,
  },
  under,
  suit,
  pip,
  court,
  ace,
  back,
}
