import type { Rank, Suit } from '../game/types.ts'
import { bigSuit, PIPS } from './glyphs.ts'
import type { PixelGrid } from './pixelGrid.ts'

/**
 * Arte do baralho Sombrio. Mesma grade e mesmos índices do baralho claro, para
 * a leitura não mudar; o resto é outro mundo: rei caveira, rainha que chora
 * sangue, valete encapuzado com foice, naipes amaldiçoados e sangue no topo.
 *
 * o contorno · s/d/D osso ou pele · k vazio · e/E brasa do olho · g/G ferro
 * c/C tecido · h/H cabelo · r/R sangue · w claro · j joia
 */
const KING = [
  '...............g',
  '....g.........gg',
  '....g....g....gg',
  '....gg...g...ggj',
  '....gg..gg...gjj',
  '....ggg.ggg.gggj',
  '....ggggggggGggg',
  '....GgGgGGgGgGGg',
  '....GGGGGGGGGGGG',
  '....oooooooooooo',
  '.....ossssssssss',
  '....osssssssssss',
  '....ossssksssDss',
  '....osssskssssss',
  '....ossdssdsssss',
  '....osddddddddss',
  '....odkkkkkkkdds',
  '....odkkkeekkkds',
  '....odkkeEekkkds',
  '....oDdkkeekkddk',
  '....ooDdkkkkddkk',
  '.....oDDddddsdkk',
  '......oDddssssdk',
  '.......odsssssss',
  '.......oDkskkskk',
  '.......oDkskkskk',
  '......o.okkkkkkk',
  '.....oo.oDskkskk',
  '...ooco.oDssssss',
  '..occcoo.oDdssss',
  '.occccCoo.oooDDd',
  'occcCcccCoookkkd',
  'occccccccCkdsssd',
  'ocCccccCcCkkkkkd',
  'occcccccccCdsssd',
  'oCcccCcccCCkkkkd',
  'occccccCccCdsssd',
  'oCccCccccCCkkkkd',
  'occcccCcccCkdssd',
  'oCcccccccCCkkkkk',
  'oooooooooooooooo',
]

const QUEEN = [
  '................',
  '..........g.....',
  '.....g....g....g',
  '......g..gg...gg',
  '......gg.g.g.ggj',
  '.....gGggGggGggj',
  '....ggGGgGGgGGgg',
  '...ooooooooooooo',
  '..ohhhhhhhhhhhhh',
  '..ohhHhhhhhhhhhs',
  '.ohhHhhhhhhhhsss',
  '.ohhHhhhhhhsssss',
  '.ohhHhhhhhssssss',
  '.ohHhhhhhdssssss',
  '.ohHhhhhdsdddsss',
  '.ohHhhhhddkkkkds',
  '.ohHhhhhdkkeekkd',
  '.ohHhhhhdkkeEkkd',
  '.ohHhhhhddkkkkds',
  '.ohHhhhhdsdrkdss',
  '.ohhHhhhdssrssss',
  '.ohhHhhhdssrssdk',
  '.ohhHhhhhdsrssss',
  '.ohhHhhhkdsrssss',
  '.ohhHhhhhkdskkkk',
  '.ohhHhhhhhdkkwkw',
  '.ohhHhhhhhhdkkkk',
  '.ohhHhhhhhhhdsrr',
  '..ohHhhhhhhhkddr',
  '..ohhHhhhhhookdd',
  '.ohhhHhhhoocokds',
  '.ohhhhHhocccCoks',
  'oohhhHhocccCCCok',
  'occohhocccCccCCo',
  'ocCccooccCcccCCo',
  'oCcccccccCccccCg',
  'oCccCcccCCccccgj',
  'oCccccccCcccccCg',
  'oCcCccccCccCccCC',
  'oCccccccCccccccC',
  'oooooooooooooooo',
]

