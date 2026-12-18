import type { Rank, Suit } from '../game/types.ts'
import type { BackColors, DeckArt, Ink } from './deckArt.ts'
import { bigSuit, PIPS } from './glyphs.ts'
import { mix } from './logo.ts'
import type { PixelGrid } from './pixelGrid.ts'

/**
 * Baralho Floresta: papel creme de herbário, ramos prensados nas bordas,
 * naipes feitos de folha (com nervuras) e uma corte do bosque encantado:
 * cervo-rei, fada-cogumelo com asas de mariposa e raposa escudeira.
 * As figuras são a metade esquerda, encostada no eixo (coluna 15).
 */

const PAPER = { face: '#eee5c6', edge: '#fbf6e1', shade: '#c9ba8e' }

/** Tintas: anil de campânula, framboesa, musgo e âmbar. */
const INK: Record<Suit, Ink> = {
  spades: { body: '#283266', light: '#5d6cb0', dark: '#151a3c' },
  hearts: { body: '#b3203a', light: '#e85a6e', dark: '#6c1020' },
  clubs: { body: '#2b6a2b', light: '#62a552', dark: '#163c16' },
  diamonds: { body: '#b8620a', light: '#eea53c', dark: '#6e3a04' },
}

/** Ramos prensados no papel. */
const STEM = '#7c6c44'
const LEAF = '#86a05c'
const LEAF_DARK = '#5e7a3e'
const LEAF_LIGHT = '#b2c486'
const SPECK = mix(PAPER.face, PAPER.shade, 0.32)

