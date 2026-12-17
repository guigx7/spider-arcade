/** Gera favicon e ícones do app a partir da mascote da logo: npm run icons */
import { writeFileSync } from 'node:fs'
import { drawSpider, logoInk, SPIDER_H, SPIDER_W, TINY_SPIDER } from '../src/art/logo.ts'
import { drawWeb, PixelGrid } from '../src/art/pixelGrid.ts'
import { encodePng } from './png.ts'

const INK = logoInk('#ad8aff', '#6d4fc2')
const MINT = '#9cf5cd'

/** Aranha de Espadas sobre a teia. No maskable, a arte cabe na área segura e o fundo sangra. */
function icon(size: number, maskable: boolean): PixelGrid {
  const g = new PixelGrid(size, size)
  const c = (size - 1) / 2
  g.rect(0, 0, size, size, '#163338')
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x - c, y - c) / size
    if (d > 0.42 && (x + y) % 2 === 0) g.set(x, y, '#151329')
    if (d > 0.56) g.set(x, y, '#151329')
  }
  drawWeb(g, c, c, [9, 16, 23, 30], 8, '#2f6a66', 1, 1.4)
  const spider = drawSpider(INK)
  const ox = Math.round((size - SPIDER_W) / 2), oy = Math.round((size - SPIDER_H) / 2)
  g.rect(Math.floor(c), 0, 1, oy + 1, '#d6c7ff')
  blit(g, spider, ox, oy)
  if (!maskable) {
    g.frame(0, 0, size, size, MINT)
    g.frame(1, 1, size - 2, size - 2, MINT)
    g.roundCorners([5, 3, 2, 1, 1])
  }
  return g
}

function blit(to: PixelGrid, from: PixelGrid, x: number, y: number): void {
  for (let j = 0; j < from.h; j++) for (let i = 0; i < from.w; i++) {
    const p = (j * from.w + i) * 4
    if (from.data[p + 3]) to.data.set(from.data.subarray(p, p + 4), ((y + j) * to.w + x + i) * 4)
  }
}

/** Favicon: só a mascote, redesenhada na grade de 16 px para continuar legível na aba. */
function favicon(): PixelGrid {
  const g = new PixelGrid(16, 16)
  g.rect(0, 0, 16, 16, '#1b1735')
  g.roundCorners([2, 1])
  g.stamp(TINY_SPIDER, 0, 0, { '#': INK.base, '+': INK.light, w: '#ffffff', o: '#0b0919' })
  return g
}

function toSvg(g: PixelGrid): string {
  const rects: string[] = []
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w;) {
      const at = (i: number) => {
        const p = (y * g.w + i) * 4
        return i < g.w && g.data[p + 3] ? `#${[0, 1, 2].map((k) => (g.data[p + k] ?? 0).toString(16).padStart(2, '0')).join('')}` : null
      }
      const color = at(x)
      let end = x + 1
      while (end < g.w && at(end) === color) end++
      if (color) rects.push(`<path fill="${color}" d="M${x} ${y}h${end - x}v1H${x}z"/>`)
      x = end
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.w} ${g.h}" shape-rendering="crispEdges">${rects.join('')}</svg>\n`
}

/** Contêiner .ico com PNGs dentro, aceito por todos os navegadores atuais. */
function toIco(images: readonly { readonly size: number; readonly png: Buffer }[]): Buffer {
  const head = Buffer.alloc(6 + images.length * 16)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(images.length, 4)
  let offset = head.length
  images.forEach(({ size, png }, i) => {
    const at = 6 + i * 16
    head.writeUInt8(size, at)
    head.writeUInt8(size, at + 1)
    head.writeUInt16LE(1, at + 4)
    head.writeUInt16LE(32, at + 6)
    head.writeUInt32LE(png.length, at + 8)
    head.writeUInt32LE(offset, at + 12)
    offset += png.length
  })
  return Buffer.concat([head, ...images.map((i) => i.png)])
}

const out = (name: string, data: Buffer | string) => { writeFileSync(new URL(`../public/${name}`, import.meta.url), data) }
out('icons/icon-192.png', encodePng(icon(48, false), 4))
out('icons/icon-512.png', encodePng(icon(64, false), 8))
out('icons/maskable-512.png', encodePng(icon(64, true), 8))
out('icons/apple-touch-icon.png', encodePng(icon(60, true), 3))
const tab = favicon()
out('favicon.svg', toSvg(tab))
out('favicon.ico', toIco([16, 32, 48].map((size) => ({ size, png: encodePng(tab, size / 16) }))))