const JACK = [
  '................',
  '..............oo',
  '............oocc',
  '..........oocccc',
  '.........occcccc',
  '........occcCccc',
  '.......occcCcccc',
  '......occcCccCCC',
  '......occCccCCkk',
  '.....occCccCkkkk',
  '.....occCcCkkkkk',
  '....occCccCkkkkk',
  '....occCcCkkkkkk',
  '....occCcCkkkkkk',
  '....ocCccCkekkkk',
  '....ocCcCkkeeekk',
  '....ocCcCkkeEEek',
  '....ocCcCkkkeeek',
  '....ocCcCkkkkkkk',
  '....ocCcCkkkkkkk',
  '....ocCcCkwkkkkk',
  '....ocCccCkwkwkw',
  '....occCcCkkwkwk',
  '....occCccCkkkkk',
  '.....occCcCkkkkk',
  '.....occCccCkkkk',
  '......occCccCCkk',
  '.....ooccCcccCCC',
  '....occoccCccccc',
  '...occccocccCccc',
  '..occcccoocccccc',
  '.occCccccCoocccc',
  '.occCcccccCCoooo',
  'occCccccccccCCCg',
  'occCcccccCccccgg',
  'ocCcccccccCccccg',
  'ocCccccCcccccccc',
  'oCcccccCcccCcccc',
  'oCccccCccccCcccc',
  'oCccCcCcccccCccc',
  'oooooooooooooooo',
]

const SKULL_STAFF = [
  '.osssso.', 'osssssso', 'oskssks.', 'oskssks.', '.osksso.', '..osks..', '...oGo..', '...ogo..', '...oGo..', '...ogo..', '...oGo..', '...ogo..', '.osgsso.', '.osdsdo.',
  '...ogo..', '...oGo..', '...ogo..', '...oGo..', '...ogo..', '...oGo..',
]
const DAGGER = ['...w...', '..oww..', '..owr..', '..owr..', '..owr..', '..orr..', '..owr..', '..orr..', '.ogggo.', '..osso.', '..osdo.', '..oGo..', '...j...']
const SCYTHE = [
  '..owwwwoo..', '.owWWWwwgo.', 'owWo.oowgo.', 'owo....oGo.', 'ro.....ogo.', 'r......oGo.', '.......ogo.', 'r......oGo.', '.......ogo.', '.......oGo.', '.......ogo.', '.......oGo.',
  '.......ogo.', '.......oGo.', '.......ogo.', '.......oGo.', '.......ogo.', '......ossso', '......odsdo', '......ossso', '.......oGo.', '.......ogo.', '.......oGo.', '.......ogo.',
]

const mirror = (half: readonly string[]): string[] => half.map((row) => row + [...row.slice(0, -1)].reverse().join(''))

export const HORROR_COURTS = {
  11: { rows: mirror(JACK), prop: { rows: SCYTHE, x: 20, y: 1 } },
  12: { rows: mirror(QUEEN), prop: { rows: DAGGER, x: 23, y: 27 } },
  13: { rows: mirror(KING), prop: { rows: SKULL_STAFF, x: 23, y: 20 } },
} as const

const FLESH = { o: '#050306', k: '#080408', s: '#d9ceb6', d: '#96876f', D: '#5d5146', w: '#f3ead2', W: '#9b9aa6', g: '#8e8791', G: '#4b4652', r: '#c4142c', R: '#7a0d1e' }
/** Cada naipe tem sua maldição: tecido, brasa dos olhos e joia próprios. */
export const HORROR_PALETTES: Record<Suit, Readonly<Record<string, string>>> = {
  spades: { ...FLESH, c: '#47405a', C: '#272233', h: '#2b2733', H: '#15121b', e: '#9fb4ff', E: '#ffffff', j: '#b9c6ff' },
  hearts: { ...FLESH, c: '#8a1226', C: '#4b0a17', h: '#3a1218', H: '#1d080c', e: '#ff2a3f', E: '#ffd0a8', j: '#ff3d52' },
  clubs: { ...FLESH, c: '#3d5a2a', C: '#213417', h: '#263020', H: '#12180f', e: '#b4ff4a', E: '#f6ffd2', j: '#a5e34f', s: '#c6cda2', d: '#7d8a60', D: '#4a553c' },
  diamonds: { ...FLESH, c: '#8f4715', C: '#4f260b', h: '#54381f', H: '#2a1b0e', e: '#ffa51f', E: '#fff3b0', j: '#ffb347' },
}