/** Ruído determinístico a partir das coordenadas. */
const hash = (x: number, y: number): number => {
  let h = Math.imul(x + 7, 374761393) + Math.imul(y + 13, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

type Put = (x: number, y: number, color: string) => void

/** Galho que cresce de (x, y) na direção (dx, dy), com folhas alternadas e frutinhas na ponta. */
function branch(put: Put, x: number, y: number, dx: number, dy: number, length: number, berry: Ink, side: 1 | -1): void {
  const px = -dy * side, py = dx * side
  let tx = x, ty = y
  for (let t = 0; t < length; t++) {
    const wob = Math.sin(t * 0.42) > 0.35 ? 1 : 0
    tx = x + dx * t + px * wob
    ty = y + dy * t + py * wob
    put(tx, ty, STEM)
    if (t > 2 && t % 5 === 2 && t < length - 3) {
      // Folha para dentro inteira; para fora, só um broto, para não encostar na borda.
      const s = Math.floor(t / 5) % 2 === 0 ? 1 : -1
      const at = (u: number, v: number, c: string) => put(tx + dx * u + px * v * s, ty + dy * u + py * v * s, c)
      at(0, 1, LEAF_DARK)
      at(1, 1, LEAF)
      if (s > 0) {
        at(1, 2, LEAF)
        at(2, 2, LEAF_LIGHT)
        at(2, 3, LEAF)
      }
    }
  }
  // Gavinha enrolada e três frutinhas na tinta do naipe.
  const at = (u: number, v: number, c: string) => put(tx + dx * u + px * v, ty + dy * u + py * v, c)
  at(1, 0, STEM)
  at(2, -1, STEM)
  at(2, -2, STEM)
  at(1, -3, STEM)
  at(0, -2, STEM)
  at(1, 1, berry.body)
  at(2, 1, berry.body)
  at(2, 2, berry.dark)
  at(1, 2, berry.body)
  at(1, 1, berry.light)
}

const MUSHROOM = ['.mmm.', 'mmdmm', 'MMMMM', '.ss..', '.sS..']

/** Fundo da face: papel com fibras, sombra nas bordas e ramos nos cantos livres. */
function under(g: PixelGrid, suit: Suit, compact: boolean): void {
  const { w, h } = g
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const d = Math.min(x - 1, y - 1, w - 3 - x, h - 3 - y)
    if (d < 2) g.set(x, y, mix(PAPER.face, PAPER.shade, d === 0 ? 0.3 : 0.14))
    else if (hash(x, y) % 31 === 0) g.set(x, y, SPECK)
  }
  const ink = INK[suit]
  const cap = { m: mix(ink.body, '#b8432f', 0.35), M: mix(ink.dark, '#7a2a1c', 0.3), d: PAPER.edge, s: '#e2d6b4', S: '#bfae84' }
  const corner = (put: Put, top: number) => {
    branch(put, 4, h - 5, 0, -1, h - 5 - top, ink, 1)
    branch(put, 5, h - 4, 1, 0, compact ? 17 : 19, ink, -1)
    // Cogumelo no canto.
    MUSHROOM.forEach((row, j) => [...row].forEach((c, i) => { const color = cap[c as keyof typeof cap]; if (color) put(7 + i, h - 10 + j, color) }))
  }
  if (compact) {
    corner((x, y, c) => g.set(x, y, c), 25)
    corner((x, y, c) => g.set(w - 2 - x, y, c), 25)
    return
  }
  corner((x, y, c) => g.set(x, y, c), 19)
  corner((x, y, c) => g.set(w - 2 - x, h - 1 - y, c), 19)
}

/** Naipe de folha: contorno escuro, nervura central e nervuras laterais, com um broto no pé. */
function leafSuit(g: PixelGrid, suit: Suit, size: number, x: number, y: number, ink: Ink): void {
  const rows = bigSuit(suit, size)
  const on = (i: number, j: number) => (rows[j]?.[i] ?? '.') !== '.'
  const half = (size - 1) / 2
  // Broto: sai do pé do naipe, à direita.
  const last = rows[size - 1] ?? ''
  const foot = last.lastIndexOf('#') >= 0 ? last.length - 1 - [...last].reverse().findIndex((c) => c !== '.') : half
  const fx = x + foot, fy = y + size - 1
  for (const [i, j, c] of [
    [1, 0, STEM], [2, -1, STEM], [3, -2, STEM], [3, -3, STEM], [2, -4, STEM], [4, -1, LEAF_DARK], [5, -1, LEAF], [5, -2, LEAF], [6, -2, LEAF_LIGHT], [4, -2, LEAF],
  ] as const) g.set(fx + i, fy + j, c)
  const period = Math.max(3, Math.round(size / 6))
  const vein = mix(ink.body, ink.light, 0.8)
  const veinDark = mix(ink.body, ink.light, 0.45)
  // Trevo: nervuras do centro para cada lóbulo.
  const lobes: readonly (readonly [number, number])[] = [[0, -0.55], [-0.6, 0.15], [0.6, 0.15]]
  const nearLobeVein = (u: number, v: number) => lobes.some(([lx, ly]) => {
    const jx = 0, jy = 0.05
    const t = ((u - jx) * (lx - jx) + (v - jy) * (ly - jy)) / ((lx - jx) ** 2 + (ly - jy) ** 2)
    if (t < 0.3 || t > 1.25) return false
    return Math.hypot(u - jx - t * (lx - jx), v - jy - t * (ly - jy)) * half < 0.7
  })
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const c = rows[j]?.[i] ?? '.'
    if (c === '.') continue
    const edge = !on(i - 1, j) || !on(i + 1, j) || !on(i, j - 1) || !on(i, j + 1)
    let color = c === '+' ? mix(ink.body, ink.light, 0.42) : c === '-' ? mix(ink.body, ink.dark, 0.55) : ink.body
    if (edge) color = ink.dark
    else {
      const u = (i - half) / half, v = (j - half) / half
      const dx = Math.abs(i - half)
      let isVein: boolean
      if (suit === 'clubs') isVein = nearLobeVein(u, v) || (dx < 0.5 && v > 0.3)
      else {
        const top = suit === 'hearts' ? -0.55 : -0.9
        isVein = (dx < 0.5 && v > top) || (dx > 1 && dx < half * 0.8 && (j + Math.round(dx * 0.8)) % period === 0 && v < (suit === 'spades' ? 0.3 : 0.9))
      }
      if (isVein) color = c === '-' ? veinDark : vein
    }
    g.set(x + i, y + j, color)
  }
}

