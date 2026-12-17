import type { Rank, Suit } from '../game/types.ts'
import { bigSuit, PIPS } from './glyphs.ts'
import { mix } from './logo.ts'
import type { PixelGrid } from './pixelGrid.ts'

/**
 * Arte do baralho Gatos: papel em tom pastel por naipe e uma corte felina.
 * Cada linha é a metade esquerda, encostada no eixo.
 *
 * o contorno · f/F pelo e sombra · s listra · w focinho · p rosa · b rubor
 * k olho · i íris · x brilho · g/G ouro · j joia · c/C tecido · m mancha do arminho
 */
const KING = [
  '', 'o......o', '.o.....oo...og', '.oo....ogo.ogj', 'offo...oggoggg', 'offfo..ogjgggj', 'offffoooGGGGGG', 'offppffooooooo', 'ofppppffffssfs', 'ofpppfffffssfs', 'offpffffffsffs', 'offffffffffffff', 'offffffffffffff', 'ofssffkkkffffff', 'offfffkxkffffff', 'ofssffkkkffffff', 'offffffkffffwww', 'ofbbbffffffwwpp', 'ofbbbfffffwwwwp', 'offfffffwwwwwwo', 'offffwwwwwwowwo', '.offwwwwwwwwoow', '..ofwwwwwwwwwww', '..oowwwwwwwwwww', '....oowwwwwwwww',
  '...ooowowwwwwww', '..owwwwoowwwwww', '.owwmwwwwoowwwww', 'owwwwwwmwwwoowww', 'ooowmwwwwwmwwooo', 'occoowwwwwwwwwgg', 'occccooowmwwwggj', 'occccccooowwwggj', 'occCcccccooooogg', 'occCccccccccofff', 'occCccgccccoffff', 'occCccccccoffFff', 'occCccccccoffFff', 'occCccgcccoffFff', 'occCccccccoffFff', 'oooooooooooooooo',
]
const QUEEN = [
  '', '', '.............oo', '.oo.........ogj', 'offo.....oo.ogj', 'offfo....ogoogg', 'offffo...oggggG', 'ofppffoooGgjggG', 'ofpppfffoooGGGG', 'ofpppffffffoooo', 'offppffffffffff', 'offffffffffffff', 'offffffffffffff', 'offfkfkkkffffff', 'offffkiiikfffff', 'offfkkixikfffff', 'offffkiiikfffff', 'offfffkkkffffww', 'offbbbfffffwwpp', 'oofbbbffffwwwwp', '.offffffwwwwwwo', 'ooffffwwwwwowwo', 'offfffwwwwwwoow', '.oofffFwwwwwwww', '...ooffFFwwwwww', '.....ooooFFFFFF',
  '.......offooooo', '....ooojffffFFF', '..occccojjfffff', '.occCccccojjjfff', 'occCccccccooojjj', 'occccccccccccojg', 'occCcccccccccojg', 'oCccccwccccwccoj', 'oCcccwwwccwwwcco', 'oCccccwccccwcccc', 'oCcccccccccccccc', 'oCccwccccwccccwc', 'oCcwwwccwwwccwww', 'oCccwccccwccccwc', 'oooooooooooooooo',
]
const JACK = [
  '', '', '', '', '..........ooooo', '.o......oocccCC', '.oo...ooccccccc', 'offo.occcCccccc', 'offfocccCcccccc', 'offffoccccccccc', 'ofppfoogggggggg', 'ofpppffoooooooo', 'ofpppffffffffff', 'offpfffffffffff', 'offffffffffffff', 'offffffffffffff', 'offffooooffffff', 'offfokiiikfffff', 'offffkixikfffff', 'offffkiiikfffff', 'offfffkkkffffww', 'ofbbbffffffwwpp', 'ofbbbfffffwwwwp', 'offfffffwwwwwwo', '.offfffwwwwowwo', '..offffwwwwwoow', '...ooffffwwwppw', '.....oooooowwpp', '..oooggggggooooo', '.ogggGGGGggggggg', '.oggGggggGGGGGGG', '.ooggggggggggggg', 'occoooogggoooooo', 'occCcccoGgoccccc', 'occCcccogggocccc', 'occCcccoGggocccj', 'occCcccogggocccc', 'occCccccoooccccj', 'occCcccccccccccc', 'occCcccccccccccj', 'oooooooooooooooo',
]
const YARN = ['..ooo..', '.oyYyo.', 'oyyYyYo', 'oYyyYyo', 'oyYYyyo', '.oyyYo.', '..ooo..', '...o...', '...G...', '...G...', '...G...', '...G...', '...G...', '...G...', '...G...']
const BOW = ['ooo...ooo', 'oyyo.oyyo', 'oyYyoyYyo', 'oyyYoYyyo', 'oyyo.oyyo', 'ooo...ooo']
const FISH = ['o...ooo..', 'oyoyyyyo.', '.oyyyykyo', 'oyoyYYyo.', 'o...ooo..']
const full = (rows: readonly string[]): string[] => rows.map((row) => {
  const half = row.padStart(16, '.')
  return half + [...half.slice(0, -1)].reverse().join('')
})
export const CAT_COURTS = { 11: full(JACK), 12: full(QUEEN), 13: full(KING) } as const

