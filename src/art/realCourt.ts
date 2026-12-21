import type { Rank, Suit } from '../game/types.ts'
import { Figure, tone, type Tone } from './figure.ts'
import { bigSuit } from './glyphs.ts'
import { mix } from './logo.ts'
import { drawWeb, PixelGrid } from './pixelGrid.ts'

/**
 * A corte do baralho Real: doze aranhas nobres, uma corte por naipe.
 * Espadas é a Corte da Noite (assassino, viúva, cavaleiro negro), Copas a do
 * Coração (bardo, rainha das rosas e o próprio Rei Amaldiçoado), Paus a da
 * Floresta (caçador, tecelã, rei druida) e Ouros a do Tesouro (mercador,
 * rainha das joias, rei avarento). Retrato de 39×43, maior que o padrão.
 */
export const REAL_COURT = { w: 39, h: 43, y: 14 } as const

const W = REAL_COURT.w, H = REAL_COURT.h, CX = 19
const OUT = '#170d22'
const G = ['#fff0b0', '#f2c14e', '#c98a1c', '#7a4a10'] as const

const T = (base: string, light = 0.35, dark = 0.32): Tone => tone(base, light, dark, '#170d22')
const GOLD: Tone = { base: G[1], light: G[0], dark: G[2] }
const SILVER: Tone = { base: '#b9c0cf', light: '#eef2f8', dark: '#6f7690' }
const WHITE: Tone = { base: '#f4efe6', light: '#ffffff', dark: '#c9bfae' }

interface Court {
  /** Fundo do retrato. */
  readonly panel: string
  readonly motif: (g: PixelGrid, panel: string) => void
  /** Pele de aranha: cabeça e patas. */
  readonly chitin: Tone
  readonly eye: string
  readonly figures: Record<11 | 12 | 13, () => Figure>
}

/* ---------- peças comuns ---------- */

/** Cabeça de aranha com seis olhos e quelíceras de ponta clara. */
function head(f: Figure, chitin: Tone, eye: string, y = 14, wide = 6): Figure {
  f.ellipse(CX, y, wide, 5.2, chitin)
  eyes(f, y, eye)
  return f
}

function eyes(f: Figure, y: number, eye: string): void {
  const glint = mix(eye, '#ffffff', 0.7)
  for (const side of [-1, 1]) {
    const x = side < 0 ? CX - 4 : CX + 2
    f.dot(x, y - 1, OUT).dot(x + 1, y - 1, OUT)
    f.dot(x, y, side < 0 ? glint : eye).dot(x + 1, y, side < 0 ? eye : glint)
    f.dot(x, y + 1, eye).dot(x + 1, y + 1, eye)
    f.dot(CX + side * 5, y - 2, eye)
    f.dot(CX + side * 2, y - 3, eye)
  }
  f.dot(CX - 1, y + 3, G[0]).dot(CX + 1, y + 3, G[0])
  f.dot(CX - 1, y + 4, '#ffffff').dot(CX + 1, y + 4, '#ffffff')
}

/** Tronco largo de manto, da gola (`top`) até a base do retrato. */
function robe(f: Figure, t: Tone, top = 24, shoulder = 11, hem = 18): Figure {
  f.poly([[CX - shoulder, top], [CX + shoulder, top], [CX + hem, H], [CX - hem, H]], t)
  f.ellipse(CX - shoulder + 1, top + 2, 4, 3.5, t, true).ellipse(CX + shoulder - 1, top + 2, 4, 3.5, t, true)
  return f
}

/** Naipe pequeno bordado, centrado em (cx, cy). */
function emblem(f: Figure, s: Suit, cx: number, cy: number, size: number, t: Tone): void {
  const rows = bigSuit(s, size)
  const x0 = cx - Math.floor(size / 2), y0 = cy - Math.floor(size / 2)
  f.fill(t, (x, y) => (rows[y - y0]?.[x - x0] ?? '.') !== '.')
}