function pip(g: PixelGrid, suit: Suit, x: number, y: number, ink: Ink): void {
  const rows = PIPS[suit]
  g.stamp(rows, x + 1, y + 1, { '#': mix(PAPER.face, ink.dark, 0.24) })
  g.stamp(rows, x, y, { '#': ink.body })
  // Nervura: um fio claro no meio da folhinha.
  const from = suit === 'clubs' ? 3 : 2, to = suit === 'clubs' ? 5 : 4
  for (let j = from; j <= to; j++) g.set(x + 3, y + j, mix(ink.body, ink.light, 0.7))
  if (suit === 'clubs') g.set(x + 3, y + 1, mix(ink.body, ink.light, 0.7))
}

/** Guirlanda de folhas atrás do naipe do Ás, com frutinhas e cogumelos no pé. */
function ace(g: PixelGrid, _suit: Suit, ink: Ink): void {
  const cx = 25, cy = 35, rx = 17, ry = 18.5
  for (let y = cy - 23; y <= cy + 23; y++) for (let x = cx - 22; x <= cx + 22; x++) {
    const a = Math.atan2((y - cy) / ry, (x - cx) / rx)
    const r = Math.hypot((x - cx) / rx, (y - cy) / ry)
    if (Math.abs(r - 1) * rx < 0.6) g.set(x, y, STEM)
    const n = 22
    const k = Math.round((a / (Math.PI * 2)) * n)
    const side = k % 2 === 0 ? 1 : -1
    const ak = (k / n) * Math.PI * 2
    const s = (a - ak) * rx + 1.4 * side
    const q = (r - 1) * rx - side * 2.1
    const e = (s / 2.6) ** 2 + (q / 1.4) ** 2
    if (e <= 1) g.set(x, y, q * side > 0.4 ? LEAF_DARK : s * side < -0.6 ? LEAF_LIGHT : LEAF)
  }
  // Frutinhas na tinta do naipe.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8
    const bx = Math.round(cx + Math.cos(a) * rx), by = Math.round(cy + Math.sin(a) * ry)
    g.rect(bx, by, 2, 2, ink.body)
    g.set(bx, by, ink.light)
    g.set(bx + 1, by + 1, ink.dark)
  }
  const cap = { m: '#b8432f', M: '#7d2a1c', d: PAPER.edge, s: '#e7dcbc', S: '#bba97c' }
  for (const [mx, my] of [[14, 50], [32, 50]] as const) MUSHROOM.forEach((row, j) => [...row].forEach((c, i) => {
    const color = cap[c as keyof typeof cap]
    if (color) g.set(mx + i, my + j, color)
  }))
}

/* ---------------------------------- Corte ---------------------------------- */

/**
 * o contorno · a/A galhada · f/F pelo · w focinho claro · e orelha por dentro
 * k olho · x brilho · n nariz · g ouro · j gema · l/L folha · c/C manto · t túnica
 */
const KING = [
  '..a.....a.......',
  '..a..a..a.......',
  'a.a..a.aA.......',
  'a.aa.aaA........',
  '.aaA.aA.........',
  '..aAaA..........',
  '...aAA..........',
  '....aAa.........',
  '.....aAa........',
  '......aAa.......',
  '.......aAa......',
  '.ooo....aAoooooo',
  '.oeeoo...offffff',
  '..oeeffooggggggj',
  '...oooffffffffff',
  '........offfffff',
  '........ofkkffff',
  '........okkxffFF',
  '........ofkkffFF',
  '.........offffFF',
  '........oFofffFF',
  '........oFoffffF',
  '........oFFoffff',
  '........oFFofnnn',
  '........oFFFofff',
  '........oFFFFooo',
  '......oolLlllLll',
  '...oollLllLlllLl',
  '.oolLlLllLllLlLl',
  'oLccccccccCwwttg',
  'occcccccccCwlttt',
  'occcccccccCwwttg',
  'oCcccgcccccwlttt',
  'oCccgggccccwwttg',
  'oCcccgcccCCwlttt',
  'oCcccccccCCwwttg',
  'oCccccccccCwlttt',
  'oCccccccccCwwttg',
  'oCcccccccCCwlttt',
  'oCcccccccCCwwttg',
  'oooooooooooooooo',
]

