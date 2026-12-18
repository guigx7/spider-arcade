import type { Rank, Suit } from '../game/types.ts'
import type { DeckArt, Ink } from './deckArt.ts'
import { bigSuit, PIPS } from './glyphs.ts'
import { mix } from './logo.ts'
import type { PixelGrid } from './pixelGrid.ts'

/**
 * Baralho Abissal: papel azul-petróleo como a água a mil metros, tinta
 * bioluminescente e uma corte de criaturas do fundo do mar (polvo rei,
 * água-viva rainha e cavalo-marinho cavaleiro).
 */

const FACE = '#0f2f3c'
const DEEP = '#061722'
const LIGHT = '#a8f0ff'
const OUTLINE = '#040d15'

const INK: Record<Suit, Ink> = {
  spades: { body: '#c9ecff', light: '#ffffff', dark: '#6d97b8' },
  clubs: { body: '#5cf0a4', light: '#d4ffe8', dark: '#23976a' },
  hearts: { body: '#ff6688', light: '#ffc6d2', dark: '#b02f52' },
  diamonds: { body: '#ffc23d', light: '#fff0b8', dark: '#b07a16' },
}

/** Ruído determinístico em [0, 1). */
function hash(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const read = (g: PixelGrid, x: number, y: number): string => {
  const i = (y * g.w + x) * 4
  const part = (k: number) => (g.data[i + k] ?? 0).toString(16).padStart(2, '0')
  return `#${part(0)}${part(1)}${part(2)}`
}
const opaque = (g: PixelGrid, x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h && (g.data[(y * g.w + x) * 4 + 3] ?? 0) > 0
/** Mistura uma cor sobre o que já está no pixel. */
const tint = (g: PixelGrid, x: number, y: number, color: string, t: number) => {
  if (opaque(g, x, y)) g.set(x, y, mix(read(g, x, y), color, t))
}

/** Bolha: anel claro com brilho no alto à esquerda. */
function bubble(g: PixelGrid, x: number, y: number, size: number, color: string): void {
  if (size === 1) { tint(g, x, y, color, 0.5); return }
  if (size === 2) {
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) tint(g, x + i, y + j, color, i + j === 0 ? 0.75 : 0.3)
    return
  }
  const n = size
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const corner = (i === 0 || i === n - 1) && (j === 0 || j === n - 1)
    const rim = i === 0 || j === 0 || i === n - 1 || j === n - 1
    if (corner) continue
    if (rim) tint(g, x + i, y + j, color, 0.3)
  }
  tint(g, x + 1, y + 1, '#ffffff', 0.7)
}

const BUBBLES: readonly (readonly [number, number, number])[] = [
  [5, 63, 4], [3, 57, 2], [6, 52, 1], [4, 46, 4], [6, 41, 1], [3, 36, 2], [5, 30, 1], [4, 24, 2], [6, 19, 1],
  [44, 50, 4], [46, 44, 1], [44, 38, 2], [46, 32, 1], [43, 26, 4], [46, 20, 1], [44, 14, 2], [40, 7, 4], [36, 5, 1], [46, 4, 1],
]