/** Coroa de pontas, base em `y`, com pedras na faixa. */
function crown(f: Figure, y: number, half: number, tips: readonly number[], metal: Tone, gem: string): void {
  const pts: [number, number][] = [[CX - half, y + 3]]
  tips.forEach((tall, k) => {
    const x = CX - half + Math.round((k * half * 2) / (tips.length - 1))
    pts.push([x, y - tall], [x + (k < tips.length - 1 ? Math.round(half / (tips.length - 1)) : 0), y])
  })
  pts.push([CX + half, y + 3])
  f.poly(pts, metal)
  f.rect(CX - half, y, half * 2 + 1, 3, metal, true)
  for (let k = -half + 2; k <= half - 2; k += 3) f.dot(CX + k, y + 1, k === 0 ? '#ffffff' : gem)
}

/* ---------- Espadas: Corte da Noite ---------- */

const NIGHT_CHITIN = T('#2c1d4a', 0.4, 0.4)
const NIGHT: Court = {
  panel: '#d9d2ea',
  motif: (g, panel) => {
    const star = mix(panel, '#5d4590', 0.5)
    for (const [x, y] of [[4, 5], [33, 4], [8, 30], [31, 26], [3, 18], [35, 37], [26, 9], [12, 40]] as const) {
      g.set(x, y, star); g.set(x - 1, y, mix(panel, star, 0.5)); g.set(x + 1, y, mix(panel, star, 0.5))
    }
    // Lua minguante no alto.
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      if (Math.hypot(i, j) <= 4 && Math.hypot(i - 2, j - 1) > 3.6) g.set(31 + i, 10 + j, mix(panel, '#fff0b0', 0.8))
    }
  },
  chitin: NIGHT_CHITIN,
  eye: '#c48cff',
  figures: {
    // Assassino: capuz fundo que só deixa os olhos, lenço no rosto e adaga.
    11: () => {
      const f = new Figure(W, H)
      const cloak = T('#3a2a5c', 0.3, 0.4)
      robe(f, cloak, 25, 10, 17)
      f.poly([[CX - 9, 27], [CX + 9, 27], [CX + 6, H], [CX - 6, H]], T('#2a2238', 0.25, 0.4))
      f.line(CX - 8, 28, CX + 7, 40, '#7a5a3a').line(CX - 8, 29, CX + 7, 41, '#5a3f28')
      f.dot(CX - 1, 34, G[1]).dot(CX, 34, G[2])
      f.poly([[CX - 10, 18], [CX - 7, 4], [CX, 0], [CX + 7, 4], [CX + 10, 18], [CX + 8, 25], [CX - 8, 25]], cloak)
      f.ellipse(CX, 15, 6, 5.5, T('#120a1c', 0.15, 0.2))
      f.poly([[CX - 6, 17], [CX + 6, 17], [CX + 5, 22], [CX, 24], [CX - 5, 22]], T('#4b3470', 0.3, 0.35))
      eyes(f, 13, '#c48cff')
      f.rect(CX - 5, 17, 11, 1, T('#4b3470'), true)
      // Adaga erguida na mão direita.
      f.ellipse(31, 31, 2.5, 2.2, NIGHT_CHITIN)
      f.poly([[30, 29], [32, 29], [33, 15], [31, 12], [29, 15]], SILVER)
      f.rect(28, 29, 7, 2, GOLD)
      f.line(31, 15, 31, 27, '#ffffff')
      return f
    },
    // Viúva: véu negro de renda, gola alta, ampulheta vermelha e leque.
    12: () => {
      const f = new Figure(W, H)
      const gown = T('#1f1530', 0.3, 0.45)
      robe(f, gown, 24, 10, 18)
      f.poly([[CX - 3, 30], [CX + 3, 30], [CX, 34], [CX + 3, 38], [CX - 3, 38], [CX, 34]], T('#d61f3c', 0.4, 0.3))
      f.poly([[CX - 8, 20], [CX + 8, 20], [CX + 10, 26], [CX, 24], [CX - 10, 26]], { base: '#e8e2f0', light: '#ffffff', dark: '#a89cba' })
      for (let x = CX - 9; x <= CX + 9; x += 2) f.dot(x, 25, '#a89cba')
      head(f, NIGHT_CHITIN, '#ff4f6d', 14)
      f.fill({ base: '#2a1f3a', light: '#3d3052', dark: '#120a1c', flat: true }, (x, y) => y >= 7 && y <= 30 && Math.abs(x - CX) >= 6 && Math.abs(x - CX) <= 9 + (y - 7) * 0.12 && (x + y) % 2 === 0)
      f.poly([[CX - 7, 9], [CX + 7, 9], [CX + 5, 3], [CX + 2, 6], [CX, 1], [CX - 2, 6], [CX - 5, 3]], SILVER)
      f.dot(CX, 4, '#ff4f6d')
      // Leque aberto.
      f.poly([[30, 34], [24, 27], [27, 24], [31, 23], [35, 24], [37, 28]], { base: '#3d3052', light: '#6d5a8a', dark: '#1f1530' })
      for (const [ex, ey] of [[24, 27], [27, 24], [31, 23], [35, 24], [37, 28]] as const) f.line(30, 34, ex, ey, '#a89cba')
      return f
    },
    // Cavaleiro negro: coroa de chifres, ombreiras de aço e espadão à frente.
    13: () => {
      const f = new Figure(W, H)
      const plate = T('#4a4366', 0.45, 0.4)
      robe(f, T('#2a1240', 0.3, 0.45), 26, 13, 19)
      f.poly([[CX - 9, 26], [CX + 9, 26], [CX + 8, 40], [CX - 8, 40]], plate)
      f.ellipse(CX - 11, 26, 5, 4, plate).ellipse(CX + 11, 26, 5, 4, plate, true)
      for (const x of [CX - 13, CX - 10, CX + 10, CX + 13]) f.dot(x, 25, '#c8c2e0')
      emblem(f, 'spades', CX, 33, 7, T('#c48cff', 0.4, 0.3))
      head(f, NIGHT_CHITIN, '#c48cff', 17)
      crown(f, 8, 7, [3, 5, 7, 5, 3], T('#3a3550', 0.45, 0.4), '#c48cff')
      f.poly([[CX - 8, 9], [CX - 12, 1], [CX - 9, 2], [CX - 6, 8]], T('#3a3550', 0.45, 0.4), true)
      f.poly([[CX + 8, 9], [CX + 12, 1], [CX + 9, 2], [CX + 6, 8]], T('#3a3550', 0.45, 0.4), true)
      // Espadão de ponta para baixo, segurado no punho.
      f.poly([[CX - 1, 30], [CX + 1, 30], [CX + 2, 44], [CX, 45], [CX - 2, 44]], SILVER)
      f.rect(CX - 5, 28, 11, 2, GOLD)
      f.rect(CX - 1, 23, 3, 5, T('#5a3f28'))
      f.ellipse(CX, 22, 1.8, 1.6, T('#c48cff', 0.5, 0.3))
      f.line(CX, 31, CX, 43, '#ffffff')
      return f
    },
  },
}