/**
 * m/M chapéu de cogumelo · d pinta · u/U lamelas · h cabelo · s/S pele · b rubor
 * r boca · v/V asa de mariposa · e/E olho da asa · c/C vestido · p peitilho
 */
const QUEEN = [
  '..........oooooo',
  '.......ooommmmmm',
  '.....oommmmddmmm',
  '....ommmmmmddmmm',
  '...ommddmmmmmmmm',
  '..ommmddmmmmmddm',
  '..ommmmmmmmmmddm',
  '.oMmmmmmddmmmmmm',
  '.oMMmmmmddmmmmmm',
  'oMMMMMMMMMMMMMMM',
  'oooouUuUuUuUuUuU',
  'oo..ooooouUuUuUu',
  'ovoo...ohhhhhhhh',
  'ovvvoo.ohhssssss',
  'ovvVvvoohsssssss',
  'ovVeeVvohssoosss',
  'ovVeEeVohsskksss',
  'ovVeeVvohsbbssss',
  'ovvVVvvohsssssrr',
  'oovvvvvohhSsssss',
  '.oovvvvohhhhoooo',
  '...ooovohhhhhoss',
  '..oovvvohhhhhoss',
  '.ovvVvvohhhhoccc',
  '.ovVeVvohhhocccc',
  '.ovvVvvohhoccccg',
  '..ovvvoohoccccgp',
  '...oovoocccccgpp',
  '.....oocccccgppp',
  '....occcccccgppp',
  '...occCccccgpppp',
  '..occCcccccgpppp',
  '..ocCccccccgpppp',
  '.occCccccccgpppp',
  '.ocCcccccccgpppp',
  'occCcccccccgpppp',
  'ocCccccccccgpppp',
  'olCcclcccclgpppl',
  'olLlolLlolLlolLl',
  'LllLLllLLllLLllL',
  'oooooooooooooooo',
]

/** f/F pelo · w peito e bochecha · e orelha · a/A elmo de bolota · N cabinho · c/C túnica · g cinto */
const JACK = [
  '................',
  '................',
  '.......o........',
  '.......oo.......',
  '.......ofo......',
  '.......ofeo....N',
  '.......ofeeooooN',
  '......ofeeoaAaAa',
  '......ofeeoAaAaA',
  '......ofeoaAaAaA',
  '.....ofeoooooooo',
  '.....offffffffff',
  '....offfffffffff',
  '....offfkkffffff',
  '...offfkxkffffff',
  '...offffkkffffff',
  '...owwfffffffwww',
  '..owwwwffffwwwww',
  '.owwwwwwfwwwwwnn',
  '..oowwwwwwwwwwnn',
  '....oowwwwwwwwwo',
  '......oooowwwwww',
  '..........oooooo',
  '....oocccccccccc',
  '...occcccccccccc',
  '..occCcccccccccc',
  '..ocCccccccccccc',
  '.occCccccccccccc',
  '.ocCcccccccccccc',
  '.ocCcccccccccccc',
  'ocCccccccccccccc',
  'ocCccccccccccccc',
  'ocCccccccccccccc',
  'oCcggggggggggggg',
  'ocCccccccccccccc',
  'ocCccccccccccccc',
  'oCcccccccccccccc',
  'oCcccccccccccccc',
  'oCcccccccccccccc',
  'oCcccccccccccccc',
  'oooooooooooooooo',
]

const full = (rows: readonly string[]): string[] => rows.map((row) => {
  const half = row.padStart(16, '.')
  return half + [...half.slice(0, -1)].reverse().join('')
})
const COURTS = { 11: full(JACK), 12: full(QUEEN), 13: full(KING) } as const

