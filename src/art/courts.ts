import type { Suit } from '../game/types.ts'

/**
 * Figuras originais. Cada linha é a metade esquerda (a 16ª coluna é o eixo); a
 * direita é espelhada. Adereços assimétricos vêm por cima.
 *
 * o contorno · s/d pele e sombra · h/H cabelo · g/G ouro · c/C tecido
 * w/W claro · e olho · r lábio · b rubor · j joia
 */
const KING = [
  '...............o',
  '......o.......og',
  '.....ogo.....ogj',
  '.....oggo...ogjj',
  '.....ogggo.ogggj',
  '.....oggggoggggg',
  '.....ogjggggGggg',
  '.....ogggggggggj',
  '.....oGGGGGGGGGG',
  '....oooooooooooo',
  '....ohhhhhhhhhhh',
  '....ohhsssssssss',
  '....ohssssssssss',
  '....ohsHHHHsssss',
  '....ohssssssssss',
  '....ohsswessssss',
  '....ohsswesssssd',
  '....ohsssssssssd',
  '....ohdssssssddd',
  '....ohhhhhHHHHHd',
  '....ohhhHHhhhhHH',
  '....oHhhhhhhhhrr',
  '.....ohhhhhhhhhh',
  '..oooohhhhHhhhhh',
  '.occccoHhhhhHhhh',
  'ocCccccoHhhhhhhH',
  'ocCccccwoHhhHhhh',
  'occccccwwoHhhhhh',
  'occcccwwoWoHhhhH',
  'oCccccwwwwwoHhhh',
  'oCccccCwWwwwooHh',
  'oCcgccCCwwwoWwoo',
  'oCcccccCCwwwwwgg',
  'oCccccgcCCwWwwgj',
  'oCcccccccCCwwwgg',
  'oCcgccccccCCwwww',
  'oCcccccgcccCCccc',
  'oCccccccccccCcgc',
  'oCccgcccccgcCccc',
  'oCcccccccccccccc',
  'oooooooooooooooo',
]

const QUEEN = [
  '................',
  '...............o',
  '..............og',
  '.........o...ogj',
  '........ogo..ojj',
  '.....o..ojgoogjj',
  '....ogo.ogggoggg',
  '....oggoggggGggg',
  '....ogggGggggGgg',
  '....oGGGGGGGGGGG',
  '...ooooooooooooo',
  '..ohhhhhhhhhhhhh',
  '..ohhHhhhhhhhhss',
  '.ohhHhhhhhhsssss',
  '.ohhHhhhhsssssss',
  '.ohhHhhhssssssss',
  '.ohhHhhsooosssss',
  '.ohhHhhsswessssd',
  '.ohhHhhsswessssd',
  '.ohhHhhsssssssss',
  '.ohhHhhsbbssssdd',
  '.ohhHhhhssssssss',
  '.ohhHhhhsssssrrr',
  '.ohhHhhhhsssssrr',
  '.ohhHhhhhhssssss',
  '.ohhHhhhhhhddsss',
  '.ohhHhhhhhhhoddd',
  '..ohHhhhhhhhosss',
  '..ohhHhhhhoosssd',
  '.oohhHhhoossssss',
  'occohhhowwssgsss',
  'occcohowcwwssggs',
  'oCcccowcccwwssgg',
  'oCccccwccccwwwsj',
  'oCcgcccCccccccww',
  'oCccccccCccccccc',
  'oCccccgcCCcccgcc',
  'oCccccccCCcccccg',
  'oCcgccccCCcccccc',
  'oCccccccCCcccgcc',
  'oooooooooooooooo',
]