/** Fundo da face: água em degradê, raios de luz, plâncton, bolhas e alga. */
function under(g: PixelGrid, suit: Suit, compact: boolean): void {
  const ink = INK[suit]
  const { w, h } = g
  const face = read(g, w >> 1, h >> 1)
  const clear = (x: number, y: number) => compact ? y < 24 : (x < 21 && y < 16) || (x > 29 && y > 54)
  for (let y = 1; y < h - 2; y++) for (let x = 1; x < w - 2; x++) {
    if (read(g, x, y) !== face || !opaque(g, x, y)) continue
    let color = mix(FACE, DEEP, Math.max(0, (y - 8) / (h - 8)) * 0.85)
    const band = (((x - y * 0.42) % 13) + 13) % 13
    if (y < 48 && band < 3) color = mix(color, LIGHT, (band === 1 ? 0.07 : 0.045) * (1 - y / 48))
    if (!clear(x, y)) {
      const n = hash(x, y, 7)
      if (n < 0.004) color = mix(color, ink.light, 0.55)
      else if (n < 0.012) color = mix(color, ink.body, 0.22)
    }
    g.set(x, y, color)
  }
  // Alga no canto de baixo à esquerda.
  const kelp = mix(DEEP, ink.dark, 0.45)
  const leaf = mix(DEEP, ink.dark, 0.7)
  for (let y = compact ? 60 : 55; y < h - 2; y++) {
    const x = Math.round(9 + Math.sin(y * 0.55) * 1.4)
    g.set(x, y, kelp)
    if (y % 4 === 0) { g.set(x - 1, y - 1, leaf); g.set(x - 2, y - 1, kelp) }
    if (y % 4 === 2) { g.set(x + 1, y - 1, leaf); g.set(x + 2, y - 2, kelp) }
  }
  for (let y = compact ? 63 : 60; y < h - 2; y++) g.set(Math.round(14 + Math.sin(y * 0.7 + 1) * 1), y, kelp)
  for (const [x, y, size] of BUBBLES) {
    if (clear(x, y) || clear(x + size, y + size)) continue
    bubble(g, x, y, size, mix(ink.light, LIGHT, 0.5))
  }
}

/** Naipe vivo: borda acesa, miolo translúcido com fotóforos e halo na água. */
function drawSuit(g: PixelGrid, suit: Suit, size: number, x: number, y: number, ink: Ink): void {
  const rows = bigSuit(suit, size)
  const on = (i: number, j: number) => (rows[j]?.[i] ?? '.') !== '.'
  const depth = (i: number, j: number) => {
    for (let d = 1; d <= 4; d++) for (let a = -d; a <= d; a++) if (!on(i + a, j - d) || !on(i + a, j + d) || !on(i - d, j + a) || !on(i + d, j + a)) return d
    return 5
  }
  for (let j = -3; j < size + 3; j++) for (let i = -3; i < size + 3; i++) {
    const px = x + i, py = y + j
    if (on(i, j)) {
      const d = depth(i, j)
      const mark = rows[j]?.[i]
      let color = d === 1 ? ink.light : d === 2 ? ink.body : mix(ink.body, ink.dark, 0.25 + (0.45 * j) / size)
      if (d >= 3 && mark === '+') color = mix(ink.body, ink.light, 0.55)
      if (d >= 4 && hash(i, j, size) < 0.05) color = ink.light
      g.set(px, py, color)
      continue
    }
    const near = [1, 2, 3].find((d) => on(i - d, j) || on(i + d, j) || on(i, j - d) || on(i, j + d))
    if (near === 1) tint(g, px, py, ink.body, 0.34)
    else if (near === 2) tint(g, px, py, ink.body, (i + j) % 2 === 0 ? 0.2 : 0.1)
    else if (near === 3 && (i + j) % 2 === 0) tint(g, px, py, ink.body, 0.07)
  }
}

const SPOT: Record<Suit, readonly [number, number]> = { spades: [2, 3], hearts: [2, 1], clubs: [3, 1], diamonds: [3, 2] }

function drawPip(g: PixelGrid, suit: Suit, x: number, y: number, ink: Ink): void {
  const rows = PIPS[suit]
  const on = (i: number, j: number) => (rows[j]?.[i] ?? '.') === '#'
  for (let j = -1; j < 8; j++) for (let i = -1; i < 8; i++) {
    if (on(i, j)) continue
    if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) tint(g, x + i, y + j, ink.body, 0.28)
  }
  g.stamp(rows, x, y, { '#': ink.body })
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) if (on(i, j) && !on(i + 1, j + 1) && j > 3) g.set(x + i, y + j, ink.dark)
  const [sx, sy] = SPOT[suit]
  g.set(x + sx, y + sy, ink.light)
}