/** Cetro de bolota, lanterna de vagalume e lança de graveto. */
const SCEPTER = ['.ooo.', 'oAaAo', 'oaAao', 'ogggo', 'ogfgo', '.ogo.', '..N..', '..N..', '..N..', '..N..', '..N..', '..N..', '..N..', '..N..', '..N..', '..N..', '..N..', '..N..', '..N..', '..N..']
const LANTERN = ['..N..', '..N..', '.ooo.', 'oyYyo', 'oYyYo', 'oyYyo', '.ooo.']
const SPEAR = ['.l.', 'lLl', 'lLl', '.L.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.', '.N.']

interface Grove {
  readonly sky: string; readonly floor: string; readonly glow: string; readonly trunk: string
  readonly robe: string; readonly robeShade: string; readonly fur: string; readonly furShade: string
  readonly cap: string; readonly capShade: string; readonly hair: string; readonly wing: string; readonly wingShade: string
  readonly fox: string; readonly foxShade: string; readonly collar: string; readonly collarShade: string
  readonly shield: string; readonly shieldShade: string; readonly panel: string
}

/** Cada naipe é um canto do bosque: noite azul, crepúsculo rosa, clareira verde e outono. */
const GROVES: Record<Suit, Grove> = {
  spades: {
    sky: '#283463', floor: '#1d3438', glow: '#6474b4', trunk: '#141a33',
    robe: '#3b4889', robeShade: '#283063', fur: '#8c6446', furShade: '#634430',
    cap: '#5a68c0', capShade: '#3a4388', hair: '#ece4cc', wing: '#a3afdf', wingShade: '#6c78b8',
    fox: '#b2b5c4', foxShade: '#7d8195', collar: '#6f9e4a', collarShade: '#46702e',
    shield: '#62a04e', shieldShade: '#3d6e31', panel: '#c9cfee',
  },
  hearts: {
    sky: '#6e3150', floor: '#3c2a30', glow: '#c06a84', trunk: '#2c1222',
    robe: '#b02c40', robeShade: '#7a1c2c', fur: '#a8683c', furShade: '#7a4626',
    cap: '#d23440', capShade: '#8e1d28', hair: '#f0c45a', wing: '#f0aab2', wingShade: '#c66e82',
    fox: '#d8642c', foxShade: '#9c4218', collar: '#6f9e4a', collarShade: '#46702e',
    shield: '#62a04e', shieldShade: '#3d6e31', panel: '#f6d2d4',
  },
  clubs: {
    sky: '#3a6a3c', floor: '#24402a', glow: '#8cba70', trunk: '#1a2e1a',
    robe: '#367a32', robeShade: '#245422', fur: '#7e6a4c', furShade: '#5a4a34',
    cap: '#b07838', capShade: '#7a5022', hair: '#5c3a22', wing: '#b6d896', wingShade: '#74a05a',
    fox: '#b8692e', foxShade: '#844818', collar: '#d89a34', collarShade: '#a06a18',
    shield: '#d68a2a', shieldShade: '#985810', panel: '#dcefc8',
  },
  diamonds: {
    sky: '#80501f', floor: '#4a3216', glow: '#d49a4c', trunk: '#33200c',
    robe: '#c46a10', robeShade: '#8a4706', fur: '#b48c52', furShade: '#866436',
    cap: '#e8a632', capShade: '#a86c12', hair: '#8c2e1a', wing: '#f0c87a', wingShade: '#bc8c3e',
    fox: '#e88c2c', foxShade: '#aa5c14', collar: '#6f9e4a', collarShade: '#46702e',
    shield: '#62a04e', shieldShade: '#3d6e31', panel: '#f8e0b0',
  },
}

const OUTLINE = '#22170f'

