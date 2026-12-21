import type { Rank, Suit } from '../game/types.ts'

/** Numerais desenhados para o baralho: traço de 2 px, altura 9. */
export const RANK_GLYPHS: Record<Rank, readonly string[]> = {
  1: ['..###..', '.#####.', '##...##', '##...##', '#######', '#######', '##...##', '##...##', '##...##'],
  2: ['.#####.', '#######', '##...##', '.....##', '..#####', '.####..', '###....', '#######', '#######'],
  3: ['.#####.', '#######', '##...##', '....##.', '..####.', '.....##', '##...##', '#######', '.#####.'],
  4: ['...###.', '..####.', '.##.##.', '##..##.', '##..##.', '#######', '#######', '....##.', '....##.'],
  5: ['#######', '#######', '##.....', '######.', '#######', '.....##', '##...##', '#######', '.#####.'],
  6: ['.#####.', '#######', '##.....', '######.', '#######', '##...##', '##...##', '#######', '.#####.'],
  7: ['#######', '#######', '.....##', '....##.', '....##.', '...##..', '...##..', '..##...', '..##...'],
  8: ['.#####.', '#######', '##...##', '##...##', '.#####.', '##...##', '##...##', '#######', '.#####.'],
  9: ['.#####.', '#######', '##...##', '##...##', '#######', '.######', '.....##', '#######', '.#####.'],
  10: ['.##..####.', '###.######', '.##.##..##', '.##.##..##', '.##.##..##', '.##.##..##', '.##.##..##', '.##.######', '.##..####.'],
  11: ['...####', '...####', '.....##', '.....##', '.....##', '.....##', '##...##', '#######', '.#####.'],
  12: ['.#####.', '#######', '##...##', '##...##', '##...##', '##.#.##', '##.####', '#######', '.####.#'],
  13: ['##...##', '##..###', '##.###.', '#####..', '####...', '#####..', '##.###.', '##..###', '##...##'],
}

export const PIPS: Record<Suit, readonly string[]> = {
  spades: ['...#...', '..###..', '.#####.', '#######', '#######', '##.#.##', '..###..'],
  hearts: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
  clubs: ['..###..', '..###..', '##.#.##', '#######', '##.#.##', '...#...', '..###..'],
  diamonds: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
}

/** Formas implícitas em coordenadas −1..1, rasterizadas em qualquer tamanho ímpar. */
const inCircle = (x: number, y: number, cx: number, cy: number, r: number) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r
const inHeart = (x: number, y: number) =>
  inCircle(x, y, -0.48, -0.38, 0.52) || inCircle(x, y, 0.48, -0.38, 0.52) || (y >= -0.3 && Math.abs(x) <= 1.02 * (1 - (y + 0.3) / 1.3) ** 0.8)
const inStem = (x: number, y: number) => y > 0.25 && Math.abs(x) <= 0.1 + Math.max(0, y - 0.45) ** 1.6 * 0.95

export const SHAPES: Record<Suit, (x: number, y: number) => boolean> = {
  hearts: inHeart,
  spades: (x, y) => inHeart(x, -(y + 0.16) * 1.12) || inStem(x, y),
  diamonds: (x, y) => Math.abs(x) * 1.18 + Math.abs(y) <= 1.02,
  clubs: (x, y) =>
    inCircle(x, y, 0, -0.5, 0.46) || inCircle(x, y, -0.54, 0.14, 0.46) || inCircle(x, y, 0.54, 0.14, 0.46)
    || (Math.abs(x) < 0.25 && y > -0.3 && y < 0.2) || inStem(x, y),
}

/** Naipe grande com volume: '#' corpo, '+' luz no alto à esquerda, '-' sombra embaixo à direita. */
export function bigSuit(suit: Suit, size: number): string[] {
  return shadeShape(SHAPES[suit], size)
}

/** Qualquer forma em coordenadas −1..1, com o mesmo volume dos naipes grandes. */
export function shadeShape(inside: (x: number, y: number) => boolean, size: number): string[] {
  const half = (size - 1) / 2
  const test = (i: number, j: number) => inside((i - half) / half, (j - half) / half)
  return Array.from({ length: size }, (_, j) =>
    Array.from({ length: size }, (_, i) => {
      if (!test(i, j)) return '.'
      if (!test(i + 1, j + 1) || !test(i + 2, j + 2)) return '-'
      if (test(i - 1, j - 1) && !test(i - 3, j - 3) && j < half) return '+'
      return '#'
    }).join(''))
}