/** Fundo da figura: lua doente atrás da cabeça, névoa pontilhada embaixo. */
const MOON: Record<Suit, readonly [string, string]> = {
  spades: ['#232238', '#34334f'], hearts: ['#2f0a12', '#4c101c'], clubs: ['#182213', '#27361c'], diamonds: ['#2c1608', '#46240d'],
}
export function horrorBackdrop(g: PixelGrid, suit: Suit, x: number, y: number, w: number, h: number): void {
  const [dim, lit] = MOON[suit]
  g.rect(x, y, w, h, '#0b070c')
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const d = Math.hypot(i - 15, j - 14)
    if (d < 13 || (d < 15 && (i + j) % 2 === 0)) g.set(x + i, y + j, d < 10.5 || (i + j) % 2 === 0 ? lit : dim)
    else if (j > 30 && (i + j) % 2 === 0) g.set(x + i, y + j, dim)
  }
}

/** Ruído estável por carta: a mesma carta sempre tem as mesmas marcas. */
function noise(seed: number): () => number {
  let a = seed * 2654435761 + 97
  return () => {
    a = Math.imul(a ^ (a >>> 15), 2246822519) + 0x9e3779b9
    return ((a ^ (a >>> 13)) >>> 0) / 4294967296
  }
}

const SUIT_SEED: Record<Suit, number> = { spades: 1, hearts: 2, clubs: 3, diamonds: 4 }

/** Papel queimado nas bordas, arranhões e sangue escorrendo do alto até `bloodEnd`, longe do índice. */
export function horrorAging(g: PixelGrid, suit: Suit, rank: Rank, w: number, h: number, bloodEnd = w - 5): void {
  const next = noise(SUIT_SEED[suit] * 31 + rank)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const border = Math.min(x, y, w - 1 - x, h - 1 - y)
    if ((border < 3 && (x + y) % 2 === 0) || (border < 6 && x % 2 === 0 && y % 2 === 0 && next() > 0.45)) g.set(x, y, '#2a1318')
  }
  for (let i = 0; i < 3; i++) {
    const x = 8 + Math.floor(next() * (w - 18)), y = 22 + Math.floor(next() * (h - 40))
    g.line(x, y, x + 3 + Math.floor(next() * 5), y + 5 + Math.floor(next() * 6), '#24161d')
  }
  let x = Math.floor(w / 2) - 1
  while (x < bloodEnd) {
    const wide = 1 + Math.floor(next() * 2)
    const long = 3 + Math.floor(next() * 9)
    g.rect(x - 1, 1, wide + 2, 1, '#8f1023')
    g.rect(x, 2, wide, long, '#8f1023')
    g.rect(x, 2, 1, Math.max(1, long - 2), '#c4142c')
    g.set(x, 2 + long, '#c4142c')
    x += wide + 2 + Math.floor(next() * 4)
  }
}

/** Furos que transformam cada símbolo: caveira, coração partido, três olhos, pupila em fenda. */
const WOUNDS: Record<Suit, readonly (readonly [number, number])[]> = {
  spades: [[2, 3], [4, 3], [3, 5]],
  hearts: [[3, 1], [4, 2], [3, 3], [2, 4], [3, 5]],
  clubs: [[3, 1], [1, 3], [5, 3]],
  diamonds: [[3, 2], [3, 3], [3, 4]],
}
export function horrorPip(g: PixelGrid, suit: Suit, x: number, y: number, body: string, hole: string): void {
  g.stamp(PIPS[suit], x, y, { '#': body })
  for (const [i, j] of WOUNDS[suit]) g.set(x + i, y + j, hole)
}