/** Bosque atrás da figura: luar, troncos nas laterais e vagalumes. */
function grove(g: PixelGrid, suit: Suit, x: number, y: number, w: number, h: number): void {
  const b = GROVES[suit]
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let color = mix(b.sky, b.floor, j / (h - 1))
    const d = Math.hypot(i - (w - 1) / 2, (j - 15) * 0.9)
    if (d < 15) color = mix(color, b.glow, d < 8 ? 0.55 : d < 11 ? 0.38 : 0.2)
    g.set(x + i, y + j, color)
  }
  // Troncos: um ao fundo, um na frente, de cada lado.
  for (const [col, width, t] of [[5, 2, 0.45], [0, 4, 0], [w - 7, 2, 0.45], [w - 4, 4, 0]] as const) {
    const bark = mix(b.trunk, b.sky, t)
    for (let j = 0; j < h; j++) for (let i = 0; i < width; i++) {
      const groove = (i + (j >> 2)) % 3 === 0 && t === 0
      g.set(x + col + i, y + j, groove ? mix(bark, '#000000', 0.25) : bark)
    }
  }
  // Vagalumes.
  for (let k = 0; k < 9; k++) {
    const r = hash(k, suit.length)
    const fx = x + 2 + (r % (w - 4)), fy = y + 2 + ((r >>> 8) % (h - 14))
    const halo = mix(b.glow, '#fff2a0', 0.4)
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) g.set(fx + dx, fy + dy, halo)
    g.set(fx, fy, '#fff6b8')
  }
}

/** Escudo de folha da raposa, com patinhas segurando nas bordas. */
function leafShield(g: PixelGrid, x: number, y: number, p: Readonly<Record<string, string>>): void {
  const cx = x + 15
  for (let j = 0; j <= 16; j++) {
    const hw = Math.round(6.4 * Math.sin((Math.PI * (j + 0.5)) / 17) ** 0.75)
    for (let i = -hw; i <= hw; i++) {
      const edge = Math.abs(i) === hw || j === 0 || j === 16
      let color = i < 0 ? p.l as string : p.L as string
      if (edge) color = OUTLINE
      else if (i === 0 || (Math.abs(i) < hw - 1 && (j + Math.abs(i)) % 4 === 0 && j < 14)) color = p.v as string
      g.set(cx + i, y + 24 + j, color)
    }
  }
  for (const s of [-1, 1]) {
    g.rect(cx + s * 7 - 1, y + 31, 2, 2, p.f as string)
    g.set(cx + s * 7 + (s > 0 ? 0 : -1), y + 33, OUTLINE)
  }
}

function court(g: PixelGrid, suit: Suit, rank: Rank, x: number, y: number, w: number, h: number): void {
  grove(g, suit, x, y, w, h)
  const b = GROVES[suit]
  const palette: Record<string, string> = {
    o: OUTLINE, a: '#efe2c0', A: '#bba47a', w: '#f6ecd6', e: '#e2a29a', k: '#17110c', x: '#ffffff', n: '#2a1d18',
    g: '#ecbc3c', j: INK[suit].light, l: b.collar, L: b.collarShade, c: b.robe, C: b.robeShade, t: '#e6d8b0',
    f: b.fur, F: b.furShade, N: '#6a4a2a',
  }
  if (rank === 13) {
    g.stamp(COURTS[13], x, y, palette)
    g.stamp(SCEPTER, x + 24, y + 20, { ...palette, a: '#9a6a34', A: '#6e4820', f: palette.j as string })
    return
  }
  if (rank === 12) {
    Object.assign(palette, {
      m: b.cap, M: b.capShade, d: '#fbf3dc', u: '#eedcb2', U: '#c4a878', h: b.hair, s: '#f4d4b2', S: '#dcac88',
      b: '#ee8e90', r: '#c03c4c', v: b.wing, V: b.wingShade, e: '#f2cf5a', E: '#3a2430', p: b.panel,
      c: b.robe, C: b.robeShade, l: b.collar, L: b.collarShade,
    })
    g.stamp(COURTS[12], x, y, palette)
    g.stamp(LANTERN, x + 24, y + 26, { ...palette, y: '#fff2a0', Y: '#f2c440' })
    return
  }
  Object.assign(palette, { f: b.fox, F: b.foxShade, e: '#3a2420', a: '#9a6a34', A: '#6e4820', v: mix(b.shield, '#ffffff', 0.45) })
  g.stamp(COURTS[11], x, y, palette)
  g.stamp(SPEAR, x + 1, y + 2, { l: '#d8dccc', L: '#9aa08a', N: '#6a4a2a' })
  leafShield(g, x, y, { ...palette, l: b.shield, L: b.shieldShade })
}