/* ---------- Copas: Corte do Coração ---------- */

const HEART_CHITIN = T('#7b3f8f', 0.4, 0.35)
const HEART: Court = {
  panel: '#f4d9dd',
  motif: (g, panel) => {
    const rose = mix(panel, '#b3243f', 0.28)
    for (let y = 2; y < H; y += 8) for (let x = (y / 8) % 2 === 0 ? 3 : 7; x < W; x += 8) {
      g.set(x, y, rose); g.set(x + 2, y, rose); g.rect(x, y + 1, 3, 1, rose); g.set(x + 1, y + 2, rose)
    }
  },
  chitin: HEART_CHITIN,
  eye: '#ff4f6d',
  figures: {
    // Bardo: boina de pena, gibão listrado e alaúde.
    11: () => {
      const f = new Figure(W, H)
      robe(f, T('#b3243f', 0.35, 0.35), 25, 10, 16)
      f.fill(T('#f2c14e', 0.35, 0.3), (x, y) => y > 26 && Math.abs(x - CX) < 9 && (x + 40) % 4 < 2 && Math.abs(x - CX) < 8 + (y - 25) * 0.3, true)
      f.poly([[CX - 7, 22], [CX + 7, 22], [CX + 5, 26], [CX - 5, 26]], WHITE)
      head(f, HEART_CHITIN, '#ffb04f', 15)
      f.ellipse(CX - 1, 9, 9, 3.2, T('#6e1026', 0.35, 0.35))
      f.rect(CX - 8, 10, 15, 2, T('#6e1026', 0.35, 0.35), true)
      f.poly([[CX + 5, 9], [CX + 15, 0], [CX + 16, 2], [CX + 7, 10]], WHITE)
      f.line(CX + 7, 8, CX + 14, 2, '#c9bfae')
      // Alaúde na diagonal.
      f.ellipse(CX - 4, 36, 6, 5, T('#b86b2a', 0.4, 0.35))
      f.ellipse(CX - 4, 36, 1.6, 1.6, T('#3a1f10', 0.1, 0.1))
      f.poly([[CX + 1, 32], [CX + 13, 21], [CX + 15, 23], [CX + 3, 34]], T('#7a4a10', 0.35, 0.3))
      f.rect(CX + 13, 18, 3, 4, T('#7a4a10', 0.35, 0.3), true)
      f.line(CX - 7, 38, CX + 13, 21, G[0])
      return f
    },
    // Rainha das rosas: tiara de coração, véu rosado, colar de pérolas e buquê.
    12: () => {
      const f = new Figure(W, H)
      robe(f, T('#c23a5a', 0.4, 0.35), 24, 10, 19)
      f.poly([[CX - 6, 26], [CX + 6, 26], [CX + 9, H], [CX - 9, H]], T('#f2b8c6', 0.35, 0.3))
      for (let y = 29; y < H; y += 4) f.line(CX - 6 - (y - 26) * 0.25, y, CX + 6 + (y - 26) * 0.25, y, '#e090a6')
      f.fill({ base: '#f7c8d4', light: '#ffffff', dark: '#e090a6', flat: true }, (x, y) => y >= 8 && y <= 30 && Math.abs(x - CX) >= 6 && Math.abs(x - CX) <= 10 && (x * 3 + y) % 4 !== 0)
      head(f, HEART_CHITIN, '#ff4f6d', 14)
      for (let k = -5; k <= 5; k++) f.dot(CX + k, 21 + Math.round((k * k) / 7), '#fff7e6')
      emblem(f, 'hearts', CX, 6, 7, GOLD)
      f.dot(CX, 6, '#ff4f6d').dot(CX - 1, 5, '#ffd1d9')
      // Buquê de rosas.
      for (const [rx, ry] of [[30, 32], [33, 35], [28, 36], [32, 39]] as const) f.ellipse(rx, ry, 2.2, 2, T('#d61f3c', 0.45, 0.3))
      f.line(31, 41, 30, 45, '#3c7a3a').line(32, 41, 33, 45, '#3c7a3a')
      f.dot(30, 31, '#ffd1d9').dot(33, 34, '#ffd1d9')
      return f
    },
    // O Rei Amaldiçoado: coração rachado, coroa de rubis, arminho e cetro.
    13: () => {
      const f = new Figure(W, H)
      robe(f, T('#5c1a6e', 0.35, 0.4), 26, 13, 19)
      f.poly([[CX - 12, 24], [CX + 12, 24], [CX + 10, 29], [CX - 10, 29]], WHITE)
      for (const x of [CX - 9, CX - 4, CX + 1, CX + 6, CX + 10]) f.dot(x, 27, OUT)
      emblem(f, 'hearts', CX, 36, 13, T('#a55bc4', 0.4, 0.35))
      f.line(CX - 3, 32, CX - 1, 35, '#ff4f6d').line(CX - 1, 35, CX + 2, 34, '#ff4f6d').line(CX + 2, 34, CX + 3, 38, '#ff4f6d')
      f.line(CX - 4, 37, CX - 2, 39, '#ff4f6d')
      f.dot(CX, 43, '#b0306a').dot(CX, 44, '#b0306a')
      head(f, HEART_CHITIN, '#ff4f6d', 17)
      f.line(CX - 5, 14, CX - 2, 15, OUT).line(CX + 5, 14, CX + 2, 15, OUT)
      crown(f, 7, 8, [4, 3, 6, 3, 4], GOLD, '#ff4f6d')
      // Cetro com coração no alto.
      f.rect(33, 12, 2, 30, GOLD)
      emblem(f, 'hearts', 34, 9, 7, T('#ff4f6d', 0.4, 0.3))
      f.ellipse(33, 31, 2.6, 2.2, HEART_CHITIN)
      return f
    },
  },
}