/** Ás: brilho atrás do naipe e um anel de bolhas subindo. */
function drawAce(g: PixelGrid, _suit: Suit, ink: Ink): void {
  const cx = 25, cy = 35
  for (let y = cy - 22; y <= cy + 22; y++) for (let x = cx - 22; x <= cx + 22; x++) {
    const d = Math.hypot(x - cx, (y - cy) * 0.9)
    if (d < 20) tint(g, x, y, ink.body, 0.13 * (1 - d / 20))
    if (Math.abs(d - 20) < 0.5 && (x + y) % 2 === 0) tint(g, x, y, ink.body, 0.25)
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + 0.2
    const r = 18.5 + (k % 3) * 0.8
    const size = [3, 1, 2, 1, 4, 1, 2, 1][k % 8] as number
    bubble(g, Math.round(cx + Math.cos(a) * r - size / 2), Math.round(cy + Math.sin(a) * r * 1.08 - size / 2), size, mix(ink.light, LIGHT, 0.4))
  }
}

// ---------- Figuras ----------

const CW = 31, CH = 41
type Cells = string[][]
type Point = readonly [number, number, number]

const blank = (): Cells => Array.from({ length: CH }, () => Array<string>(CW).fill('.'))
const at = (c: Cells, x: number, y: number) => c[y]?.[x] ?? '.'
const put = (c: Cells, x: number, y: number, ch: string) => {
  const row = c[Math.round(y)]
  const i = Math.round(x)
  if (row && i >= 0 && i < CW) row[i] = ch
}
/** Põe nos dois lados do eixo central (x = 15). */
const twin = (c: Cells, x: number, y: number, ch: string) => { put(c, x, y, ch); put(c, 30 - x, y, ch) }
function blob(c: Cells, cx: number, cy: number, rx: number, ry: number, ch: string): void {
  put(c, cx, cy, ch)
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.04) put(c, x, y, ch)
  }
}
function tube(c: Cells, points: readonly Point[], ch: string): void {
  points.slice(1).forEach((b, k) => {
    const a = points[k] as Point
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 3)
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      const r = a[2] + (b[2] - a[2]) * t
      blob(c, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r, r, ch)
    }
  })
}
/** Luz de cima à esquerda: borda de cima clara, borda de baixo escura. */
function shade(c: Cells, body: string, light: string, dark: string): void {
  const inside = (x: number, y: number) => [body, light, dark].includes(at(c, x, y))
  const marks: [number, number, string][] = []
  c.forEach((row, y) => row.forEach((ch, x) => {
    if (ch !== body) return
    if (!inside(x, y - 1) || (!inside(x - 1, y - 1) && !inside(x - 1, y))) marks.push([x, y, light])
    else if (!inside(x + 1, y + 1) || !inside(x, y + 1)) marks.push([x, y, dark])
  }))
  for (const [x, y, ch] of marks) put(c, x, y, ch)
}
function outline(c: Cells): void {
  const marks: [number, number][] = []
  c.forEach((row, y) => row.forEach((ch, x) => {
    if (ch !== '.') return
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(c, x + (dx as number), y + (dy as number)) !== '.')) marks.push([x, y])
  }))
  for (const [x, y] of marks) put(c, x, y, 'o')
}
/** Desenha numa camada própria, com contorno, e cola por cima. */
function layer(c: Cells, draw: (t: Cells) => void, finish = true): void {
  const t = blank()
  draw(t)
  if (finish) { shade(t, 'b', 'B', 'd'); outline(t) }
  t.forEach((row, y) => row.forEach((ch, x) => { if (ch !== '.') put(c, x, y, ch) }))
}

