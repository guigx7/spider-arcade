import type { Rank, Suit } from '../game/types.ts'
import type { DeckArt, Ink } from './deckArt.ts'
import { bigSuit, PIPS } from './glyphs.ts'
import { mix } from './logo.ts'
import type { PixelGrid } from './pixelGrid.ts'

/**
 * Baralho Relojoaria: papel de oficina, peças de latão rebitadas e uma corte
 * de autômatos de corda. Figuras desenhadas como metade esquerda, encostada
 * no eixo, e espelhadas.
 *
 * o contorno · f/F porcelana e sombra · r rubor · k olho · w branco · p lábio
 * b/B/d latão, brilho e sombra · m/n/M aço, brilho e sombra · c/l/C tecido do naipe · h/H cabelo
 * a/A enfeite do naipe
 */
const KING = [
  '..............oo', '......oo.....oBj', '......oBo...oBbj', '.....oBbbo.oBbbb', '.....oBbbbobbbbb', '.....obbdbbbbdbb', '.....obdkdbbdkdb', '.....odddddddddd', '.....ooooooooooo',
  '.....offffffffff', '.....ofoooofffff', '.....offffffffff', '.....offwkkfffff', '.....offwkkffffF', '.....ofrrfffffFF',
  '..ob.offfffbbbbb', '.obo..obbbbbBBbb', '.obbbbbbbBBbbbbb', '..oddddddoffkkkk', '.....offffffffff', '......offfffffff', '.......ooooooooo',
  '.........oMmMmMm', '...ooooooooooooo', '..oBBBBowkwonmmm', '.obbbbbowwwonmmm', '.oddddoowwwonmmm', 'occlcccowkwonmmm', 'occlcccowwwonmmm', 'occlcccowwwonmmm',
  'occlcccowkwonmmm', 'occlcccowwwonmmm', 'occlcccowwwonmmm', 'oCclcccowkwonmmm', 'oCclcccowwwonmmm', 'oCclcccowwwonmmm', 'oCClcccowkwonmmm', 'oCClcccowwwonmmm',
  'oCCCcccowwwonmmm', 'oCCCcccowkwoMMMM', 'oooooooooooooooo',
]
const QUEEN = [
  '', '...........ooooo', '..........ohHhhh', '..........ohhHhh', '.........oobBbBb', '........ohhhhhhh', '.......ohhhhhhhh', '.......ohhhfffff', '.......ohhffffff',
  '.......ohhffffff', '.......ohfkkffff', '.......ohfffffff', '.......ohfrrffff', '.......ohhfffffp', '.oo.....ohhfffff', 'offo.....ooooooo', 'offfo.......offF',
  '.offfoo.....offF', '..ooffffffocclcc', '....oooooooccclc', '..........occlcc', '..........occlcB', '..........occlcc', '...........ocllc', '...........oBbBb',
  '.....oooooolllll', '...oollllllccccc', '..ollcccccclllll', '.olcccClcccccClc', 'olccCcccClccCccc', 'olcCccclcCcclcCc', 'olCCcolCccolCCco', '.oo.ooo.oo.ooo.o',
  '............opp.', '............opp.', '............opp.', '......oooooooooo', '.....oBBBBBBBBBB', '.....obdbbdbbdbb', '.....odddddddddd', '.....ooooooooooo',
]
const JACK = [
  '..............oo', '.............oaa', '.............oaA', '..............oa', '.........ooooooo', '.........occcccl', '.........oCCCCCC', '.........oCCCBBB', '.........oCCBbdb', '.........oCCCBBB', '.........oCCCCCC',
  '........oBBBBBBB', '........oooooooo', '.........offffff', '.........offffff', '.........ofkffff', '.........ofkffff', '.........orrffff', '.........offffkk', '.........offffff', '..........oooooo', '...........oCCCC',
  '...ooooo.ooccccc', '..oBBBBBocwwcccc', '.obbbbbbbccwwccc', '.odbdbdbocccwwcc', '.ocllccocccccwwc', '.ocllccoccccccww', '.ocllccocccccccw', '.ocllccoccccccww', '.ocllccocccccwwc',
  '.ocllccoccccwwcB', '.ocllccocccwwccc', '.ocllccoccwwcccc', '.ocllccocwwccccB', '.oBBBBBowwcccccc', '.offfffowccccccc', '..offfo.oBBBBBBB', '...ooo..oCCCCCCB', '........oCCCCCCC', '........oooooooo',
]
const KEY = ['.ooo.ooo.', 'oBbbobbBo', 'ob.bob.bo', 'obbdodbdo', '.ooobooo.', '...obo...', '...obo...', '...obo...', '...odo...', '...odo...']
const SCEPTER = ['.ooooo.', 'oBwwwbo', 'owwkwwo', 'owwkkwo', 'owwwwwo', 'obwwwdo', '.ooooo.', ...Array<string>(12).fill('..obo..'), '..ooo..']