/* ---------- Paus: Corte da Floresta ---------- */

const FOREST_CHITIN = T('#2d3a2a', 0.4, 0.4)
const FOREST: Court = {
  panel: '#dbe6d2',
  motif: (g, panel) => {
    const leaf = mix(panel, '#3c7a3a', 0.3)
    for (let y = 3; y < H; y += 7) for (let x = (y % 2) * 4 + 2; x < W; x += 9) {
      g.set(x, y, leaf); g.set(x + 1, y - 1, leaf); g.set(x + 1, y, leaf); g.set(x + 2, y - 1, leaf); g.set(x, y + 1, leaf)
    }
  },
  chitin: FOREST_CHITIN,
  eye: '#8fe07a',
  figures: {
    // Caçador: gorro de folha com pena, aljava a tiracolo e arco erguido.
    11: () => {
      const f = new Figure(W, H)
      robe(f, T('#3c6a34', 0.35, 0.4), 25, 10, 16)
      f.line(CX - 9, 26, CX + 8, 43, '#7a4a10').line(CX - 8, 26, CX + 9, 43, '#5a3a10')
      f.poly([[CX - 13, 24], [CX - 9, 22], [CX - 6, 36], [CX - 10, 37]], T('#7a4a28', 0.35, 0.35))
      for (const y of [21, 22, 23]) f.dot(CX - 11 + (y - 21), y - 2, '#e3d6b8')
      head(f, FOREST_CHITIN, '#8fe07a', 15)
      f.poly([[CX - 8, 11], [CX + 8, 11], [CX + 3, 3], [CX - 4, 5]], T('#4f8a3c', 0.4, 0.35))
      f.poly([[CX + 3, 5], [CX + 12, 0], [CX + 13, 2], [CX + 5, 7]], T('#b9452f', 0.4, 0.3))
      // Arco na mão direita.
      f.fill(T('#8a5a2a', 0.4, 0.35), (x, y) => Math.abs(Math.hypot(x - 26, y - 30) - 10) < 0.9 && x > 29)
      f.line(31, 21, 31, 39, '#efe8d8')
      f.ellipse(30, 30, 2.4, 2.2, FOREST_CHITIN)
      return f
    },
    // Tecelã: xale de trama, coroa de carretéis e o fuso com o fio de seda.
    12: () => {
      const f = new Figure(W, H)
      robe(f, T('#4a5a8a', 0.35, 0.4), 24, 10, 18)
      f.fill({ base: '#e8dcc0', light: '#fffaf0', dark: '#b9a77f' }, (x, y) => y >= 23 && y <= 33 && Math.abs(x - CX) <= 13 - (y - 23) * 0.6 && ((x + y) % 4 !== 0))
      head(f, FOREST_CHITIN, '#8fe07a', 15)
      f.poly([[CX - 8, 10], [CX + 8, 10], [CX + 7, 6], [CX - 7, 6]], T('#7a4a28', 0.4, 0.35))
      for (const x of [CX - 5, CX, CX + 5]) { f.ellipse(x, 5, 2, 2.2, T('#e8dcc0', 0.4, 0.3)); f.dot(x, 5, '#b9452f') }
      // Fuso girando e o fio que sai dele até a mão.
      f.poly([[31, 24], [33, 24], [33, 40], [31, 40]], T('#8a5a2a', 0.4, 0.35))
      f.ellipse(32, 32, 3.6, 4.4, T('#e8dcc0', 0.45, 0.3))
      for (let y = 29; y <= 35; y += 2) f.line(29, y, 35, y, '#b9a77f')
      f.line(32, 24, 24, 2, '#ffffff')
      f.ellipse(29, 26, 2.2, 2, FOREST_CHITIN)
      return f
    },
    // Rei druida: coroa de galhos, barba de seda, manto de musgo e cajado de folhas.
    13: () => {
      const f = new Figure(W, H)
      robe(f, T('#3a5a2e', 0.35, 0.4), 26, 13, 19)
      f.fill(T('#5a7a3a', 0.35, 0.35), (x, y) => y > 30 && (x * 7 + y * 3) % 9 === 0, true)
      emblem(f, 'clubs', CX, 37, 9, T('#9fd07a', 0.4, 0.35))
      head(f, FOREST_CHITIN, '#8fe07a', 16)
      f.poly([[CX - 6, 20], [CX + 6, 20], [CX + 4, 29], [CX, 33], [CX - 4, 29]], { base: '#ece6d6', light: '#ffffff', dark: '#b9b09a' })
      for (const x of [CX - 3, CX, CX + 3]) f.line(x, 22, x, 30 - Math.abs(x - CX), '#b9b09a')
      // Galhadura.
      const wood = T('#7a5230', 0.4, 0.35)
      f.rect(CX - 7, 9, 15, 3, wood)
      for (const s of [-1, 1]) {
        f.line(CX + s * 4, 9, CX + s * 8, 2, '#7a5230').line(CX + s * 6, 6, CX + s * 11, 5, '#7a5230').line(CX + s * 8, 2, CX + s * 8, 0, '#9a7250')
        f.dot(CX + s * 2, 8, '#9fd07a')
      }
      // Cajado com folhas no alto.
      f.rect(33, 8, 2, 37, wood)
      for (const [lx, ly] of [[31, 6], [36, 5], [33, 3], [30, 9], [37, 9]] as const) f.ellipse(lx, ly, 1.8, 1.4, T('#4f8a3c', 0.45, 0.35))
      f.ellipse(33, 30, 2.6, 2.2, FOREST_CHITIN)
      return f
    },
  },
}