/** Rei: polvo velho, de sobrancelha e bigode brancos, com coroa de coral. */
function king(): string[] {
  const c = blank()
  const arms: Point[][] = [
    [[9, 20, 2.3], [12, 22, 1.9], [14, 20, 1.5], [14.5, 17, 1.1], [13, 15.5, 0.8], [12, 16.5, 0.6]],
    [[6, 23, 2.5], [9, 29, 2.1], [11, 34, 1.6], [13, 37, 1.2], [14, 35, 0.8], [12.5, 34, 0.6]],
    [[2.5, 23, 2.5], [3.5, 30, 2.1], [3, 35, 1.6], [4.5, 38.5, 1.2], [7, 39, 0.9], [7.5, 37.5, 0.6]],
  ]
  for (const arm of arms) {
    layer(c, (t) => {
      for (const s of [-1, 1]) tube(t, arm.map(([dx, y, r]) => [15 + s * dx, y, r] as const), 'b')
      shade(t, 'b', 'B', 'd')
      t.forEach((row, y) => row.forEach((ch, x) => { if (ch === 'd' && (x + y) % 3 === 0 && y > 24) put(t, x, y, 's') }))
    })
  }
  layer(c, (t) => {
    blob(t, 15, 15.5, 9.5, 9, 'b')
    for (let y = 6; y < 25; y++) for (let x = 6; x <= 15; x++) if (at(t, x, y) === 'b' && hash(15 - x, y, 3) < 0.07 && y < 15) { twin(t, x, y, 'p') }
  })
  // Rosto: pálpebras pesadas, pupila em barra, sobrancelha e bigode.
  for (const s of [-1, 1]) {
    const ex = (x: number) => (s < 0 ? x : 30 - x)
    for (let x = 9; x <= 13; x++) put(c, ex(x), 17, 'd')
    for (let x = 10; x <= 12; x++) put(c, ex(x), 16, 'd')
    put(c, ex(9), 18, 'e'); put(c, ex(10), 18, 'k'); put(c, ex(11), 18, 'k'); put(c, ex(12), 18, 'k'); put(c, ex(13), 18, 'e')
    put(c, ex(10), 19, 'e'); put(c, ex(11), 19, 'e'); put(c, ex(12), 19, 'e')
    put(c, ex(11), 18, 'w')
    for (const [x, y] of [[9, 15], [10, 14], [11, 14], [12, 14], [8, 16]] as const) put(c, ex(x), y, 'W')
    for (const [x, y] of [[15, 21], [14, 21], [13, 22], [12, 22], [11, 22], [10, 21], [9, 20], [14, 22]] as const) put(c, ex(x), y, 'W')
  }
  // Coroa de coral.
  layer(c, (t) => {
    for (let x = 10; x <= 15; x++) { twin(t, x, 6, 'c'); twin(t, x, 7, 'c') }
    for (let x = 11; x <= 15; x++) twin(t, x, 5, 'c')
    for (const [x, y] of [[15, 4], [15, 3], [15, 2], [14, 1], [13, 0], [16, 1], [11, 4], [11, 3], [10, 2], [10, 1], [12, 2], [12, 1], [9, 3], [8, 2]] as const) {
      twin(t, x, y, 'r')
    }
  }, false)
  layer(c, (t) => { for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (at(c, x, y) === 'r' || at(c, x, y) === 'c') put(t, x, y, at(c, x, y)) ; outline(t) }, false)
  for (const [x, y] of [[13, 0], [8, 2], [10, 1], [12, 1]] as const) twin(c, x, y, 'R')
  for (let x = 11; x <= 15; x++) twin(c, x, 5, 'C')
  twin(c, 12, 6, 'j'); put(c, 15, 6, 'j'); put(c, 15, 7, 'J')
  return c.map((row) => row.join(''))
}

