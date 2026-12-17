/** Gera a logo e a vitrine de baralhos do README: npm run readme-art */
import { mkdirSync, writeFileSync } from 'node:fs'
import { DECKS, drawBack, drawCatBack, drawDarkBack, drawFace, drawNeonBack, type DeckId } from '../src/art/cardArt.ts'
import { drawLetter, drawSpider, LOGO, LOGO_H, LOGO_W, logoInk, type SpiderPose } from '../src/art/logo.ts'
import { PixelGrid } from '../src/art/pixelGrid.ts'
import { THEMES, type ThemeId } from '../src/themes/themes.ts'
import { encodePng } from './png.ts'

const out = (name: string, data: Buffer | string) => { writeFileSync(new URL(`../docs/${name}`, import.meta.url), data) }
mkdirSync(new URL('../docs/', import.meta.url), { recursive: true })

/** Uma cor por caminho, para o SVG ficar pequeno. */
function paths(g: PixelGrid): string {
  const byColor = new Map<string, string>()
  const at = (x: number, y: number) => {
    const p = (y * g.w + x) * 4
    return g.data[p + 3] ? `#${[0, 1, 2].map((k) => (g.data[p + k] ?? 0).toString(16).padStart(2, '0')).join('')}` : null
  }
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w;) {
    const color = at(x, y)
    let end = x + 1
    while (end < g.w && at(end, y) === color) end++
    if (color) byColor.set(color, `${byColor.get(color) ?? ''}M${x} ${y}h${end - x}v1h-${end - x}z`)
    x = end
  }
  return [...byColor].map(([color, d]) => `<path fill="${color}" d="${d}"/>`).join('')
}

/** Logo animada: a aranha pisca e mexe as patas, como no menu. */
function logo(theme: ThemeId): string {
  const { css } = THEMES[theme]
  const ink = (tone: string) => logoInk(css[`--${tone}`] as string, css[`--${tone}-deep`] as string)
  const place = (p: { readonly x: number; readonly y: number }, body: string) => `<g transform="translate(${p.x + 1} ${p.y + 1})">${body}</g>`
  const pose = (id: SpiderPose) => `<g class="${id}">${paths(drawSpider(ink('selected'), id))}</g>`
  const parts = LOGO.map((p) => place(p, p.letter ? paths(drawLetter(p.letter, p.row, ink(p.row === 0 ? 'primary' : 'reward'))) : pose('rest') + pose('step') + pose('blink')))
  const w = LOGO_W + 2, h = LOGO_H + 6
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 5}" height="${h * 5}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" role="img" aria-label="SpiderArcade">
<style>.step,.blink{visibility:hidden}@media (prefers-reduced-motion:no-preference){.blink{animation:b 4.7s steps(1) infinite}.step{animation:s 7.3s steps(1) infinite}}@keyframes b{0%,4%,8%{visibility:visible}3%,5%,10%{visibility:hidden}}@keyframes s{50%,54%,58%,62%{visibility:visible}52%,56%,60%,64%{visibility:hidden}}</style>
${parts.join('\n')}
</svg>
`
}
out('logo.svg', logo('petroleo'))

/** Cada baralho em leque reto: verso, rei, dama, valete e ás, um de cada naipe. */
function deckStrip(deck: DeckId, theme: ThemeId): PixelGrid {
  const { back } = THEMES[theme]
  const backs: Record<DeckId, () => PixelGrid> = { claro: () => drawBack(back), escuro: () => drawDarkBack(back), neon: () => drawNeonBack(back), gatos: () => drawCatBack(back) }
  const cards = [backs[deck](), drawFace('spades', 13, false, deck), drawFace('hearts', 12, false, deck), drawFace('clubs', 11, false, deck), drawFace('diamonds', 1, false, deck)]
  const gap = 4
  const g = new PixelGrid(cards.length * (51 + gap) - gap, 71)
  cards.forEach((card, n) => {
    for (let y = 0; y < card.h; y++) g.data.set(card.data.subarray(y * card.w * 4, (y + 1) * card.w * 4), (y * g.w + n * (card.w + gap)) * 4)
  })
  return g
}
const THEME_OF: Record<DeckId, ThemeId> = { claro: 'petroleo', escuro: 'rubi', neon: 'ametista', gatos: 'petroleo' }
for (const deck of Object.keys(DECKS) as DeckId[]) out(`baralho-${deck}.png`, encodePng(deckStrip(deck, THEME_OF[deck]), 3))
