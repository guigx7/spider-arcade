import type { Rank, Suit } from '../game/types.ts'
import type { PixelGrid } from './pixelGrid.ts'

export interface Ink { readonly body: string; readonly light: string; readonly dark: string }
export interface Paper { readonly face: string; readonly edge: string; readonly shade: string }
export interface BackColors { readonly base: string; readonly deep: string; readonly line: string; readonly edge: string }

export interface DeckSkin extends Paper {
  readonly name: string
  readonly web: string
  readonly panel: string
  readonly dots: string
  readonly ink: Readonly<Record<Suit, Ink>>
}

/**
 * Arte de um baralho temático, num módulo só. A carta tem 51×71 pixels; o
 * índice (valor e naipe pequenos nos cantos) é desenhado pelo cardArt.
 * Moldura da figura: COURT_W×COURT_H (31×41), centralizada.
 */
export interface DeckArt {
  readonly skin: DeckSkin
  /** Papel de cada naipe, quando muda por naipe. */
  readonly paper?: (suit: Suit) => Paper
  /** Fundo da face, antes de tudo (textura, moldura, ornamentos). */
  readonly under?: (g: PixelGrid, suit: Suit, rank: Rank, compact: boolean) => void
  /** Naipe grande: o do Ás e o da carta estreita do celular. */
  readonly suit: (g: PixelGrid, suit: Suit, size: number, x: number, y: number, ink: Ink) => void
  /** Símbolo pequeno das cartas de 2 a 10, com canto superior esquerdo em (x, y); ocupa 7×7. */
  readonly pip: (g: PixelGrid, suit: Suit, x: number, y: number, ink: Ink) => void
  /** Figura (11 valete, 12 dama, 13 rei) dentro da moldura w×h em (x, y). */
  readonly court: (g: PixelGrid, suit: Suit, rank: Rank, x: number, y: number, w: number, h: number) => void
  /**
   * Retrato maior que o padrão, para figuras mais detalhadas: largura, altura e
   * topo dentro da carta. Com ele, o próprio `court` desenha a moldura.
   */
  readonly courtBox?: { readonly w: number; readonly h: number; readonly y: number }
  /** Enfeite atrás do naipe do Ás. */
  readonly ace?: (g: PixelGrid, suit: Suit, ink: Ink) => void
  /** Verso; colors vem do tema da mesa. base() cria a carta vazia com cantos arredondados. */
  readonly back: (colors: BackColors, base: (face: string, edge: string, shade: string) => PixelGrid) => PixelGrid
}