/** Dama: água-viva rainha, de olhos fechados, com véu de tentáculos. */
function queen(): string[] {
  const c = blank()
  for (const s of [-1, 1]) for (const k of [8, 11.5]) {
    for (let y = 17; y < CH; y++) {
      const x = 15 + s * (k + Math.round(Math.sin((y + k * 2) * 0.42) * 1.3))
      put(c, x, y, y % 6 === (k > 9 ? 2 : 5) ? 'g' : 'l')
    }
  }
  layer(c, (t) => {
    for (const s of [-1, 1]) for (const dx of [2, 6]) {
      const pts: Point[] = []
      for (let y = 17; y <= 38 - dx; y += 3) pts.push([15 + s * (dx + Math.sin(y * 0.5 + dx) * 1.2), y, 1.25 - (y - 17) / 40])
      tube(t, pts, 'v')
    }
    t.forEach((row, y) => row.forEach((ch, x) => {
      const out = x < 15 ? -1 : 1
      if (ch === 'v' && at(t, x + out, y) === '.' && y % 2 === 0) put(t, x + out, y, 'V')
      if (ch === 'v' && at(t, x - out, y) === '.') put(t, x, y, 'V')
    }))
    outline(t)
  }, false)
  layer(c, (t) => {
    for (let y = 4; y <= 17; y++) {
      const hw = 12.6 * Math.sqrt(Math.max(0, 1 - ((y - 17) / 13.4) ** 2))
      for (let x = Math.ceil(15 - hw); x <= 15; x++) twin(t, x, y, 'b')
    }
    for (let x = 3; x <= 15; x++) if ((x + 1) % 4 !== 0) twin(t, x, 18, 'b')
  })
  // Costelas de luz no sino.
  for (const k of [5, 9]) for (let y = 7; y <= 16; y++) {
    const x = Math.round(15 - k * ((y - 4) / 13))
    if (at(c, x, y) === 'b' && (k > 6 || y > 13)) twin(c, x, y, 'V')
  }
  for (const x of [4, 8, 12]) twin(c, x, 17, 'g')
  for (let x = 5; x <= 15; x += 2) twin(c, x, 16, 'j')
  // Rosto sereno.
  for (const [x, y] of [[10, 10], [11, 11], [12, 11], [13, 10], [9, 10]] as const) twin(c, x, y, 'k')
  for (const [x, y] of [[9, 12], [10, 12], [10, 13]] as const) twin(c, x, y, 'p')
  twin(c, 14, 13, 'k'); put(c, 15, 14, 'k')
  // Tiara de pérolas.
  layer(c, (t) => {
    for (let x = 11; x <= 15; x++) { twin(t, x, 3, 'c'); twin(t, x, 4, 'c') }
    for (const [x, y] of [[15, 2], [15, 1], [12, 2], [12, 1]] as const) twin(t, x, y, 'c')
    outline(t)
  }, false)
  for (let x = 11; x <= 15; x++) twin(c, x, 3, 'C')
  put(c, 15, 0, 'j'); twin(c, 12, 0, 'j'); put(c, 15, 4, 'J')
  return c.map((row) => row.join(''))
}