const full = (rows: readonly string[]): string[] => rows.map((row) => {
  const half = row.padStart(16, '.')
  return half + [...half.slice(0, -1)].reverse().join('')
})
export const RELOGIO_COURTS = { 11: full(JACK), 12: full(QUEEN), 13: full(KING) } as const

const FACE = '#e9d8b4'
const SHADE = '#b89a68'
const OUT = '#3b2914'
const BRASS = { B: '#f3d67e', b: '#cf9f45', d: '#8c6324' }

const COATS: Record<Suit, Readonly<Record<string, string>>> = {
  spades: { c: '#34508a', l: '#6286c8', C: '#1d2c55', h: '#2b2433', H: '#504560', a: '#62b4c4', A: '#2f7080' },
  hearts: { c: '#b02a42', l: '#e3637a', C: '#6c1426', h: '#7a2e16', H: '#b2552c', a: '#f2c552', A: '#b0801f' },
  clubs: { c: '#2b7052', l: '#5aa881', C: '#164331', h: '#4f331c', H: '#86603a', a: '#e0703c', A: '#9a3e1e' },
  diamonds: { c: '#c2631c', l: '#f29a4e', C: '#7a3a0c', h: '#2a1c14', H: '#5c3e28', a: '#7a5ab4', A: '#46307a' },
}

type Part = 'tooth' | 'rim' | 'spoke' | 'hub' | 'hole' | 'edge' | 'window'

/** Engrenagem rasterizada: dentes, aro, raios (ou disco cheio), cubo, furo e contorno. */
function gear(
  g: PixelGrid, cx: number, cy: number, r: number, teeth: number,
  paint: (part: Part, dx: number, dy: number) => string | null,
  { spokes = 0, phase = 0, hole = 1, rim = 2 }: { spokes?: number; phase?: number; hole?: number; rim?: number } = {},
): void {
  const reach = Math.ceil(r + 3)
  const x0 = Math.floor(cx) - reach, y0 = Math.floor(cy) - reach, size = reach * 2 + 2
  const parts: (Part | null)[] = []
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const dx = x0 + i - cx, dy = y0 + j - cy
    const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx)
    let part: Part | null = null
    if (d <= hole) part = 'hole'
    else if (d <= Math.max(hole + 1.5, r * 0.3)) part = 'hub'
    else if (d <= r - rim) {
      part = spokes ? 'window' : 'rim'
      for (let k = 0; k < spokes; k++) {
        const t = a - phase - (k * Math.PI * 2) / spokes
        if (d * Math.abs(Math.sin(t)) < 0.85 && Math.cos(t) > 0) part = 'spoke'
      }
    } else if (d <= r) part = 'rim'
    else if (d <= r + (r < 6 ? 1.5 : 2.1) && Math.cos((a - phase) * teeth) > (r < 6 ? -0.2 : 0.05)) part = 'tooth'
    parts.push(part)
  }
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= size || j >= size ? null : parts[j * size + i] ?? null)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let part = at(i, j)
    if (!part || part === 'window') continue
    if (part !== 'hole' && [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)].some((n) => n === null)) part = 'edge'
    const color = paint(part, x0 + i - cx, y0 + j - cy)
    if (color) g.set(x0 + i, y0 + j, color)
  }
}

/** Latão com luz no alto à esquerda e sombra embaixo à direita. */
const brass = (light: string, body: string, dark: string, hole: string | null, edge = OUT) => (part: Part, dx: number, dy: number) => {
  if (part === 'hole') return hole
  if (part === 'edge') return edge
  const s = dx + dy
  return s < -2.5 ? light : s > 2.5 ? dark : body
}

const rivet = (g: PixelGrid, x: number, y: number) => {
  g.set(x, y, BRASS.B)
  g.set(x + 1, y, BRASS.b)
  g.set(x, y + 1, BRASS.b)
  g.set(x + 1, y + 1, BRASS.d)
}

