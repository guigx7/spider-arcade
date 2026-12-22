import type { Rank, Suit } from '../game/types.ts'
import { THEMES, type ThemeId } from '../themes/themes.ts'
import { drawDeckBack, drawFace, type DeckId } from './cardArt.ts'
import { drawLetter, drawSpider, logoInk, type LogoLetter, type SpiderPose } from './logo.ts'
import { PixelGrid } from './pixelGrid.ts'
import type { BossId } from '../modes/arcade/types.ts'
import { ACHIEVEMENTS, type AchievementId } from '../modes/achievements.ts'
import { isLevelAvatar, LEVEL_AVATARS, type AvatarId } from '../modes/prizes.ts'
import { drawMedal } from './medal.ts'
import kingSheet from '../assets/bosses/cursed-king.png'

/** Converte a arte em imagens, uma vez por carta. O PNG fica em data URL: sem rede e sem requisição. */
const SCALE = 4
const cache = new Map<string, string>()

function toUrl(grid: PixelGrid, scale = SCALE): string {
  const source = document.createElement('canvas')
  source.width = grid.w
  source.height = grid.h
  const out = document.createElement('canvas')
  out.width = grid.w * scale
  out.height = grid.h * scale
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


/** Junta os 8 quadros de uma aranha grande lado a lado. A arte grande fica fora do pacote inicial. */
async function sheetOf(draw: (frame: number) => PixelGrid): Promise<string> {
  const { FRAMES, S: HD } = await import('./hd/kit.ts')
  const sheet = new PixelGrid(HD * FRAMES, HD)
  for (let f = 0; f < FRAMES; f++) {
    const g = draw(f)
    for (let y = 0; y < HD; y++) sheet.data.set(g.data.subarray(y * HD * 4, (y + 1) * HD * 4), (y * HD * FRAMES + f * HD) * 4)
  }
  return toUrl(sheet, 2)
}

/** Folha da aranha grande do chefe: 8 quadros de 132×132 lado a lado. O Rei vem pronto, do SpriteCook. */
export async function bossSheetUrl(id: BossId): Promise<string> {
  const key = `boss-hd:${id}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  const { HD_BOSSES } = await import('./hd/index.ts')
  const draw = HD_BOSSES[id]
  const url = draw ? await sheetOf(draw) : kingSheet
  cache.set(key, url)
  return url
}

/** A aranha da casa em versão detalhada, na cor do tema: é ela que desce durante a partida. */
export async function dealerSheetUrl(theme: ThemeId): Promise<string> {
  const key = `dealer-hd:${theme}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  const { drawDealer } = await import('./hd/dealer.ts')
  const base = THEMES[theme].css['--selected'] as string
  const url = await sheetOf((frame) => drawDealer(frame, base))
  cache.set(key, url)
  return url
}

export const medalUrl = (id: AchievementId, locked: boolean): string => cached(`medal:${id}:${locked}`, () => drawMedal(ACHIEVEMENTS[id], locked))

/** Lado do recorte do avatar, em pixels da arte: rosto e ombros da aranha grande. */
const AVATAR = 72
export async function avatarUrl(id: AvatarId): Promise<string> {
  const key = `avatar:${id}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  let url: string
  if (id === 'cursed-king') url = await cropKing()
  else {
    const boss = !isLevelAvatar(id)
    const grid = boss ? (await import('./hd/index.ts')).HD_BOSSES[id]?.(0) : (await import('./hd/dealer.ts')).drawDealer(0, LEVEL_AVATARS[id].color)
    if (!grid) return ''
    const [ox, oy] = boss ? [33, 17] : [30, 15]
    const face = new PixelGrid(AVATAR, AVATAR)
    for (let y = 0; y < AVATAR; y++) face.data.set(grid.data.subarray(((y + oy) * grid.w + ox) * 4, ((y + oy) * grid.w + ox + AVATAR) * 4), y * AVATAR * 4)
    url = toUrl(face, 2)
  }
  cache.set(key, url)
  return url
}

/** O Rei vem de uma folha pronta: recorta o primeiro quadro. */
async function cropKing(): Promise<string> {
  const sheet = new Image()
  sheet.src = kingSheet
  await sheet.decode()
  const frame = sheet.naturalHeight
  const out = document.createElement('canvas')
  out.width = AVATAR * 2
  out.height = AVATAR * 2
  const c = out.getContext('2d')
  if (!c) return ''
  c.imageSmoothingEnabled = false
  const unit = frame / 132
  c.drawImage(sheet, 33 * unit, 17 * unit, AVATAR * unit, AVATAR * unit, 0, 0, out.width, out.height)
  return out.toDataURL('image/png')
}
