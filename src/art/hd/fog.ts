import type { PixelGrid } from '../pixelGrid.ts'
import { Canvas, circle, ellipse, hash, poly, union } from './engine.ts'
import { CX, OUT, legPairs, phase, thread } from './kit.ts'

/**
 * A Névoa: espadas pálida que se desfaz em pontilhado de baixo para cima.
 * Só os olhos ficam nítidos; o resto vai e volta como bruma.
 */
const MIST = ['#2a2640', '#3e3a5c', '#5d5986', '#8a86b0', '#b4b0d4', '#dcd8f0', '#f4f2ff'] as const
const LEGS = ['#2a2640', '#3e3a5c', '#5d5986', '#8a86b0', '#b4b0d4'] as const
const GLOW = ['#2a0a3a', '#5a1a7a', '#9a4ad0', '#d09aff', '#ffffff'] as const
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const

export function drawFog(frame: number): PixelGrid {
  const c = new Canvas(132, 132)
  const ph = phase(frame)
  const drift = Math.sin(ph) * 2
  thread(c, 26)

  legPairs(c, [
    [[50, 56], [24, 30], [12, 48], [6, 66]],
    [[46, 68], [14, 60], [6, 84], [6, 100]],
    [[50, 80], [22, 90], [16, 108], [18, 122]],
  ], ph, { ramp: LEGS, r: [3.6, 2.6, 1.6] }, 2.2)

  const spade = union(
    poly([[CX, 26], [CX + 28, 66], [CX - 28, 66]]),
    circle(CX - 14, 72, 16),
    circle(CX + 14, 72, 16),
    ellipse(CX, 58, 20, 20),
    poly([[CX - 4, 84], [CX + 4, 84], [CX + 9, 100], [CX - 9, 100]]),
  )
  c.shape(spade, { ramp: MIST, round: 14, spec: '#ffffff', specAt: 0.98 })

  // Olhos: dois rasgos violeta, os únicos traços firmes.
  for (const s of [-1, 1]) {
    c.shape(poly([[CX + s * 4, 58], [CX + s * 18, 54], [CX + s * 16, 62], [CX + s * 6, 63]]), { ramp: GLOW, round: 2, spec: '#ffffff', specAt: 0.9 })
    c.shape(circle(CX + s * 6, 46, 2), { ramp: GLOW, round: 1 })
  }

  return c.toGrid(OUT, (px) => {
    const W = 132
    // Desfaz de baixo para cima: quanto mais baixo, mais buracos; a bruma escorre com o tempo.
    for (let y = 0; y < 132; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (!px[i]) continue
      const isEye = (GLOW as readonly string[]).includes(px[i] as string) || px[i] === '#ffffff'
      if (isEye || y < 66) continue
      const p = Math.min(0.94, (y - 70) / 44 + Math.sin(x * 0.18 + ph) * 0.1)
      // Pontilhado ordenado (Bayer 4×4), descendo um pouco a cada quadro.
      const yy = y - frame
      const t = ((BAYER[(yy & 3) * 4 + (x & 3)] as number) + 0.5) / 16
      if (t < p) px[i] = null
      else if (t < p + 0.18) px[i] = MIST[2]
    }
    // Bruma solta: pontos pálidos que sobem e se apagam.
    for (let k = 0; k < 70; k++) {
      const bx = 20 + hash(k, 1) * 92, base = 70 + hash(k, 2) * 60
      const y = Math.round(base - ((frame * 3 + hash(k, 3) * 24) % 24))
      const x = Math.round(bx + Math.sin(ph + k) * 2 + drift)
      if (y < 0 || y >= 132 || x < 0 || x >= W) continue
      const fade = (base - y) / 24
      if (fade > 0.85) continue
      px[y * W + x] = fade < 0.3 ? MIST[5] : fade < 0.6 ? MIST[4] : MIST[3]
    }
  })
}