const SKULL_FACE = [
  '.kkkk...kkkk.',
  'kkkkkk.kkkkkk',
  'kkeekk.kkeekk',
  'kkeEkk.kkEekk',
  '.kkkk...kkkk.',
  '......k......',
  '.....kkk.....',
  '.............',
  '..k.k.k.k.k..',
  '..kkkkkkkkk..',
  '..k.k.k.k.k..',
]
const EYE = [
  '.....ooooo.....',
  '...oowwwwwoo...',
  '..owwweeewwwo..',
  '.orwweekeewwro.',
  'orrwweekeewwrro',
  '.orwweekeewwro.',
  '..owwweeewwwo..',
  '...oowwwwwoo...',
  '.....ooooo.....',
]
const SMALL_EYE = ['.ooooo.', 'owweewo', 'owekewo', 'owweewo', '.ooooo.']
const SLIT = ['...k...', '..kek..', '.kekek.', '.kekek.', 'kekkkek', 'kekkkek', 'kekkkek', '.kekek.', '.kekek.', '..kek..', '...k...']

/** Naipe grande amaldiçoado, usado nos ases e nas cartas compactas do celular. */
export function horrorSuit(g: PixelGrid, suit: Suit, size: number, x: number, y: number, fill: Readonly<Record<string, string>>): void {
  const palette = HORROR_PALETTES[suit]
  g.stamp(bigSuit(suit, size), x, y, fill)
  const mid = x + (size - 1) / 2
  const put = (rows: readonly string[], cy: number, cx = mid) => {
    g.stamp(rows, Math.round(cx - ((rows[0]?.length ?? 1) - 1) / 2), Math.round(cy - (rows.length - 1) / 2), palette)
  }
  if (suit === 'spades') put(SKULL_FACE, y + size * 0.54)
  else if (suit === 'diamonds') put(SLIT, y + (size - 1) / 2)
  else if (suit === 'clubs') {
    put(SMALL_EYE, y + size * 0.24)
    put(SMALL_EYE, y + size * 0.56, mid - size * 0.27)
    put(SMALL_EYE, y + size * 0.56, mid + size * 0.27)
  } else {
    put(EYE, y + size * 0.38)
    // O coração sangra pela ponta e pelo olho.
    for (const [dx, from, long] of [[0, 0.97, 4], [-4, 0.56, 7], [3, 0.56, 5]] as const) {
      const top = Math.round(y + size * from)
      g.rect(mid + dx, top, 1, long, dx === 0 ? '#c4142c' : '#4b0a17')
      g.set(mid + dx, top + long, dx === 0 ? '#ee3349' : '#4b0a17')
    }
  }
}

const BACK_SKULL = [
  '...ooooooooo...', '..ossssssssso..', '.ossssssssssso.', '.ossskssssssso.', 'ossssskssssssso', 'osdkkkdsdkkkdso', 'oskkkkkskkkkkso', 'oskkrkkskkrkkso', 'osdkkkdsdkkkdso', '.osddssksssddo.',
  '..oossskkkssoo.', '...ossssssso...', '...oksksksko...', '...oskskskso...', '....ooooooo....',
]

/** Verso: caveira com pernas de aranha presa à teia do tema. */
export function horrorBackCenter(g: PixelGrid, cx: number, cy: number): void {
  const legs = [[[6, -4], [13, -13], [17, -6]], [[7, -1], [16, -6], [19, 3]], [[7, 2], [16, 3], [18, 13]], [[5, 5], [11, 9], [12, 19]]] as const
  for (const side of [-1, 1]) for (const [hip, knee, foot] of legs) {
    for (const [dx, color] of [[1, '#050306'], [0, '#a89a80']] as const) {
      g.line(cx + side * hip[0], cy + hip[1] + dx, cx + side * knee[0], cy + knee[1] + dx, color)
      g.line(cx + side * knee[0] + dx, cy + knee[1], cx + side * foot[0] + dx, cy + foot[1], color)
    }
    g.set(cx + side * knee[0], cy + knee[1], '#f3ead2')
  }
  g.stamp(BACK_SKULL, cx - 7, cy - 8, { ...FLESH, r: '#ff2a3f' })
}