/** Valete: cavalo-marinho cavaleiro, de elmo e penacho, com lança e escudo. */
function jack(): string[] {
  const c = blank()
  // Lança atrás do corpo, com flâmula.
  layer(c, (t) => {
    t.forEach((_, y) => { if (y >= 6) put(t, 27, y, 'n') })
    for (const [x, y] of [[27, 0], [27, 1], [26, 2], [27, 2], [28, 2], [26, 3], [27, 3], [28, 3], [26, 4], [27, 4], [28, 4], [25, 5], [26, 5], [27, 5], [28, 5], [29, 5]] as const) put(t, x, y, 'C')
    for (let j = 0; j < 5; j++) for (let i = 0; i <= 4 - j; i++) put(t, 28 + i, 7 + j, 'r')
    outline(t)
  }, false)
  // Barbatana dorsal translúcida.
  layer(c, (t) => {
    for (let y = 18; y <= 29; y++) {
      const reach = 4 - Math.abs(y - 23.5) * 0.55
      for (let x = Math.round(10 - reach); x <= 10; x++) put(t, x, y, (y % 3 === 0) ? 'F' : 'f')
    }
    outline(t)
  }, false)
  layer(c, (t) => {
    tube(t, [[16, 12, 3], [14, 16, 4], [13, 20, 4.8], [14, 24, 5], [15, 28, 4.2], [15, 31, 3]], 'b')
    tube(t, [[15, 31, 3], [14, 34, 2.4], [12, 36, 2], [9, 36.5, 1.6], [7, 34.5, 1.3], [8, 32.5, 1], [10, 32.5, 0.7]], 'b')
    blob(t, 17, 9, 4, 3.6, 'b')
    tube(t, [[20, 10, 1.4], [25, 11, 1.1]], 'b')
    blob(t, 26, 11, 1.1, 1.6, 'b')
    for (let y = 13; y <= 30; y += 3) {
      const row = t[y] ?? []
      const left = row.indexOf('b')
      if (left > 0) put(t, left - 1, y, 'b')
    }
    shade(t, 'b', 'B', 'd')
    for (let y = 14; y <= 31; y++) {
      const row = t[y] ?? []
      const right = row.lastIndexOf('d') >= 0 ? Math.max(row.lastIndexOf('b'), row.lastIndexOf('d'), row.lastIndexOf('B')) : -1
      if (right < 0) continue
      for (let k = 0; k < 3; k++) put(t, right - k, y, y % 2 === 0 ? (k === 0 ? 'd' : 'e') : 'E')
    }
  })
  // Elmo, penacho e olho.
  layer(c, (t) => {
    for (let y = 5; y <= 8; y++) for (let x = 13; x <= 21; x++) if (((x - 17) / 4.6) ** 2 + ((y - 8.5) / 3.6) ** 2 <= 1) put(t, x, y, y === 5 || x < 15 ? 'C' : 'c')
    for (let x = 18; x <= 21; x++) put(t, x, 8, 'c')
    outline(t)
  }, false)
  layer(c, (t) => {
    tube(t, [[16, 3.5, 1.3], [13, 2, 1.5], [9, 2, 1.3], [6, 3.5, 1], [4.5, 6, 0.7]], 'r')
    t.forEach((row, y) => row.forEach((ch, x) => { if (ch === 'r' && (y === 1 || (x + y) % 4 === 0)) put(t, x, y, 'R') }))
    outline(t)
  }, false)
  put(c, 19, 9, 'w'); put(c, 20, 9, 'k'); put(c, 19, 10, 'k'); put(c, 20, 10, 'k')
  put(c, 18, 8, 'o'); put(c, 19, 8, 'o'); put(c, 20, 8, 'o'); put(c, 21, 8, 'o')
  // Escudo no peito (o naipe é carimbado por cima, na tinta da carta).
  layer(c, (t) => {
    for (let y = 17; y <= 27; y++) {
      const half = y < 23 ? 4 : 4 - (y - 22)
      for (let x = 20 - half; x <= 20 + half; x++) put(t, x, y, Math.abs(x - 20) === half || y === 17 ? 'c' : 'h')
    }
    outline(t)
  }, false)
  return c.map((row) => row.join(''))
}

export const ABISSAL_COURTS = { 11: jack(), 12: queen(), 13: king() } as const

const CREATURE: Record<Suit, Readonly<Record<string, string>>> = {
  spades: { b: '#6b56cc', B: '#a693ff', d: '#3c2c84', p: '#4e3ca6', r: '#ff6f91', R: '#ffb6c8', c: '#ffcf4a', C: '#fff0a6', top: '#2a2f78', bottom: '#0b1235' },
  hearts: { b: '#d8435c', B: '#ff8b9b', d: '#8a2238', p: '#ad2d47', r: '#ffb347', R: '#ffe2a6', c: '#ffd75a', C: '#fff3b0', top: '#4a2050', bottom: '#150a24' },
  clubs: { b: '#24a57d', B: '#73ecbd', d: '#11604a', p: '#18805f', r: '#ff7a5c', R: '#ffc4ac', c: '#ffd04f', C: '#fff1a8', top: '#0f4c50', bottom: '#04181f' },
  diamonds: { b: '#e57d25', B: '#ffbb6b', d: '#92441a', p: '#bb5d1e', r: '#58d6ff', R: '#c8f3ff', c: '#c9f1ff', C: '#ffffff', top: '#16485e', bottom: '#061826' },
}

