import type { Rank, Suit } from '../game/types.ts'
import { bigSuit, PIPS } from './glyphs.ts'
import { mix } from './logo.ts'
import type { PixelGrid } from './pixelGrid.ts'

/**
 * Arte do baralho Neon: placa de circuito apagada, naipes em tubo de luz e
 * uma corte de robôs. Cada linha é a metade esquerda, encostada no eixo.
 *
 * o tubo aceso · l luz forte · b lataria · B lataria clara · k visor apagado
 * e olho (segunda cor) · E brilho do olho · p segunda cor
 */
const KING = [
  '.........l', 'l.......ol', 'o...l...ol', 'oo..o..obl', 'obo.oo.obo', 'obboobbobl', 'obbebbbbee', 'obbbbbbbbe', 'oooooooooo',
  'obBBBBBBBBBB', 'obbbbbbbbbbb', 'oobbbbbbbbbbb', 'oBoboooooooooo', 'oBobokkkkkkkkk', 'obobokeeeekkkk', 'obobokeEEeekkk', 'obobokkeeeekkk', 'obobokkkkkkkkk', 'oooboooooooooo',
  'obbbbbbbbbbb', 'obBbbbbbbbbb', 'obbbolololol', 'obbbolololol', 'obbbbooooooo', '.obbbbbbbbbb', '..ooooooooo', '....obBbbBb', '....obbbbbb',
  '..oooooooooooo', '.obBBBBBBBBBBBB', 'obBbbbbbbbbbbbbb', 'oBbbooooobbbbbbb', 'obboppppobbbbooo', 'obbopEppobbbokke', 'obboppppobbokkeE', 'obbbooooobbokeEE', 'obbbbbbbbbbokkeE', 'obBbbbbbbbbbokke', 'obBbbolololobooo', 'obBbbbbbbbbbbbbb', 'oooooooooooooooo',
]
const QUEEN = [
  '', 'ee', 'eEe........', '.eo.......o', '..oo.....obl', '...oo...oobl', '....oooobbbe', '..ooppppoobb', '.opppppppooo', 'oppPPPPPppoo',
  'opPPpppppppooo', 'opPpppppoooobbb', 'opPppppobbbbbbb', 'oPppppobBBbbbbb', 'oPpppobbbbbbbbb', 'oPpppobkkkkkbbb', 'oPppobkklllkkbb', 'oPppobklEelkkbb', 'oPppobkleelkkbb', 'oPppobbkkkkkbbb', 'opppobeebbbbbbb',
  'opppoobeebbbbbl', 'oppppobbbbbbbll', 'oppppoobbbbbbbl', 'opPppppobbbbbbb', 'oppPpppoobbbbbb', '.oppppoo.oooooo', '..oooo....obBbb', '.........oobbbb',
  '.....oooooeeeeee', '...oobBBBBBeEeee', '..obBbbbbbbbeeee', '.obBbbbbbbbbbboo', '.obbbbobbbbbbobb', 'obBbbbboobbboblb', 'obBbbbbbboooobbl', 'obbbbbbbbbbbobbb', 'oBbbbbbbbbbbbobb', 'oBbbpppppbbbbobb', 'oBbbbbbbbbbbbobb', 'oooooooooooooooo',
]
const JACK = [
  '', '', '', '........oo', '......oobB', '....oobbbB', '...obbbbbb', '..obBbbbooo', '.obBbbooppp', '.obbbopPPPP', 'obBbopPpppp', 'obbbopppppp', 'obbopppoooo', 'obbooooobbbb',
  'oobbbbbbbooo', 'oBobbbbookkkk', 'obobbbokkkkkk', 'obobbokkkeeee', 'obobbokkeeEEE', 'obobbokkeeEEk', 'obobbokkeeEEE', 'oobobbokkkeeee', '.oobbbokkkkkk', '..obbbbookkkk', '..obBbbbbooo', '..obbbbbbbbb', '...obbbooolo', '....obbbbbbb', '.....ooooooo', '.......obBbb',
  '...ooooooooooo', '..oppppppppppppp', '.opPPPPPPPPPPPPP', '.oppppooooopppp', 'obbooobBBbbooooo', 'obBbbbbbbbbbbbbb', 'obBbbobbobbobbob', 'obBbbbbbbbbbbbbb', 'obBbbobbobbobbob', 'obBbbbbbbbbbbbbb', 'oooooooooooooooo',
]
const BOLT = ['....ll', '...ll.', '..ll..', '.llll.', '...ll.', '..ll..', '.ll...', '.l....']
const full = (rows: readonly string[], axis: number): string[] => rows.map((row) => {
  const half = row.padStart(axis, '.')
  return half + [...half.slice(0, -1)].reverse().join('')
})
export const NEON_COURTS = { 11: full(JACK.map((r) => r), 16), 12: full(QUEEN, 16), 13: full(KING, 16) } as const

