import type { Achievement, Tier } from '../modes/achievements.ts'
import { ICONS } from './icons.ts'
import { mix } from './logo.ts'
import { MEDAL_ICONS } from './medalIcons.ts'
import { PixelGrid } from './pixelGrid.ts'

/** Medalhas das conquistas: 36×36, uma silhueta por tipo, com o ícone de 12×12 no meio. */
export const MEDAL = 36
const OUTLINE = '#0c0a1c'
/** Metal, sombra, luz e fundo do aro. */
const METAL: Record<Tier | 'locked', readonly [string, string, string, string]> = {
  bronze: ['#c98350', '#8a4f2c', '#f0b98a', '#4a2616'],
  prata: ['#b9c3da', '#74809f', '#f2f6ff', '#363d57'],
  ouro: ['#f3c371', '#a9763a', '#fff0c4', '#55330f'],
  rainha: ['#ad8aff', '#6d4fc2', '#e6dbff', '#2c1a5c'],
  locked: ['#453f66', '#2f2a4b', '#5a5380', '#1b1833'],
}
const C = (MEDAL - 1) / 2

function octagon(x: number, y: number, r: number): boolean {
  const a = Math.abs(x - C), b = Math.abs(y - C)
  return Math.max(a, b) <= r && a + b <= r * 1.42
}

/** A borda conta o tipo de longe: bronze liso, prata com quatro pontas, ouro em estrela, Rainha com patas e coroa. */
function inside(tier: Tier, x: number, y: number): boolean {
  if (octagon(x, y, 13.5)) return true
  const a = Math.abs(x - C), b = Math.abs(y - C)
  switch (tier) {
    case 'bronze': return false
    case 'prata': return (a < 2 && b <= 16.5) || (b < 2 && a <= 16.5)
    case 'ouro': return (a <= 3.5 && b <= 16.5 - (a > 2 ? 2 : 0)) || (b <= 3.5 && a <= 16.5 - (b > 2 ? 2 : 0)) || (Math.abs(a - b) < 2.5 && a + b <= 25)
    case 'rainha': return ((Math.abs(b - 6) < 1.1 || Math.abs(b - 1) < 1 || Math.abs(b - 11) < 1.1) && a <= 15.5)
      || ((Math.abs(b - 7.5) < 2.2 || Math.abs(b - 12.5) < 2.2) && a > 14 && a <= 17.5)
      || (b > 12 && b <= 17 && Math.min(a, Math.abs(a - 6)) < 1.6 && y < C)
  }
}

export function drawMedal({ tier, icon, color, secret }: Achievement, locked = false): PixelGrid {
  const g = new PixelGrid(MEDAL, MEDAL)
  const [metal, dark, light, rim] = METAL[locked ? 'locked' : tier]
  const has = (x: number, y: number) => x >= 0 && y >= 0 && x < MEDAL && y < MEDAL && inside(tier, x, y)
  for (let y = 0; y < MEDAL; y++) for (let x = 0; x < MEDAL; x++) {
    if (!has(x, y)) {
      if (has(x - 1, y) || has(x + 1, y) || has(x, y - 1) || has(x, y + 1)) g.set(x, y, OUTLINE)
      continue
    }
    let c = !has(x, y + 1) || !has(x + 1, y) ? dark : !has(x, y - 1) || !has(x - 1, y) ? light : metal
    if (octagon(x, y, 11.5) && !octagon(x, y, 10.5)) c = x + y < MEDAL - 1 ? rim : light
    if (octagon(x, y, 10.5)) {
      const a = Math.abs(x - C), b = Math.abs(y - C)
      const web = a < 1 || b < 1 || Math.abs(a - b) < 0.6 || Math.abs(a + b - 9) < 0.6
      c = locked ? '#1a1730' : mix('#17132b', metal, web ? 0.27 : 0.16)
    }
    g.set(x, y, c)
  }
  // O ícone, com luz em cima, sombra embaixo e contorno para saltar do fundo.
  const rows: readonly string[] = locked && secret ? ICONS.help : icon in MEDAL_ICONS ? MEDAL_ICONS[icon as keyof typeof MEDAL_ICONS] : ICONS[icon as keyof typeof ICONS]
  const ink = locked ? '#6a6393' : color
  const on = (x: number, y: number) => (rows[y]?.[x] ?? '.') !== '.'
  for (let y = -1; y < 14; y++) for (let x = -1; x < 13; x++) {
    const px = x + 12, py = y + 12
    if (!on(x, y)) {
      if (!locked && (on(x, y - 1) || on(x - 1, y) || on(x + 1, y) || on(x, y + 1) || on(x, y - 2))) g.set(px, py, OUTLINE)
      continue
    }
    let c = rows[y]?.[x] === '+' ? mix(ink, OUTLINE, 0.38) : ink
    if (!on(x, y - 1)) c = mix(c, '#ffffff', locked ? 0.08 : 0.5)
    else if (!on(x, y + 1)) c = mix(c, OUTLINE, 0.32)
    g.set(px, py, c)
  }
  return g
}
