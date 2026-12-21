import type { PixelGrid } from '../pixelGrid.ts'
import { Canvas, ellipse, minus, poly, union } from './engine.ts'
import { CX, GOLD, OUT, leg, legPairs, mirror, phase, sparkle, thread } from './kit.ts'

/**
 * O Pedágio: uma moeda de bronze grossa, com o valor cunhado no meio e os olhos
 * na borda. Nas patas da frente, uma pilha de moedas que ele vive contando.
 */
const BRONZE = ['#2e1a06', '#5a3410', '#8a5418', '#b87a28', '#e0a840', '#ffd880', '#fff2c0'] as const
const EDGE = ['#24140a', '#46280c', '#6e4212', '#94601c', '#b88030'] as const
const LEGS = ['#24140a', '#3e240c', '#623a14', '#8c5a22', '#b07a34'] as const
const EYE = ['#1a0a04', '#5a1a0a', '#c0401a', '#ff8a3a', '#ffe0b0'] as const

/** Algarismo 7 cunhado: uma faixa grossa em cima e uma diagonal. */
const seven = (x: number, y: number) => union(
  poly([[x - 9, y - 12], [x + 9, y - 12], [x + 9, y - 6], [x - 9, y - 6]]),
  poly([[x + 3, y - 7], [x + 9, y - 7], [x - 1, y + 13], [x - 7, y + 13]]),
)

export function drawTollkeeper(frame: number): PixelGrid {
  const c = new Canvas(132, 132)
  const ph = phase(frame)
  const tilt = Math.sin(ph) * 0.06
  thread(c, 22)

  legPairs(c, [
    [[42, 52], [18, 26], [8, 46], [4, 66]],
    [[36, 66], [8, 60], [2, 86], [2, 102]],
    [[42, 82], [16, 94], [10, 112], [12, 128]],
  ], ph, { ramp: LEGS, spec: BRONZE[5], r: [4.8, 3.6, 2.2], knee: BRONZE[6] }, 1.5)

  // A moeda: a espessura aparece embaixo à direita, a face fica na frente.
  const R = 32, MY = 62
  const rx = R * (1 - Math.abs(tilt)), dx = tilt * 30
  c.shape(ellipse(CX + 3 + dx, MY + 4, rx, R), { ramp: EDGE, round: 3 })
  for (let k = -R; k <= R; k += 3) c.dot(CX + 3 + dx + Math.sqrt(Math.max(0, 1 - (k / R) ** 2)) * rx, MY + 4 + k, EDGE[0])
  c.shape(ellipse(CX + dx, MY, rx, R), { ramp: BRONZE, round: 9, spec: '#ffffff', specAt: 0.98, grain: 0.03 })
  // Aro em relevo e o campo rebaixado.
  c.shape(minus(ellipse(CX + dx, MY, rx - 3, R - 3), ellipse(CX + dx, MY, rx - 7, R - 7)), { ramp: BRONZE, round: 2, spec: BRONZE[6], specAt: 0.9 })
  c.shape(ellipse(CX + dx, MY, rx - 7, R - 7), { ramp: BRONZE, round: 3, soft: true })
  // Pontinhos do aro, como serrilha.
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2
    c.dot(CX + dx + Math.cos(a) * (rx - 5), MY + Math.sin(a) * (R - 5), k % 2 ? BRONZE[2] : BRONZE[5])
  }
  // O valor cunhado.
  c.shape(seven(CX + dx, MY + 4), { ramp: BRONZE, round: 2.4, spec: '#ffffff', specAt: 0.9 })

  // Olhos na borda de cima, desconfiados.
  for (const s of [-1, 1]) {
    const ex = CX + dx + s * 10, ey = MY - 18
    c.shape(ellipse(ex, ey, 5, 3.6), { ramp: EYE, round: 2, spec: EYE[4], specAt: 0.9 })
    c.dot(ex + s * -1, ey, '#100404').dot(ex + s * -1, ey + 1, '#100404')
    c.line(ex - 6, ey - 4 + s * 1, ex + 6, ey - 4 - s * 1, OUT)
  }

  // Pilha de moedas nas patas da frente; a de cima pula quando ele conta.
  const hop = frame === 3 ? -5 : frame === 4 ? -8 : frame === 5 ? -4 : 0
  const PX = CX, PY = 116
  for (let k = 0; k < 4; k++) {
    const y = PY - k * 4
    c.shape(ellipse(PX, y + 1.5, 11, 3.6), { ramp: EDGE, round: 1.4 })
    c.shape(ellipse(PX, y, 11, 3.2), { ramp: GOLD, round: 1.6, spec: GOLD[4], specAt: 0.85 })
  }
  const ty = PY - 16 + hop
  c.shape(ellipse(PX, ty + 1.5, 11, 3.6), { ramp: EDGE, round: 1.4 })
  c.shape(ellipse(PX, ty, 11, 3.2), { ramp: GOLD, round: 1.6, spec: GOLD[4], specAt: 0.85 })
  if (frame === 4) sparkle(c, PX + 12, ty - 4, 3)

  for (const side of [-1, 1]) {
    const sx = mirror(side)
    const g = Math.sin(ph + 1.2) * 0.8
    leg(c, [[sx(42), 86], [sx(30), 100 + g], [sx(42), 110], [sx(53), 112]], { ramp: LEGS, spec: BRONZE[5], r: [4.6, 3.4, 2.2], knee: BRONZE[6] })
  }

  // Brilho correndo pela face.
  if (frame === 1 || frame === 2) sparkle(c, CX + dx - 16, MY - 12, frame === 1 ? 2 : 4)
  return c.toGrid(OUT)
}