function court(g: PixelGrid, suit: Suit, rank: Rank, x: number, y: number, w: number, h: number): void {
  const k = CREATURE[suit]
  const top = k.top as string, bottom = k.bottom as string
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let color = mix(top, bottom, j / (h - 1))
    const band = (((i - j * 0.5) % 10) + 10) % 10
    if (j < 30 && band < 2) color = mix(color, LIGHT, 0.14 * (1 - j / 30))
    if (hash(i, j, 11) < 0.02) color = mix(color, LIGHT, 0.3)
    if (j >= h - 3 + (i % 5 === 0 ? -1 : 0)) color = mix(bottom, '#d9c08a', j === h - 1 ? 0.28 : 0.4)
    g.set(x + i, y + j, color)
  }
  for (const [bx, by, size] of [[2, 30, 2], [4, 24, 1], [3, 18, 1], [26, 26, 2], [28, 20, 1]] as const) bubble(g, x + bx, y + by, size, LIGHT)
  const palette: Record<string, string> = {
    o: OUTLINE, b: k.b as string, B: k.B as string, d: k.d as string, p: k.p as string, s: mix(k.B as string, '#ffffff', 0.45),
    e: '#f4ecbf', E: mix(k.B as string, '#fff4d6', 0.55), k: OUTLINE, w: '#ffffff', W: '#eef6f8',
    c: k.c as string, C: k.C as string, j: '#f6f1ff', J: '#ff5f7e', r: k.r as string, R: k.R as string,
    v: mix(k.b as string, '#ffffff', 0.25), V: mix(k.B as string, '#ffffff', 0.5), l: mix(k.B as string, top, 0.35), g: '#e6fff8',
    f: mix(k.B as string, top, 0.45), F: k.B as string, n: '#c9b27e', h: mix(top, '#ffffff', 0.85),
  }
  g.stamp(ABISSAL_COURTS[rank as 11 | 12 | 13], x, y, palette)
  if (rank === 11) g.stamp(PIPS[suit], x + 17, y + 18, { '#': INK[suit].dark })
}

