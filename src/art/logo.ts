import { bigSuit } from './glyphs.ts'
import { PixelGrid } from './pixelGrid.ts'

/**
 * Marca desenhada à mão na mesma grade das cartas. Duas linhas: SPIDER e ARCADE,
 * em que o segundo "A" é a Aranha de Espadas, a mascote que também vira o favicon.
 * As hastes do P e do R terminam em presas.
 */
export interface LogoInk { readonly light: string; readonly base: string; readonly mid: string; readonly deep: string; readonly outline: string }

const OUTLINE = '#0b0919'

export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16)
  const part = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t)
  return `#${((part(16) << 16) | (part(8) << 8) | part(0)).toString(16).padStart(6, '0')}`
}

export const logoInk = (base: string, deep: string): LogoInk =>
  ({ light: mix(base, '#ffffff', 0.62), base, mid: mix(base, deep, 0.42), deep: mix(deep, OUTLINE, 0.12), outline: OUTLINE })

const LETTERS = {
  A: [
    '....######....', '...########...', '..##########..', '.############.', '#####....#####', '#####....#####', '#####....#####', '#####....#####',
    '##############', '##############', '##############', '#####....#####', '#####....#####', '#####....#####', '#####....#####', '#####....#####',
  ],
  S: [
    '..###########.', '.#############', '##############', '#####.....####', '#####.........', '#####.........', '############..', '#############.',
    '.#############', '..############', '.........#####', '.........#####', '####.....#####', '##############', '#############.', '.###########..',
  ],
  P: [
    '############..', '#############.', '##############', '##############', '#####....#####', '#####....#####', '#####....#####', '##############',
    '##############', '#############.', '############..', '#####.........', '#####.........', '#####.........', '#####.........', '#####.........',
    '.####.........', '.###..........', '..##..........', '..#...........',
  ],
  I: Array.from({ length: 16 }, () => '######'),
  D: [
    '###########...', '############..', '#############.', '##############', '#####...######', '#####....#####', '#####....#####', '#####....#####',
    '#####....#####', '#####....#####', '#####....#####', '#####...######', '##############', '#############.', '############..', '###########...',
  ],
  E: [
    '##############', '##############', '#############.', '#####.........', '#####.........', '#####.........', '###########...', '############..',
    '############..', '###########...', '#####.........', '#####.........', '#####.........', '#############.', '##############', '##############',
  ],
  R: [
    '############..', '#############.', '##############', '##############', '#####....#####', '#####....#####', '#####....#####', '##############',
    '#############.', '############..', '#############.', '#####..######.', '#####...#####.', '#####....#####', '#####....#####', '#####....#####',
    '.####.....####', '.###......###.', '..##......##..', '..#.......#...',
  ],
  C: [
    '..###########.', '.#############', '##############', '##############', '#####.....####', '#####.........', '#####.........', '#####.........',
    '#####.........', '#####.........', '#####.........', '#####.....####', '##############', '##############', '.#############', '..###########.',
  ],
} as const satisfies Record<string, readonly string[]>

export type LogoLetter = keyof typeof LETTERS

/** Margem do contorno e altura da lateral em relevo. */
const EDGE = 1
const DEPTH = 3
const CAP = 16

type Mask = (x: number, y: number) => boolean