/* ---------- Ouros: Corte do Tesouro ---------- */

const TREASURE_CHITIN = T('#6b2a1a', 0.4, 0.35)
const TREASURE: Court = {
  panel: '#f3e6c6',
  motif: (g, panel) => {
    const line = mix(panel, '#c98a1c', 0.32)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x + y) % 8 === 0 || (x - y + 80) % 8 === 0) g.set(x, y, line)
  },
  chitin: TREASURE_CHITIN,
  eye: '#ffd25a',
  figures: {
    // Mercador: chapéu de aba com moeda, faixa na cintura e saco de moedas.
    11: () => {
      const f = new Figure(W, H)
      robe(f, T('#c2402a', 0.35, 0.35), 25, 10, 16)
      f.rect(CX - 11, 33, 23, 3, GOLD, true)
      f.dot(CX, 34, '#ffffff')
      head(f, TREASURE_CHITIN, '#ffd25a', 15)
      f.ellipse(CX, 10, 11, 2.4, T('#3a2a5c', 0.35, 0.4))
      f.poly([[CX - 6, 10], [CX + 6, 10], [CX + 5, 3], [CX - 5, 3]], T('#3a2a5c', 0.35, 0.4), true)
      f.ellipse(CX + 3, 7, 2, 2, GOLD)
      // Saco de moedas transbordando.
      f.ellipse(31, 37, 5, 5, T('#b98a4a', 0.4, 0.35))
      f.rect(29, 30, 5, 3, T('#7a4a10', 0.35, 0.3))
      for (const [mx, my] of [[29, 28], [32, 27], [34, 29]] as const) { f.ellipse(mx, my, 1.6, 1.6, GOLD); f.dot(mx, my, G[0]) }
      f.ellipse(26, 33, 2.4, 2.2, TREASURE_CHITIN)
      return f
    },
    // Rainha das joias: diadema com diamante, colar de pedras e espelho de mão.
    12: () => {
      const f = new Figure(W, H)
      robe(f, T('#a52a4a', 0.4, 0.35), 24, 10, 19)
      f.fill(T('#e0344f', 0.45, 0.3), (x, y) => y > 27 && (Math.abs(x - CX) + y) % 6 === 0, true)
      head(f, TREASURE_CHITIN, '#ffd25a', 14)
      for (let k = -6; k <= 6; k += 2) f.dot(CX + k, 21 + Math.round((k * k) / 10), k % 4 === 0 ? '#9fe3ff' : G[1])
      emblem(f, 'diamonds', CX, 23 + 3, 5, T('#9fe3ff', 0.45, 0.3))
      f.poly([[CX - 7, 8], [CX + 7, 8], [CX + 4, 5], [CX - 4, 5]], GOLD)
      emblem(f, 'diamonds', CX, 3, 7, T('#9fe3ff', 0.5, 0.3))
      // Espelho de mão.
      f.rect(32, 32, 2, 10, GOLD)
      f.ellipse(33, 27, 4, 5, GOLD)
      f.ellipse(33, 27, 2.6, 3.6, { base: '#cfe8f2', light: '#ffffff', dark: '#8fb3c4' })
      f.line(32, 25, 34, 23, '#ffffff')
      f.ellipse(30, 36, 2.4, 2.2, TREASURE_CHITIN)
      return f
    },
    // Rei avarento: coroa alta de diamante, manto de moedas e o orbe de joia.
    13: () => {
      const f = new Figure(W, H)
      robe(f, T('#d9a940', 0.4, 0.35), 26, 13, 19)
      for (let y = 30; y < H; y += 5) for (let x = (y % 2) * 3 + 6; x < W - 5; x += 6) f.ellipse(x, y, 1.4, 1.4, { base: G[1], light: G[0], dark: G[2], flat: true })
      f.poly([[CX - 12, 24], [CX + 12, 24], [CX + 10, 29], [CX - 10, 29]], T('#b3243f', 0.4, 0.35))
      head(f, TREASURE_CHITIN, '#ffd25a', 17)
      crown(f, 8, 8, [3, 5, 8, 5, 3], GOLD, '#e0344f')
      emblem(f, 'diamonds', CX, 3, 5, T('#9fe3ff', 0.5, 0.3))
      // Orbe de diamante nas duas mãos.
      emblem(f, 'diamonds', CX, 36, 11, T('#9fe3ff', 0.5, 0.35))
      f.ellipse(CX - 7, 37, 2.6, 2.2, TREASURE_CHITIN).ellipse(CX + 7, 37, 2.6, 2.2, TREASURE_CHITIN)
      f.line(CX - 2, 33, CX, 31, '#ffffff')
      return f
    },
  },
}