/** Papel de cada naipe: dá para separar as cartas pela cor da folha. */
export const CAT_PAPER: Record<Suit, { readonly face: string; readonly edge: string; readonly shade: string; readonly dot: string }> = {
  spades: { face: '#ddd6f7', edge: '#f7f3ff', shade: '#b8addf', dot: '#d0c7f1' },
  hearts: { face: '#ffd3df', edge: '#fff2f5', shade: '#eba6ba', dot: '#ffc4d4' },
  clubs: { face: '#c9efdc', edge: '#effdf5', shade: '#96cfb3', dot: '#b8e6ce' },
  diamonds: { face: '#ffe2b8', edge: '#fff7e6', shade: '#e6bb7f', dot: '#ffd7a1' },
}
const OUTLINE = '#3a2b4d'
const COATS: Record<Suit, Readonly<Record<string, string>>> = {
  spades: { f: '#5d5a78', F: '#45425e', s: '#3c3954', i: '#ffd75e', c: '#7a5fd0', C: '#5a44a6', y: '#ff8fb0', Y: '#d9638b' },
  hearts: { f: '#fffaf4', F: '#e6d3d3', s: '#f0c9cf', i: '#58c4ec', c: '#ef5f8c', C: '#c13f6c', y: '#7fd0f0', Y: '#4b9ec9' },
  clubs: { f: '#b59c82', F: '#8e765f', s: '#6f5944', i: '#7fdc6e', c: '#35a07c', C: '#23775b', y: '#ffcf5c', Y: '#d79b30' },
  diamonds: { f: '#f5a04e', F: '#cf7a30', s: '#c4631f', i: '#62d3b4', c: '#3b86c8', C: '#2a639a', y: '#f06c5d', Y: '#bd4339' },
}

const PAW = ['..#.#..', '#.#.#.#', '#.....#', '..###..', '.#####.', '..#.#..']

export function catUnder(g: PixelGrid, suit: Suit): void {
  const { dot } = CAT_PAPER[suit]
  for (let y = 4; y < g.h - 4; y++) for (let x = 3; x < g.w - 3; x++) {
    const row = Math.floor(y / 6)
    if (y % 6 < 2 && (x + (row % 2) * 4) % 8 < 2) g.set(x, y, dot)
  }
}

/** Naipe com orelhas, carinha e bigodes. */
export function catSuit(g: PixelGrid, suit: Suit, size: number, x: number, y: number, fill: Readonly<Record<string, string>>): void {
  const body = fill['#'] as string
  const mid = x + (size - 1) / 2
  const face = suit === 'spades' ? 0.56 : suit === 'hearts' ? 0.4 : suit === 'clubs' ? 0.5 : 0.5
  const tip = suit === 'spades' ? 0.24 : suit === 'diamonds' ? 0.23 : suit === 'clubs' ? 0.02 : -0.03
  const gap = suit === 'spades' ? 0.31 : suit === 'diamonds' ? 0.27 : suit === 'clubs' ? 0.19 : 0.3
  for (const s of [-1, 1]) {
    const ex = Math.round(mid + s * size * gap), ey = Math.round(y + size * tip)
    for (let j = 0; j < 8; j++) {
      const half = Math.ceil(j / 2)
      g.rect(ex - half, ey + j - 2, half * 2 + 1, 1, body)
      if (j > 2 && j < 7) g.rect(ex - Math.max(0, half - 2), ey + j - 2, Math.max(0, half - 2) * 2 + 1, 1, '#ffb3c6')
    }
  }
  g.stamp(bigSuit(suit, size), x, y, fill)
  const cy = Math.round(y + size * face)
  for (const s of [-1, 1]) {
    g.rect(mid + s * 5 - 1, cy - 2, 3, 4, '#fffaf4')
    g.rect(mid + s * 5 - (s < 0 ? 0 : 1), cy - 1, 2, 3, OUTLINE)
    g.rect(mid + s * 8 - 1, cy + 3, 3, 1, '#ff9db8')
    g.rect(mid + s * 2, cy + 4, 1, 1, '#fffaf4')
    g.set(mid + s, cy + 5, '#fffaf4')
    g.set(mid + s * 3, cy + 3, '#fffaf4')
  }
  g.rect(mid - 1, cy + 2, 3, 1, '#ffb3c6')
  g.rect(mid, cy + 3, 1, 2, '#fffaf4')
}