/** Relevo de fliperama: luz no topo, duas faixas com transição pontilhada, lateral e contorno. */
function emboss(inside: Mask, w: number, h: number, ink: LogoInk): PixelGrid {
  const g = new PixelGrid(w + EDGE * 2, h + DEPTH + EDGE * 2)
  const solid: Mask = (x, y) => Array.from({ length: DEPTH + 1 }, (_, d) => d).some((d) => inside(x, y - d))
  for (let y = -EDGE; y < h + DEPTH + EDGE; y++) {
    for (let x = -EDGE; x < w + EDGE; x++) {
      let color: string | null = null
      if (inside(x, y)) {
        if (!inside(x, y - 1) || (!inside(x - 1, y) && y < CAP * 0.5)) color = ink.light
        else if (y >= 11 || (y === 9 && (x & 1) === 0) || (y === 10 && (x & 1) === 1)) color = ink.mid
        else color = ink.base
      } else if (solid(x, y)) color = ink.deep
      else if ([[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([i, j]) => solid(x + (i as number), y + (j as number)))) color = ink.outline
      if (color) g.set(x + EDGE, y + EDGE, color)
    }
  }
  return g
}

/** A linha de cima é larga e a de baixo estreita, para as duas fecharem na mesma largura. */
const WIDTH = { 0: 17, 1: 12 } as const
function shape(letter: LogoLetter, row: 0 | 1): readonly string[] {
  if (letter === 'I') return LETTERS.I
  const extra = WIDTH[row] - 14
  // Estica ou encolhe só o miolo: hastes e cantos continuam como foram desenhados.
  return LETTERS[letter].map((r) => (extra > 0 ? r.slice(0, 7) + (r[7] ?? '.').repeat(extra) + r.slice(7) : r.slice(0, 7 + extra) + r.slice(7)))
}

export function drawLetter(letter: LogoLetter, row: 0 | 1, ink: LogoInk): PixelGrid {
  const rows = shape(letter, row)
  return emboss((x, y) => rows[y]?.[x] === '#', rows[0]?.length ?? 0, rows.length, ink)
}

export type SpiderPose = 'rest' | 'step' | 'blink'
export const SPIDER_W = 43
export const SPIDER_H = 27

/** Pernas do lado direito: quadril, joelho e pé, relativos ao eixo e ao topo. */
const LEGS = [
  [[6, 10], [11, 2], [14, 7]],
  [[8, 12], [16, 6], [20, 14]],
  [[8, 14], [15, 12], [18, 21]],
  [[6, 16], [10, 17], [12, 24]],
] as const

export function drawSpider(ink: LogoInk, pose: SpiderPose = 'rest'): PixelGrid {
  const g = new PixelGrid(SPIDER_W, SPIDER_H)
  const c = (SPIDER_W - 1) / 2
  const legs = new PixelGrid(SPIDER_W, SPIDER_H)
  LEGS.forEach((leg, i) => {
    for (const side of [-1, 1]) {
      const lift = pose === 'step' && (i % 2 === 0) === (side > 0) ? -1 : 0
      const [hip, knee, foot] = leg.map(([x, y], j) => [c + side * x, y + 1 + (j > 0 ? lift : 0)] as const) as [readonly [number, number], readonly [number, number], readonly [number, number]]
      for (const [dx, dy] of [[0, 0], [side * -1, 0], [0, 1]] as const) {
        legs.line(hip[0] + dx, hip[1] + dy, knee[0] + dx, knee[1] + dy, ink.mid)
        legs.line(knee[0] + dx, knee[1] + dy, foot[0] + (dy === 1 ? 0 : dx), foot[1], ink.mid)
      }
      legs.set(knee[0], knee[1], ink.light)
      legs.set(knee[0] - side, knee[1], ink.light)
    }
  })
  const body = bigSuit('spades', 21)
  const at = (x: number, y: number) => body[y - 1]?.[x - (c - 10)] ?? '.'
  const filled: Mask = (x, y) => at(x, y) !== '.' || (legs.data[(y * SPIDER_W + x) * 4 + 3] ?? 0) > 0
  for (let y = 0; y < SPIDER_H; y++) {
    for (let x = 0; x < SPIDER_W; x++) {
      const at4 = (y * SPIDER_W + x) * 4
      const tone = at(x, y)
      if (tone !== '.') g.set(x, y, tone === '+' ? ink.light : tone === '-' ? ink.mid : ink.base)
      else if (legs.data[at4 + 3]) g.data.set(legs.data.subarray(at4, at4 + 4), at4)
      else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => {
        const nx = x + (i as number), ny = y + (j as number)
        return nx >= 0 && nx < SPIDER_W && ny >= 0 && ny < SPIDER_H && filled(nx, ny)
      })) g.set(x, y, ink.outline)
    }
  }
  eyes(g, c, 11, pose === 'blink')
  return g
}

/** Dois olhos grandes, dois pequenos e as presas. */
function eyes(g: PixelGrid, c: number, y: number, closed: boolean): void {
  for (const side of [-1, 1]) {
    const x = side < 0 ? c - 6 : c + 2
    if (closed) g.rect(x, y + 3, 5, 1, OUTLINE)
    else {
      g.rect(x, y, 5, 5, OUTLINE)
      g.rect(x, y, 5, 4, '#ffffff')
      g.rect(side < 0 ? x + 2 : x + 1, y + 1, 2, 3, OUTLINE)
      g.set(x, y, OUTLINE)
      g.set(x + 4, y, OUTLINE)
    }
    g.set(c + side * 2, y - 3, '#ffffff')
    g.rect(c + side * 2, y + 6, 1, 2, '#ffffff')
  }
}

/** Posição de cada peça na arte completa, em pixels da grade. */
export interface LogoPiece { readonly id: string; readonly letter: LogoLetter | null; readonly row: 0 | 1; readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export const LOGO_W = 104
export const LOGO_H = 46

const GAP = 2
export const LOGO: readonly LogoPiece[] = (() => {
  const pieces: LogoPiece[] = []
  const place = (letters: readonly LogoLetter[], row: 0 | 1, from: number, y: number) => {
    let x = from
    for (const letter of letters) {
      const rows = shape(letter, row)
      const w = rows[0]?.length ?? 0
      pieces.push({ id: `${row}${letter}`, letter, row, x, y, w: w + EDGE * 2, h: rows.length + DEPTH + EDGE * 2 })
      x += w + GAP
    }
  }
  place(['S', 'P', 'I', 'D', 'E', 'R'], 0, 0, 0)
  place(['A', 'R', 'C'], 1, 0, 24)
  pieces.push({ id: 'spider', letter: null, row: 1, x: 37, y: 20, w: SPIDER_W, h: SPIDER_H })
  place(['D', 'E'], 1, 76, 24)
  return pieces
})()

/** A mesma marca em uma linha só, para o placar. */
export const LOGO_LINE: readonly LogoPiece[] = LOGO.map((p) => (p.row === 0 ? { ...p, y: 3 } : { ...p, x: p.x + LOGO_W, y: p.letter ? 3 : 0 }))

/** Mascote reduzida, redesenhada para caber em 16 px. */
export const TINY_SPIDER: readonly string[] = [
  '................',
  '.......++.......',
  '......+###......',
  '..+...+###...+..',
  '.#.#.+#####.#.#.',
  '#..#.######.#..#',
  '#...########...#',
  '..##wwo##oww##..',
  '.#.#wwo##oww#.#.',
  '#..##########..#',
  '#.#.########.#.#',
  '.#..##.##.##..#.',
  '.#.#...##...#.#.',
  '...#..####..#...',
  '...#........#...',
  '................',
]