const GLOW: Record<Suit, readonly [string, string]> = {
  spades: ['#39c6ff', '#ff4fb4'], hearts: ['#ff4586', '#ffd34d'], clubs: ['#5dff8f', '#b06bff'], diamonds: ['#ffb02e', '#35e0e0'],
}
const NIGHT = '#0b0a20'

/** Trilhas de circuito apagadas, com ilhas de solda. */
export function neonUnder(g: PixelGrid, suit: Suit, compact: boolean): void {
  const [tube] = GLOW[suit]
  const trace = mix(NIGHT, tube, 0.17)
  const w = g.w, h = g.h
  for (const flip of [false, true]) {
    const at = (x: number, y: number): [number, number] => (flip ? [w - 1 - x, h - 1 - y] : [x, y])
    const run = (points: readonly (readonly [number, number])[]) => {
      points.slice(1).forEach((p, i) => { const a = at(...(points[i] as [number, number])), b = at(...(p as [number, number])); g.line(a[0], a[1], b[0], b[1], trace) })
      const [x, y] = at(...(points.at(-1) as [number, number]))
      g.rect(x - 1, y - 1, 3, 3, trace)
      g.set(x, y, NIGHT)
    }
    if (compact) { run([[2, 24], [8, 24], [12, 28], [40, 28]]); continue }
    run([[2, 24], [5, 24], [9, 28], [9, 42]])
    run([[2, 30], [5, 33], [5, 50]])
    run([[26, 2], [26, 6], [30, 10], [44, 10]])
    run([[33, 2], [36, 5], [46, 5]])
  }
}

/** Tubo aceso: halo, contorno colorido, fio branco por dentro e miolo com varredura. */
export function neonSuit(g: PixelGrid, suit: Suit, size: number, x: number, y: number): void {
  const rows = bigSuit(suit, size)
  const [tube] = GLOW[suit]
  const on = (i: number, j: number) => (rows[j]?.[i] ?? '.') !== '.'
  const depth = (i: number, j: number) => {
    for (let d = 1; d <= 4; d++) for (let a = -d; a <= d; a++) if (!on(i + a, j - d) || !on(i + a, j + d) || !on(i - d, j + a) || !on(i + d, j + a)) return d
    return 5
  }
  for (let j = -2; j < size + 2; j++) for (let i = -2; i < size + 2; i++) {
    if (on(i, j)) {
      const d = depth(i, j)
      const color = d === 1 ? tube : d === 2 ? mix(tube, '#ffffff', 0.62) : d === 3 ? mix(NIGHT, tube, 0.55) : mix(NIGHT, tube, (y + j) % 3 === 0 ? 0.34 : 0.14)
      g.set(x + i, y + j, color)
      continue
    }
    const near = [1, 2].find((d) => on(i - d, j) || on(i + d, j) || on(i, j - d) || on(i, j + d))
    if (near === 1) g.set(x + i, y + j, mix(NIGHT, tube, 0.38))
    else if (near === 2 && (i + j) % 2 === 0) g.set(x + i, y + j, mix(NIGHT, tube, 0.24))
  }
}

