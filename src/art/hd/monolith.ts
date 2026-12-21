import type { PixelGrid } from '../pixelGrid.ts'
import { Canvas, poly, union } from './engine.ts'
import { CX, OUT, hashDot, mirror, phase, rrect, thread } from './kit.ts'

/**
 * O Monólito: uma laje de pedra rachada sobre patas em bloco. Uma runa pulsa no
 * peito, a luz vaza pelas rachaduras e solta poeira a cada batida.
 */
const STONE = ['#1c1a24', '#2c2a36', '#3e3c4a', '#55535f', '#706e7a', '#8e8c98', '#b0aeb8'] as const
const MOSS = ['#14240e', '#22401a', '#3a6a28', '#5a9a3c'] as const
const RUNE = ['#0a2a3a', '#145a7a', '#2aa0c8', '#7ae0ff', '#e0faff'] as const
const DIM = ['#0a2030', '#124a66', '#2080a8', '#5ac0e0', '#b0ecff'] as const

/** Pata em bloco: coxa reta, canela reta e pé quadrado. */
function blockLeg(c: Canvas, side: number, hx: number, hy: number, kx: number, ky: number, fx: number, fy: number): void {
  const sx = mirror(side)
  const seg = (x0: number, y0: number, x1: number, y1: number, w: number) => {
    const dx = x1 - x0, dy = y1 - y0, n = Math.hypot(dx, dy), ox = (-dy / n) * w, oy = (dx / n) * w
    return poly([[x0 + ox, y0 + oy], [x1 + ox, y1 + oy], [x1 - ox, y1 - oy], [x0 - ox, y0 - oy]])
  }
  c.shape(seg(sx(hx), hy, sx(kx), ky, 5), { ramp: STONE, round: 3, grain: 0.08 })
  c.shape(rrect(sx(kx) - 5, ky - 5, sx(kx) + 5, ky + 5, 2), { ramp: STONE, round: 3, grain: 0.06 })
  c.shape(seg(sx(kx), ky, sx(fx), fy - 4, 3.6), { ramp: STONE, round: 2.4, grain: 0.08 })
  c.shape(rrect(sx(fx) - 5, fy - 5, sx(fx) + 5, fy + 2, 1.5), { ramp: STONE, round: 2 })
}

export function drawMonolith(frame: number): PixelGrid {
  const c = new Canvas(132, 132)
  const ph = phase(frame)
  const beat = frame === 2 ? 1 : frame === 3 ? 0.6 : 0
  const settle = frame === 2 ? 1 : 0
  thread(c, 20)

  const legs: [number, number, number, number, number, number][] = [
    [44, 46, 18, 30, 10, 62],
    [42, 64, 12, 62, 6, 96],
    [44, 84, 18, 96, 14, 126],
  ]
  legs.forEach(([hx, hy, kx, ky, fx, fy], i) => {
    for (const side of [-1, 1]) {
      const w = Math.round(Math.sin(ph + i * 1.3 + (side > 0 ? Math.PI : 0)) * 1.2)
      blockLeg(c, side, hx, hy, kx, ky + w, fx, fy + (w > 0 ? 1 : 0))
    }
  })

  // A laje.
  const top = 20 + settle
  c.shape(poly([[40, top + 6], [48, top], [86, top + 2], [93, top + 9], [92, 108], [84, 114], [46, 113], [39, 106]]), { ramp: STONE, round: 10, grain: 0.12, spec: STONE[6], specAt: 0.99 })
  // Lascas e veios.
  c.shape(poly([[40, top + 6], [48, top], [54, top + 4], [46, top + 12]]), { ramp: STONE, round: 3, grain: 0.1 })
  c.shape(poly([[86, top + 2], [93, top + 9], [90, top + 18], [82, top + 8]]), { ramp: STONE, round: 3, grain: 0.1 })
  // Musgo escorrendo do alto.
  c.shape(union(poly([[48, top + 1], [70, top + 2], [68, top + 6], [60, top + 5], [56, top + 10], [52, top + 6], [47, top + 5]])), { ramp: MOSS, round: 2, soft: true })
  for (const [x, l] of [[52, 6], [58, 3], [64, 8], [69, 4]] as const) for (let k = 0; k < l; k++) c.dot(x, top + 6 + k, k === l - 1 ? MOSS[3] : MOSS[2])

  // Olhos: duas fendas cortadas na pedra.
  const lit = beat > 0 ? RUNE : DIM
  for (const s of [-1, 1]) {
    c.shape(poly([[CX + s * 5, 44 + settle], [CX + s * 19, 41 + settle], [CX + s * 19, 46 + settle], [CX + s * 5, 48 + settle]]), { ramp: ['#05080c', '#0a1218', '#101c24'], round: 1 })
    c.line(CX + s * 7, 45 + settle, CX + s * 17, 43 + settle, lit[3] as string)
    c.line(CX + s * 7, 46 + settle, CX + s * 17, 44 + settle, lit[2] as string)
  }

  // Runa no peito: um losango com a perna de aranha atravessada.
  const ry = 74 + settle
  const rune = union(
    poly([[CX, ry - 15], [CX + 11, ry], [CX, ry + 15], [CX - 11, ry], [CX - 7, ry], [CX, ry + 9], [CX + 7, ry], [CX, ry - 9], [CX - 7, ry], [CX - 11, ry]]),
    poly([[CX - 1.5, ry - 20], [CX + 1.5, ry - 20], [CX + 1.5, ry + 20], [CX - 1.5, ry + 20]]),
    poly([[CX - 16, ry - 1.5], [CX - 11, ry - 1.5], [CX - 11, ry + 1.5], [CX - 16, ry + 1.5]]),
    poly([[CX + 11, ry - 1.5], [CX + 16, ry - 1.5], [CX + 16, ry + 1.5], [CX + 11, ry + 1.5]]),
  )
  c.shape(rune, { ramp: lit, round: 1.6, spec: '#ffffff', specAt: beat > 0 ? 0.85 : 2 })

  // Rachaduras que vazam a mesma luz.
  const cracks: [number, number][][] = [
    [[CX + 1, ry + 20], [CX + 5, ry + 26], [CX + 2, ry + 32], [CX + 8, 112]],
    [[CX + 16, ry], [CX + 22, ry - 4], [CX + 24, ry - 12], [90, ry - 18]],
    [[44, 92], [50, 88], [52, 82]],
  ]
  for (const cr of cracks) for (let k = 0; k < cr.length - 1; k++) {
    const [a, b] = [cr[k] as [number, number], cr[k + 1] as [number, number]]
    c.line(a[0], a[1], b[0], b[1], STONE[0])
    if (beat > 0) c.line(a[0] + 1, a[1], b[0] + 1, b[1], RUNE[2])
  }

  return c.toGrid(OUT, (px) => {
    // Poeira caindo das rachaduras depois da batida.
    if (frame < 2 || frame > 6) return
    for (let k = 0; k < 14; k++) hashDot(px, 132, k, frame, 46, 112, ['#8e8c98', '#706e7a', '#b0aeb8'])
  })
}