const COURTS: Record<Suit, Court> = { spades: NIGHT, hearts: HEART, clubs: FOREST, diamonds: TREASURE }

/** Patas da aranha atrás do retrato, em leque. */
function legsBehind(g: PixelGrid, color: string, light: string): void {
  const spread = [[60, 9], [28, 11], [2, 12], [-24, 10]] as const
  for (const side of [-1, 1]) spread.forEach(([deg, len], k) => {
    const a = (deg * Math.PI) / 180
    const hx = CX + side * 4, hy = 22 + k * 2
    const kx = hx + side * Math.cos(a) * len, ky = hy - Math.sin(a) * len
    const fx = kx + side * 5, fy = ky + 11 + k
    const pts = [[hx, hy], [kx, ky], [fx, fy]] as const
    for (const pass of [0, 1]) for (let p = 0; p < 2; p++) {
      const [x0, y0] = pts[p] as readonly [number, number], [x1, y1] = pts[p + 1] as readonly [number, number]
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
      for (let t = 0; t <= n; t++) {
        const x = Math.round(x0 + ((x1 - x0) * t) / n), y = Math.round(y0 + ((y1 - y0) * t) / n)
        if (pass === 0) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.set(x + dx, y + dy, OUT)
        else g.set(x, y, color)
      }
    }
    g.set(Math.round(kx), Math.round(ky), light)
  })
}

