/** Gera as imagens dos e-mails (logo em uma linha e três medalhas): npm run email-art */
import { mkdirSync, writeFileSync } from 'node:fs'
import { drawLetter, drawSpider, LOGO_LINE, LOGO_W, logoInk } from '../src/art/logo.ts'
import { drawMedal } from '../src/art/medal.ts'
import { PixelGrid } from '../src/art/pixelGrid.ts'
import { ACHIEVEMENTS, type AchievementId } from '../src/modes/achievements.ts'
import { encodePng } from './png.ts'

mkdirSync('public/email', { recursive: true })
const H = Math.max(...LOGO_LINE.map((p) => p.y + p.h))
const logo = new PixelGrid(LOGO_W * 2, H)
const inks = [logoInk('#9cf5cd', '#4b9f7f'), logoInk('#f3c371', '#a9763a')] as const
const spider = logoInk('#ad8aff', '#6d4fc2')
for (const p of LOGO_LINE) {
  const art = p.letter ? drawLetter(p.letter, p.row, inks[p.row]) : drawSpider(spider)
  for (let j = 0; j < art.h; j++) for (let i = 0; i < art.w; i++) {
    const at = (j * art.w + i) * 4
    const x = p.x + i, y = p.y + j
    if (art.data[at + 3] && x < logo.w && y < logo.h) logo.data.set(art.data.subarray(at, at + 4), (y * logo.w + x) * 4)
  }
}
writeFileSync('public/email/logo.png', encodePng(logo, 3))
for (const id of ['first-win', 'daily-three', 'boss-first'] satisfies AchievementId[]) writeFileSync(`public/email/${id}.png`, encodePng(drawMedal(ACHIEVEMENTS[id]), 4))
console.log(`logo ${logo.w}×${logo.h}`)