/* ---------------------------------- Verso ---------------------------------- */

const BIG_MUSHROOM = [
  '....ooooo....',
  '..oomcmmmoo..',
  '.omcmmmmdmmo.',
  '.ommmmdmmmmo.',
  'ommdmmmmmmdmo',
  'ommmmmmmmmmmo',
  'oMMMMMMMMMMMo',
  '.oouuuuuuuoo.',
  '....osssso...',
  '....osssso...',
  '....osssso...',
  '...ossssso...',
  '..ooooooooo..',
]
const SMALL_MUSHROOM = ['.ooo.', 'omdmo', 'oMMMo', '.oso.', '.oso.']
const FERN = [
  '..lll....',
  '.l...l...',
  'l..l..l..',
  'l.l.l.l..',
  'l..ll.l..',
  '.l...l.l.',
  '..lll...l',
  '.........l',
]

function back(colors: BackColors, base: (face: string, edge: string, shade: string) => PixelGrid): PixelGrid {
  const g = base(colors.base, colors.edge, colors.deep)
  const { w, h } = g
  const cx = (w - 1) / 2, cy = (h - 1) / 2
  const soft = mix(colors.base, colors.line, 0.3)
  // Folhinhas miúdas espalhadas, como papel de parede.
  for (let y = 7; y < h - 7; y += 6) for (let x = 7 + ((y / 6) % 2) * 3; x < w - 7; x += 6) {
    g.set(x, y, soft)
    g.set(x + 1, y - 1, soft)
  }
  g.frame(3, 3, w - 6, h - 6, colors.edge)
  g.frame(5, 5, w - 10, h - 10, colors.line)
  // Samambaias enroladas nos quatro cantos.
  FERN.forEach((row, j) => [...row].forEach((c, i) => {
    if (c !== 'l') return
    for (const [fx, fy] of [[false, false], [true, false], [false, true], [true, true]] as const) {
      g.set(fx ? w - 8 - i : 7 + i, fy ? h - 8 - j : 7 + j, colors.line)
    }
  }))
  // Clareira oval no centro.
  for (let j = -21; j <= 21; j++) for (let i = -16; i <= 16; i++) {
    const r = Math.hypot(i / 16, j / 21)
    if (r <= 1) g.set(cx + i, cy + j, r > 0.94 ? colors.edge : r > 0.88 ? colors.deep : mix(colors.deep, colors.base, 0.35 * (1 - r)))
  }
  // Anel de cogumelos em volta da clareira.
  const dark = mix(colors.deep, '#000000', 0.35)
  const small = { o: dark, m: colors.line, M: mix(colors.line, colors.deep, 0.45), d: colors.edge, s: colors.edge }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8
    const mx = Math.round(cx + Math.cos(a) * 11.5 - 2), my = Math.round(cy + Math.sin(a) * 15.5 - 2)
    g.stamp(SMALL_MUSHROOM, mx, my, small)
  }
  g.stamp(BIG_MUSHROOM, cx - 6, cy - 7, { ...small, c: colors.edge, u: mix(colors.edge, colors.deep, 0.35) })
  // Vagalumes.
  for (const [fx, fy] of [[-8, -12], [7, -9], [-4, 10], [9, 8], [0, -16], [-10, 2]] as const) {
    g.set(cx + fx, cy + fy, colors.edge)
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) g.set(cx + fx + dx, cy + fy + dy, mix(colors.deep, colors.line, 0.6))
  }
  return g
}

export const FLORESTA: DeckArt = {
  skin: {
    name: 'Floresta', ...PAPER, web: PAPER.shade, panel: '#ddd3ae', dots: '#ddd3ae',
    ink: INK,
  },
  under: (g, suit, _rank, compact) => under(g, suit, compact),
  suit: leafSuit,
  pip,
  court,
  ace,
  back,
}