/** Engrenagem desenhada só no traço, como num projeto de relojoeiro. */
const sketch = (g: PixelGrid, cx: number, cy: number, r: number, teeth: number, line: string, fill: string | null, phase = 0, spokes = 0) =>
  gear(g, cx, cy, r, teeth, (p) => (p === 'edge' || p === 'hub' ? line : p === 'hole' ? null : fill), { spokes, phase, hole: 1.5 })

/** Papel de oficina: engrenagens em marca d'água nos cantos livres e moldura rebitada. */
function under(g: PixelGrid, compact: boolean): void {
  const line = mix(FACE, SHADE, 0.42), fill = mix(FACE, SHADE, 0.12)
  const frame = mix(SHADE, BRASS.d, 0.45)
  if (compact) {
    sketch(g, 5, 63, 11, 12, line, fill, 0, 5)
    sketch(g, 20, 69, 5, 8, line, fill, 0.2)
    sketch(g, 48, 27, 6, 8, line, fill, 0.1)
    g.rect(2, 24, 1, 45, frame)
    g.rect(48, 24, 1, 45, frame)
    g.rect(2, 68, 47, 1, frame)
    for (const [x, y] of [[2, 23], [47, 23], [2, 67], [47, 67]] as const) rivet(g, x, y)
    return
  }
  for (const flip of [false, true]) {
    const at = (x: number, y: number): [number, number] => (flip ? [g.w - 1 - x, g.h - 1 - y] : [x, y])
    const [ax, ay] = at(44, 10), [bx, by] = at(31, 4)
    sketch(g, ax, ay, 9, 12, line, fill, 0, 5)
    sketch(g, bx, by, 4, 7, line, fill, 0.25)
  }
  // Moldura que contorna os índices, com rebites nas pontas e na quina livre.
  g.rect(27, 2, 22, 1, frame)
  g.rect(48, 2, 1, 53, frame)
  g.rect(2, 68, 22, 1, frame)
  g.rect(2, 16, 1, 53, frame)
  for (const [x, y] of [[26, 1], [47, 1], [47, 54], [2, 68], [23, 68], [2, 15]] as const) rivet(g, x, y)
}

/** Naipe de esmalte cravado em latão: aro rebitado e um mostrador embutido. */
function suitPlate(g: PixelGrid, suit: Suit, size: number, x: number, y: number, ink: Ink): void {
  const rows = bigSuit(suit, size)
  const on = (i: number, j: number) => (rows[j]?.[i] ?? '.') !== '.'
  const depth = (i: number, j: number) => {
    for (let d = 1; d <= 4; d++) for (let a = -d; a <= d; a++) if (!on(i + a, j - d) || !on(i + a, j + d) || !on(i - d, j + a) || !on(i + d, j + a)) return d
    return 5
  }
  const half = (size - 1) / 2
  const slots = new Map<number, [number, number, number]>()
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    if (!on(i, j)) continue
    const d = depth(i, j)
    const ch = rows[j]?.[i]
    let color: string
    if (d === 1) color = OUT
    else if (d === 2) {
      color = !on(i - 2, j - 2) ? BRASS.B : !on(i + 2, j + 2) ? BRASS.d : BRASS.b
      const a = (Math.atan2(j - half, i - half) / (Math.PI * 2)) * 10 + 10
      const slot = Math.round(a) % 10, err = Math.abs(a - Math.round(a))
      const best = slots.get(slot)
      if (!best || err < best[2]) slots.set(slot, [i, j, err])
    } else if (d === 3) color = mix(ink.dark, OUT, 0.35)
    else if (ch === '+') color = ink.light
    else if (ch === '-') color = ink.dark
    else color = (i - j + size * 2) % 7 === 0 && i + j < size * 0.9 ? mix(ink.body, ink.light, 0.45) : ink.body
    g.set(x + i, y + j, color)
  }
  for (const [i, j] of slots.values()) { g.set(x + i, y + j, '#fff4c8'); if (on(i + 1, j + 1)) g.set(x + i + 1, y + j + 1, BRASS.d) }
  // Mostrador: aro de latão, face de esmalte claro e ponteiros.
  const cx = x + half, cy = y + Math.round(size * (suit === 'hearts' ? 0.43 : suit === 'spades' ? 0.48 : suit === 'clubs' ? 0.5 : 0.5))
  const r = size >= 29 ? 3.6 : 2.6
  for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
    const d = Math.hypot(i, j)
    if (d > r + 2.2) continue
    g.set(cx + i, cy + j, d > r + 1.3 ? OUT : d > r + 0.4 ? (i + j < 0 ? BRASS.B : BRASS.b) : '#fbf1d8')
  }
  for (let k = 0; k < 4; k++) {
    const [dx, dy] = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const)[k] as readonly [number, number]
    g.set(cx + dx * Math.round(r), cy + dy * Math.round(r), mix('#fbf1d8', ink.dark, 0.5))
  }
  g.line(cx, cy, cx, cy - Math.round(r) + 1, ink.dark)
  g.line(cx, cy, cx + Math.round(r) - 1, cy + 1, OUT)
  g.set(cx, cy, BRASS.d)
}