export function realCourt(g: PixelGrid, s: Suit, rank: Rank, x: number, y: number, border: string): void {
  const court = COURTS[s]
  const art = new PixelGrid(W, H)
  art.rect(0, 0, W, H, court.panel)
  court.motif(art, court.panel)
  drawWeb(art, CX, 20, [7, 13, 19], 8, mix(court.panel, border, 0.2), 1, 1.2)
  legsBehind(art, court.chitin.base, court.chitin.light ?? court.chitin.base)
  court.figures[Math.min(13, Math.max(11, rank)) as 11 | 12 | 13]().draw(art, 0, 0, OUT)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const o = (j * W + i) * 4
    if ((art.data[o + 3] ?? 0) < 128) continue
    const hex = '#' + [0, 1, 2].map((c) => (art.data[o + c] ?? 0).toString(16).padStart(2, '0')).join('')
    g.set(x + i, y + j, hex)
  }
  // Moldura na cor do naipe, com quinas de ouro.
  g.frame(x - 1, y - 1, W + 2, H + 2, border)
  for (const [cx, cy] of [[x - 1, y - 1], [x + W, y - 1], [x - 1, y + H], [x + W, y + H]] as const) { g.rect(cx - 1, cy - 1, 3, 3, G[2]); g.set(cx, cy, G[0]) }
}