/** Verso: olho de kraken numa escotilha, abraçada por dois tentáculos. */
function back(colors: { base: string; deep: string; line: string; edge: string }, base: (face: string, edge: string, shade: string) => PixelGrid): PixelGrid {
  const g = base(colors.base, colors.edge, colors.deep)
  const { w, h } = g
  const cx = 25, cy = 35
  const abyss = mix(colors.deep, '#02060c', 0.5)
  for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
    let color = mix(colors.base, abyss, Math.min(1, Math.hypot(x - cx, (y - cy) * 0.72) / 30))
    if ((y + Math.round(Math.sin(x * 0.5 + y * 0.9) * 1.2)) % 7 === 0) color = mix(color, colors.line, 0.2)
    if (hash(x, y, 5) < 0.015) color = mix(color, colors.edge, 0.5)
    g.set(x, y, color)
  }
  g.frame(3, 3, w - 6, h - 6, colors.line)
  g.frame(5, 5, w - 10, h - 10, mix(colors.line, abyss, 0.55))
  for (const [x, y, size] of [[9, 9, 4], [15, 8, 2], [8, 15, 2], [12, 13, 1], [19, 11, 1]] as const) {
    bubble(g, x, y, size, colors.edge)
    bubble(g, w - 1 - x - (size - 1), h - 1 - y - (size - 1), size, colors.edge)
  }
  // Tentáculos (um e o seu giro de meia volta).
  const arm: Point[] = [[11, 62, 2.6], [9, 55, 2.6], [8.5, 46, 2.4], [8.5, 37, 2.2], [10, 28, 1.9], [13.5, 21.5, 1.6], [18, 18, 1.3], [23, 17, 1], [26, 18.5, 0.8], [25, 20, 0.5]]
  const t: Cells = Array.from({ length: h }, () => Array<string>(w).fill('.'))
  const set = (x: number, y: number, ch: string) => { const row = t[Math.round(y)]; if (row && x >= 0 && x < w) row[Math.round(x)] = ch }
  for (const flip of [false, true]) {
    const pts = arm.map(([x, y, r]) => (flip ? [w - 1 - x, h - 1 - y, r] : [x, y, r]) as Point)
    pts.slice(1).forEach((b, k) => {
      const a = pts[k] as Point
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 3)
      for (let s = 0; s <= steps; s++) {
        const f = s / steps
        const r = a[2] + (b[2] - a[2]) * f
        const px = a[0] + (b[0] - a[0]) * f, py = a[1] + (b[1] - a[1]) * f
        for (let j = Math.floor(py - r); j <= Math.ceil(py + r); j++) for (let i = Math.floor(px - r); i <= Math.ceil(px + r); i++) {
          if ((i - px) ** 2 + (j - py) ** 2 <= r * r + 0.3) set(i, j, 'b')
        }
      }
    })
  }
  const inside = (x: number, y: number) => t[y]?.[x] === 'b'
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (inside(x, y)) {
      const ring = Math.hypot(x - cx, y - cy)
      const lit = !inside(x - 1, y - 1)
      const facing = ring < 21 && !inside(x + Math.sign(cx - x), y) && (x + y) % 3 === 0
      g.set(x, y, facing ? colors.edge : lit ? mix(colors.line, colors.edge, 0.5) : !inside(x + 1, y + 1) ? mix(colors.line, abyss, 0.35) : colors.line)
    } else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(x + (dx as number), y + (dy as number)))) g.set(x, y, abyss)
  }
  // Escotilha de latão com rebites.
  for (let y = cy - 17; y <= cy + 17; y++) for (let x = cx - 17; x <= cx + 17; x++) {
    const d = Math.hypot(x - cx, y - cy)
    if (d > 16.2) continue
    if (d > 15.2) g.set(x, y, abyss)
    else if (d > 13.4) g.set(x, y, d > 14.6 ? mix(colors.edge, colors.deep, 0.35) : colors.edge)
    else if (d > 12.6) g.set(x, y, abyss)
    else g.set(x, y, mix(mix(colors.deep, '#02060c', 0.6), colors.line, Math.max(0, 0.22 - d / 60)))
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8
    g.set(Math.round(cx + Math.cos(a) * 14.2), Math.round(cy + Math.sin(a) * 14.2), colors.deep)
  }
  // O olho: pálpebra em amêndoa, íris com raios e pupila em fenda.
  for (let y = cy - 8; y <= cy + 8; y++) for (let x = cx - 12; x <= cx + 12; x++) {
    const dx = x - cx, dy = y - cy
    const lid = 7 * (1 - (dx / 11.5) ** 2)
    if (Math.abs(dy) > lid + 0.6) continue
    if (Math.abs(dy) > lid - 0.6) { g.set(x, y, colors.edge); continue }
    const r = Math.hypot(dx, dy)
    let color = mix(colors.deep, colors.line, 0.35)
    if (r < 6) color = Math.round(Math.atan2(dy, dx) * 4) % 2 === 0 ? colors.line : mix(colors.line, colors.edge, 0.45)
    if (r < 6 && r > 5.2) color = mix(colors.line, abyss, 0.4)
    if (Math.abs(dx) <= 0.6 + (1 - (dy / 5.5) ** 2) && Math.abs(dy) < 5.5) color = '#03080d'
    g.set(x, y, color)
  }
  g.set(cx + 2, cy - 3, '#ffffff'); g.set(cx + 3, cy - 3, '#ffffff'); g.set(cx + 2, cy - 2, mix(colors.edge, '#ffffff', 0.5))
  return g
}

export const ABISSAL: DeckArt = {
  skin: { name: 'Abissal', face: FACE, edge: '#4f9fae', shade: '#0a2430', web: '#0a2430', panel: '#0b2430', dots: '#0b2430', ink: INK },
  under: (g, suit, _rank, compact) => { under(g, suit, compact) },
  suit: drawSuit,
  pip: drawPip,
  court,
  ace: drawAce,
  back,
}