const SHINE: Record<Suit, readonly (readonly [number, number])[]> = {
  spades: [[2, 2], [1, 3]], hearts: [[1, 1], [2, 1]], clubs: [[2, 0], [2, 1]], diamonds: [[3, 1], [2, 2]],
}

function pip(g: PixelGrid, suit: Suit, x: number, y: number, ink: Ink): void {
  const rows = PIPS[suit]
  g.stamp(rows, x + 1, y + 1, { '#': mix(FACE, BRASS.d, 0.4) })
  g.stamp(rows, x, y, { '#': ink.body })
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#' && (rows[j + 1]?.[i] ?? '.') === '.' && (row[i + 1] ?? '.') === '.') g.set(x + i, y + j, ink.dark) })
  const [[sx, sy], [tx, ty]] = SHINE[suit] as [[number, number], [number, number]]
  g.set(x + sx, y + sy, mix(ink.light, '#ffffff', 0.55))
  g.set(x + tx, y + ty, ink.light)
}

function court(g: PixelGrid, suit: Suit, rank: Rank, x: number, y: number, w: number, h: number): void {
  const coat = COATS[suit]
  const bg = mix('#e4cfa2', coat.c as string, 0.12)
  g.rect(x, y, w, h, bg)
  // Raios de luz e engrenagens no fundo da vitrine.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = Math.atan2(j - 14, i - (w - 1) / 2)
    if (Math.floor(((a + Math.PI) / (Math.PI * 2)) * 20) % 2 === 0) g.set(x + i, y + j, mix(bg, '#fff6dc', 0.35))
  }
  const line = mix(bg, coat.C as string, 0.4), fill = mix(bg, coat.C as string, 0.12)
  sketch(g, x + 15, y + 13, 13, 16, line, fill, 0, 6)
  sketch(g, x + 1, y + 34, 6, 9, line, fill, 0.2)
  sketch(g, x + 29, y + 36, 5, 8, line, fill, 0.1)
  const palette = { o: OUT, f: '#f6e9d8', F: '#d9bea4', r: '#e8857a', k: '#24180f', w: '#fffaf0', p: '#c84a5a', m: '#8a9bb2', M: '#56657c', n: '#c3cfdd', ...BRASS, ...coat }
  g.stamp(RELOGIO_COURTS[rank as 11 | 12 | 13], x, y, palette)
  if (rank === 13) {
    g.stamp(SCEPTER, x + 24, y + 21, palette)
    gear(g, x + 15, y + 31, 3.2, 8, brass(BRASS.B, BRASS.b, BRASS.d, coat.C as string), { hole: 0.9 })
  }
  if (rank === 11) g.stamp(KEY, x + 22, y + 11, palette)
}

/** Ás: engrenagem grande de latão e as doze horas em volta. */
function ace(g: PixelGrid, _suit: Suit, ink: Ink): void {
  const cx = 25, cy = 35
  gear(g, cx, cy, 15.5, 18, (p, dx, dy) => {
    if (p === 'edge') return mix(FACE, OUT, 0.55)
    if (p === 'tooth') return mix(FACE, BRASS.b, 0.75)
    return dx + dy < -8 ? mix(FACE, BRASS.B, 0.8) : mix(FACE, BRASS.b, 0.55)
  }, { spokes: 6, hole: 2, rim: 4, phase: 0.1 })
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    const long = k % 3 === 0
    const r0 = long ? 18.6 : 19.4
    g.line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * 20.4, cy + Math.sin(a) * 20.4, long ? ink.body : mix(FACE, ink.body, 0.6))
  }
}

