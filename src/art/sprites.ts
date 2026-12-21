import type { Rank, Suit } from '../game/types.ts'
import { THEMES, type ThemeId } from '../themes/themes.ts'
import { drawDeckBack, drawFace, type DeckId } from './cardArt.ts'
import { drawLetter, drawSpider, logoInk, type LogoLetter, type SpiderPose } from './logo.ts'
import type { PixelGrid } from './pixelGrid.ts'
import type { BossId } from '../modes/arcade/types.ts'
import { drawBossSpider, type BossPose } from './bossSpiders.ts'

/** Converte a arte em imagens, uma vez por carta. O PNG fica em data URL: sem rede e sem requisição. */
const SCALE = 4
const cache = new Map<string, string>()

function toUrl(grid: PixelGrid): string {
  const source = document.createElement('canvas')
  source.width = grid.w
  source.height = grid.h
  const out = document.createElement('canvas')
  out.width = grid.w * SCALE
  out.height = grid.h * SCALE
  const a = source.getContext('2d')
  const b = out.getContext('2d')
  if (!a || !b) return ''
  a.putImageData(new ImageData(grid.data, grid.w, grid.h), 0, 0)
  b.imageSmoothingEnabled = false
  b.drawImage(source, 0, 0, out.width, out.height)
  return out.toDataURL('image/png')
}

function cached(key: string, draw: () => PixelGrid): string {
  let url = cache.get(key)
  if (url === undefined) {
    url = toUrl(draw())
    cache.set(key, url)
  }
  return url
}

export const faceUrl = (suit: Suit, rank: Rank, compact: boolean, deck: DeckId): string =>
  cached(`${deck}:${suit}${rank}${compact ? 'c' : ''}`, () => drawFace(suit, rank, compact, deck))

export const backUrl = (theme: ThemeId, deck: DeckId): string =>
  cached(`back:${theme}:${deck}`, () => {
    const { back, scene } = THEMES[theme]
    if (deck === 'escuro' && scene === 'vortex') return drawDeckBack(deck, { ...back, line: back.base })
    return drawDeckBack(deck, back, scene === 'vortex' ? 'spiral' : scene === 'astral' ? 'astral' : 'web')
  })

const ink = (theme: ThemeId, tone: 'primary' | 'reward' | 'selected') => {
  const { css } = THEMES[theme]
  return logoInk(css[`--${tone}`] as string, css[`--${tone}-deep`] as string)
}
export const letterUrl = (theme: ThemeId, letter: LogoLetter, row: 0 | 1): string =>
  cached(`logo:${theme}:${row}${letter}`, () => drawLetter(letter, row, ink(theme, row === 0 ? 'primary' : 'reward')))
export const spiderUrl = (theme: ThemeId, pose: SpiderPose): string =>
  cached(`spider:${theme}:${pose}`, () => drawSpider(ink(theme, 'selected'), pose))

export const bossSpiderUrl = (id: BossId, pose: BossPose): string =>
  cached(`boss:${id}:${pose}`, () => drawBossSpider(id, pose))