const JACK = [
  '................',
  '................',
  '................',
  '..........oooooo',
  '.......oooCccccc',
  '.....oocccCccccc',
  '....occccccCcccc',
  '...occCccccccccc',
  '...ocCcccccccccc',
  '...oCCccccccCccc',
  '....oggggggggggg',
  '....oGGGGGGGGGGj',
  '....oooooooooooo',
  '...ohhhhhhhhhhhh',
  '...ohhhhhhhshhhh',
  '...ohhHhsshssssh',
  '...ohhHsHHHsssss',
  '...ohhHsssssssss',
  '...ohhHsswesssss',
  '...ohhHsswessssd',
  '...ohhHssssssssd',
  '...ohhHsbbssssdd',
  '...ohhHsssssssss',
  '...ohhHssssssrrr',
  '....ohHhssssssss',
  '....ohhhhdssssss',
  '.....oohhodddsss',
  '.......oo..oodds',
  '.....ooooooossss',
  '...oocwwwwwwoosd',
  '..occcowwwwwwwoo',
  '.occcccowwoWwwww',
  '.ocCccccowwwwowW',
  'ocCcccccCoowwwww',
  'ocCcccccCccooooo',
  'oCcccccCccccccgg',
  'oCccgccCcccccccc',
  'oCcccccCccccccgg',
  'oCccgccCCccccccc',
  'oCccccccCcccccgg',
  'oooooooooooooooo',
]

/** Cetro com teia, à direita do Rei. */
const SCEPTRE = [
  '..ooo..', '.ogjgo.', 'ogjwjgo', 'ojwowjo', 'ogjwjgo', '.ogjgo.', '..ogo..', '..oGo..',
  '..ogo..', '..oGo..', '..ogo..', '..oGo..', '..ogo..', '..oGo..', '.ossso.', '.osdso.', '.ossso.', '..oGo..', '..ogo..', '..oGo..', '..ogo..',
]
/** Flor da Rainha. */
const FLOWER = ['..ooo...', '.orrro..', 'orrjrro.', 'orjjjro.', 'orrjrro.', '.orrro..', '..oGo...', '..oGo...', '.ossso..', '.osdso..', '..oGo...', '..oGo...']
/** Pena do Valete. */
const FEATHER = [
  '.......oo.', '.....oojjo', '....ojjwjo', '...ojjwjo.', '...ojwjjo.', '..ojjwjo..', '..ojwjo...', '..ojwo....', '..owo.....', '..oo......',
]

const mirror = (half: readonly string[]): string[] => half.map((row) => row + [...row.slice(0, -1)].reverse().join(''))

export interface CourtArt {
  readonly rows: readonly string[]
  readonly prop: { readonly rows: readonly string[]; readonly x: number; readonly y: number }
}

export const COURT_W = 31
export const COURT_H = 41

export const COURTS: Record<11 | 12 | 13, CourtArt> = {
  11: { rows: mirror(JACK), prop: { rows: FEATHER, x: 20, y: 0 } },
  12: { rows: mirror(QUEEN), prop: { rows: FLOWER, x: 23, y: 28 } },
  13: { rows: mirror(KING), prop: { rows: SCEPTRE, x: 24, y: 19 } },
}

const COMMON = { o: '#222541', s: '#f0c39a', d: '#cf9270', w: '#fbf4dd', W: '#222541', e: '#222541', g: '#f3c371', G: '#b97f3a' }

/** Cada naipe tem família própria de tecido, cabelo e joia, então J♠ e J♥ não se confundem. */
export const COURT_PALETTES: Record<Suit, Readonly<Record<string, string>>> = {
  spades: { ...COMMON, c: '#5a4a9c', C: '#3d3272', h: '#3a3f63', H: '#272b4a', j: '#ad8aff', r: '#a63d5c', b: '#e39a86' },
  hearts: { ...COMMON, c: '#b13f59', C: '#7f2a44', h: '#8c4a2b', H: '#5f2f20', j: '#ff7289', r: '#b13f59', b: '#ec9a88' },
  clubs: { ...COMMON, c: '#2d7467', C: '#1c4d4a', h: '#2b2c44', H: '#1c1d33', j: '#6fd9b0', r: '#a34a52', b: '#e09c84' },
  diamonds: { ...COMMON, c: '#c9613a', C: '#8e3d2b', h: '#e0b25a', H: '#b07f38', j: '#ffd98a', r: '#b8483f', b: '#f0a184' },
}