/** Verso: mostrador com ponteiros e o maquinário à mostra, nas cores do tema. */
function back(colors: { base: string; deep: string; line: string; edge: string }, base: (face: string, edge: string, shade: string) => PixelGrid): PixelGrid {
  const g = base(colors.base, colors.edge, colors.deep)
  const { w, h } = g
  const cx = 25, cy = 35
  const soft = mix(colors.base, colors.deep, 0.6)
  for (let y = 6; y < h - 6; y++) for (let x = 6; x < w - 6; x++) if ((x + y) % 6 === 0 && (x - y) % 6 === 0) g.set(x, y, soft)
  g.frame(3, 3, w - 6, h - 6, colors.line)
  g.frame(5, 5, w - 10, h - 10, colors.deep)
  const theme = brass(mix(colors.line, colors.edge, 0.5), colors.line, mix(colors.line, colors.deep, 0.5), colors.deep, colors.deep)
  // Engrenagens nos cantos e duas de latão no eixo.
  for (const [x, y] of [[9, 9], [41, 9], [9, 61], [41, 61]] as const) gear(g, x, y, 4, 8, theme, { hole: 1, phase: x * 0.1 })
  // Argola de relógio de bolso no alto e uma engrenagem de latão embaixo.
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
    const d = Math.hypot(i, j * 1.1)
    if (d <= 4.3 && d > 1.9) g.set(cx + i, 9 + j, d > 3.5 || d < 2.6 ? OUT : i + j < 0 ? BRASS.B : BRASS.b)
  }
  gear(g, cx, 61, 3.5, 8, brass(BRASS.B, BRASS.b, BRASS.d, OUT), { hole: 0.9 })
  // Caixa e aro de latão.
  for (let j = -22; j <= 22; j++) for (let i = -22; i <= 22; i++) {
    const d = Math.hypot(i, j)
    if (d > 21.4) continue
    const s = i + j
    const color = d > 20.4 ? OUT : d > 18.4 ? (s < -6 ? BRASS.B : s > 6 ? BRASS.d : BRASS.b) : d > 17.6 ? OUT : colors.deep
    g.set(cx + i, cy + j, color)
  }
  // Coroa de dar corda no alto da caixa.
  g.rect(cx - 2, cy - 24, 5, 3, OUT)
  g.rect(cx - 1, cy - 23, 3, 1, BRASS.B)
  // Maquinário visível na metade de baixo.
  gear(g, cx - 5, cy + 7, 6, 10, brass(BRASS.B, BRASS.b, BRASS.d, colors.deep), { spokes: 4, hole: 1, phase: 0.3 })
  const inner = brass(mix(colors.line, colors.edge, 0.5), colors.line, mix(colors.line, colors.deep, 0.5), colors.deep, OUT)
  gear(g, cx + 6, cy + 9, 4.5, 8, inner, { hole: 1 })
  gear(g, cx + 8, cy - 1, 3, 7, inner, { hole: 0.8 })
  // Marcas das horas e o anel dos minutos.
  for (let k = 0; k < 60; k++) {
    const a = (k / 60) * Math.PI * 2 - Math.PI / 2
    if (k % 5 !== 0) { if (k % 2 === 0) g.set(Math.round(cx + Math.cos(a) * 16.6), Math.round(cy + Math.sin(a) * 16.6), mix(colors.deep, colors.edge, 0.45)); continue }
    const r0 = k % 15 === 0 ? 13.2 : 14.6
    g.line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * 16.6, cy + Math.sin(a) * 16.6, colors.edge)
  }
  // Ponteiros às dez e dez, com contorno.
  const hand = (angle: number, len: number, color: string) => {
    const a = (angle / 12) * Math.PI * 2 - Math.PI / 2
    const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len
    for (const [ox, oy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) g.line(cx + ox, cy + oy, ex + ox, ey + oy, OUT)
    g.line(cx, cy, ex, ey, color)
  }
  hand(10, 9, BRASS.B)
  hand(2, 13, colors.edge)
  g.rect(cx - 1, cy - 1, 3, 3, BRASS.b)
  g.set(cx, cy, OUT)
  return g
}

export const RELOGIO: DeckArt = {
  skin: {
    name: 'Relojoaria', face: FACE, edge: '#f8ecd2', shade: SHADE, web: '#cdb27f', panel: '#d8c08f', dots: '#d8c08f',
    ink: {
      spades: { body: '#22365f', light: '#5a7ab4', dark: '#121d36' },
      clubs: { body: '#1e5e45', light: '#4f9a78', dark: '#103527' },
      hearts: { body: '#a51f3c', light: '#e2627c', dark: '#640f21' },
      diamonds: { body: '#b4520f', light: '#ee934f', dark: '#703008' },
    },
  },
  under: (g, _suit, _rank, compact) => { under(g, compact) },
  suit: suitPlate,
  pip,
  court,
  ace,
  back,
}
