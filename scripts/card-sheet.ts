/** Folha de contato do baralho, para revisar a arte: node scripts/card-sheet.ts saida.png */
import { writeFileSync } from 'node:fs'
import { CARD_H, CARD_W, DECKS, drawDeckBack, drawFace, type DeckId } from '../src/art/cardArt.ts'
import { PixelGrid } from '../src/art/pixelGrid.ts'
import { COURTS } from '../src/art/courts.ts'
import { RANKS, SUITS_BY_COUNT } from '../src/game/constants.ts'
import { encodePng } from './png.ts'

for (const [k, c] of Object.entries(COURTS)) c.rows.forEach((r, i) => { if (r.length !== 31) console.log('largura errada', k, i, r.length) })
const compact = process.argv.includes('compact')
const deck = (Object.keys(DECKS) as DeckId[]).find((id) => process.argv.slice(3).includes(id)) ?? 'claro'
// Cores do verso: as do tema Petróleo; passe 'roxo' para as de outro tema.
const back = process.argv.includes('roxo') ? { base: '#4a3a78', deep: '#37295e', line: '#9d86d6', edge: '#d9ccf5' } : { base: '#1d4f55', deep: '#143a40', line: '#4fb39a', edge: '#a8e6cf' }
const sheet = new PixelGrid(14 * (CARD_W + 3), 4 * (CARD_H + 3))
sheet.rect(0, 0, sheet.w, sheet.h, '#163338')
const blit = (g: PixelGrid, x: number, y: number) => {
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) {
    const p = (j * g.w + i) * 4
    if (g.data[p + 3]) sheet.data.set(g.data.subarray(p, p + 4), ((y + j) * sheet.w + x + i) * 4)
  }
}
SUITS_BY_COUNT[4].forEach((suit, r) => {
  RANKS.forEach((rank, c) => blit(drawFace(suit, rank, compact, deck), c * (CARD_W + 3) + 1, r * (CARD_H + 3) + 1))
  blit(drawDeckBack(deck, back), 13 * (CARD_W + 3) + 1, r * (CARD_H + 3) + 1)
})
writeFileSync(process.argv[2] ?? 'sheet.png', encodePng(sheet, 2))