export function catPip(g: PixelGrid, suit: Suit, x: number, y: number, body: string, light: string): void {
  // Sombra clara por baixo, como adesivo colado no papel.
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1]] as const) g.stamp(PIPS[suit], x + dx, y + dy, { '#': CAT_PAPER[suit].edge })
  g.stamp(PIPS[suit], x, y, { '#': body })
  g.set(x + 2, y + 2, light)
}

export function catCourt(g: PixelGrid, suit: Suit, rank: Rank, x: number, y: number, w: number, h: number): void {
  const paper = CAT_PAPER[suit]
  const coat = COATS[suit]
  g.rect(x, y, w, h, mix(paper.face, paper.shade, 0.75))
  // Raios de sol suaves atrás do gato.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = Math.atan2(j - 20, i - (w - 1) / 2)
    if (Math.floor(((a + Math.PI) / (Math.PI * 2)) * 16 + 0.5) % 2 === 0) g.set(x + i, y + j, mix(paper.edge, paper.shade, 0.3))
  }
  const palette = { o: OUTLINE, w: '#fffaf4', p: '#ff9db8', b: '#ff9db8', k: '#2a1f3a', x: '#ffffff', g: '#ffd05c', G: '#cf8f2e', j: '#ef5f8c', m: '#3a2b4d', ...coat }
  g.stamp(CAT_COURTS[rank as 11 | 12 | 13], x, y, palette)
  if (rank === 13) g.stamp(YARN, x + 23, y + 25, palette)
  if (rank === 12) g.stamp(BOW, x + 21, y + 3, palette)
  if (rank === 11) g.stamp(FISH, x + 11, y + 24, palette)
}

const BACK_CAT = full([
  '.o............', 'olo...........', 'ollo..........', 'olllo....ooooo', 'olpllooooellel', 'olppllllllelel', 'olplllllllllll', 'olllllllllllll', 'olllllllllllll', 'ollleelleellll', 'olllleeeelllll',
  'ollllllllllllp', 'olbbblllllllpp', 'olbbbllllellle', '.ollllllleelle', '..olllllllleel', '...ooollllllll', '......oooooooo',
])

/** Verso: gato dorminhoco no centro e patinhas por toda a volta, nas cores do tema. */
export function catBack(g: PixelGrid, colors: { readonly base: string; readonly deep: string; readonly line: string; readonly edge: string }): void {
  const soft = mix(colors.base, colors.line, 0.42)
  g.frame(3, 3, g.w - 6, g.h - 6, colors.edge)
  for (let y = 6; y < g.h - 6; y += 10) for (let x = (y - 6) % 20 === 0 ? 6 : 12; x < g.w - 10; x += 12) g.stamp(PAW, x, y, { '#': soft })
  const cx = (g.w - 1) / 2, cy = (g.h - 1) / 2
  for (let j = -16; j <= 16; j++) for (let i = -18; i <= 18; i++) {
    const d = Math.hypot(i, j * 1.1)
    if (d < 17.8) g.set(cx + i, cy + j, d > 16.4 ? colors.edge : d > 15 ? colors.deep : colors.line)
  }
  g.stamp(BACK_CAT, cx - 15, cy - 10, { o: colors.deep, l: colors.edge, p: mix(colors.line, '#ff9db8', 0.6), b: mix(colors.edge, '#ff9db8', 0.7), e: colors.deep })
}