export function neonPip(g: PixelGrid, suit: Suit, x: number, y: number): void {
  const [tube] = GLOW[suit]
  const rows = PIPS[suit]
  const halo = mix(NIGHT, tube, 0.3)
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) g.stamp(rows, x + dx, y + dy, { '#': halo })
  g.stamp(rows, x, y, { '#': tube })
  g.rect(x + 2, y + 2, 3, 2, mix(tube, '#ffffff', 0.7))
}

/** Sol de varredura e chão em perspectiva atrás do robô. */
export function neonCourt(g: PixelGrid, suit: Suit, rank: Rank, x: number, y: number, w: number, h: number): void {
  const [tube, second] = GLOW[suit]
  g.rect(x, y, w, h, '#0d0b26')
  const mid = x + (w - 1) / 2
  for (let j = 0; j < 27; j++) for (let i = 0; i < w; i++) {
    const d = Math.hypot(i - (w - 1) / 2, j - 15)
    if (d < 14 && !(j > 12 && j % 4 === 0)) g.set(x + i, y + j, mix('#120e33', second, 0.1 + j * 0.011))
  }
  const floor = mix('#0d0b26', tube, 0.4)
  for (const j of [27, 30, 34, 39]) g.rect(x, y + j, w, 1, floor)
  for (const k of [-28, -17, -9, -3, 3, 9, 17, 28]) {
    for (let j = 27; j < h; j++) {
      const px = Math.round(mid + k * (0.45 + (0.55 * (j - 27)) / (h - 28)))
      if (px >= x && px < x + w) g.set(px, y + j, floor)
    }
  }
  const palette = {
    o: tube, l: '#ffffff', b: mix('#14123a', tube, 0.16), B: mix('#14123a', tube, 0.42), k: '#05040f', e: second, E: mix(second, '#ffffff', 0.7), p: mix('#14123a', second, 0.5), P: mix('#14123a', second, 0.85),
  }
  g.stamp(NEON_COURTS[rank as 11 | 12 | 13], x, y, palette)
  if (rank === 11) g.stamp(BOLT, x + 24, y + 2, { l: palette.E })
}

const SPIDER = [
  '..l.............l..', '.l.l...........l.l.', 'l...l..wwwww..l...l', '.....lwwwwwwwl.....', '..lllwwkwwwkwwlll..', '.l...lwwwwwwwl...l.', 'l...l..wwwww..l...l', '...l...........l...', '..l.............l..',
]

/** Verso: sol e chão em perspectiva na cor do tema, repetidos de cabeça para baixo. */
export function neonBack(g: PixelGrid, line: string, accent: string): void {
  const { w, h } = g
  const cx = (w - 1) / 2, cy = (h - 1) / 2
  const soft = mix(NIGHT, line, 0.45)
  for (const flip of [false, true]) {
    const set = (px: number, py: number, color: string) => { if (flip) g.set(w - 1 - px, h - 1 - py, color); else g.set(px, py, color) }
    for (let j = 5; j < cy - 9; j++) for (let i = 5; i < w - 5; i++) if ((i * 7 + j * 13) % 53 === 0) set(i, j, soft)
    for (let j = -15; j <= 0; j++) for (let i = -15; i <= 15; i++) {
      if (Math.hypot(i, j) > 15.2 || (j > -11 && (j + 12) % 3 === 0)) continue
      set(cx + i, cy - 8 + j, mix(accent, mix(line, NIGHT, 0.45), (j + 15) / 15))
    }
    for (let i = 5; i < w - 5; i++) set(i, cy - 7, line)
  }
  // Faixa central: aranha de luz.
  g.stamp(SPIDER, cx - 9, cy - 4, { l: line, w: '#ffffff', k: NIGHT })
  g.frame(3, 3, w - 6, h - 6, line)
  for (const [x, y] of [[3, 3], [w - 8, 3], [3, h - 8], [w - 8, h - 8]] as const) g.frame(x, y, 5, 5, accent)
}
