import type { PixelGrid } from '../pixelGrid.ts'
import { Canvas, poly, union } from './engine.ts'
import { CX, OUT, eye, leg, legPairs, mirror, phase, sparkle, thread, type Pt } from './kit.ts'

/**
 * O Reflexo: um losango de vidro lapidado com patas de cristal. Uma faixa de
 * luz corre pelas facetas, cintilos acendem nas pontas e, na faceta de baixo,
 * outro par de olhos espia de ponta-cabeça.
 */
const GLASS = ['#132a48', '#24527e', '#3f88bf', '#79bfe8', '#c4ecff', '#f2fbff'] as const
const CRYSTAL = ['#1a3350', '#2a5a80', '#4a8cb8', '#7ab8de', '#b4e2fa'] as const
const IRIS = ['#0d2340', '#1f4f86', '#4f8ad6', '#a4ccff', '#ffffff'] as const

export function drawReflection(frame: number): PixelGrid {
  const c = new Canvas(132, 132)
  const ph = phase(frame)
  const bob = Math.round(Math.sin(ph) * 1.5)
  thread(c, 28 + bob)

  legPairs(c, [
    [[50, 56], [22, 30], [10, 50], [4, 70]],
    [[44, 68], [12, 60], [4, 86], [4, 104]],
    [[48, 82], [18, 90], [12, 110], [14, 128]],
  ], ph, { ramp: CRYSTAL, spec: '#ffffff', r: [3.4, 2.6, 1.6], knee: '#ffffff' }, 2)

  const T: Pt = [CX, 28 + bob], L: Pt = [30, 70 + bob], R: Pt = [102, 70 + bob], B: Pt = [CX, 114 + bob], M: Pt = [CX, 70 + bob]
  const flat = (shape: readonly Pt[], idx: number) => c.shape(poly(shape), { ramp: GLASS, flat: idx })
  // Quatro facetas, cada uma num tom: a luz vem do alto à esquerda.
  flat([T, L, M], 4)
  flat([T, R, M], 3)
  flat([L, B, M], 2)
  flat([R, B, M], 1)
  // Mesa: a faceta lisa de cima.
  const t: Pt = [CX, 44 + bob], l: Pt = [46, 66 + bob], r: Pt = [86, 66 + bob], b: Pt = [CX, 84 + bob]
  c.shape(poly([t, l, b, r]), { ramp: GLASS, round: 6, spec: '#ffffff', specAt: 0.97 })
  // Lapidação: linhas da mesa até as pontas.
  for (const [a, z] of [[t, T], [l, L], [r, R], [b, B]] as const) c.line(a[0], a[1], z[0], z[1], GLASS[0])

  // Faixa de luz atravessando o vidro.
  const body = poly([T, L, B, R])
  const band = -50 + frame * 16
  for (let y = 26; y < 118; y++) for (let x = 28; x < 104; x++) {
    const d = x + y - CX - 70 - band
    if (body(x, y) && d >= 0 && d < 5) c.dot(x, y, d < 2 ? '#ffffff' : GLASS[5])
  }

  // Olhos na mesa, frios e atentos.
  eye(c, CX - 9, 64 + bob, 5, 5.5, IRIS, '#06101f')
  eye(c, CX + 9, 64 + bob, 5, 5.5, IRIS, '#06101f')
  for (const s of [-1, 1]) { c.line(CX + s * 3, 58 + bob, CX + s * 15, 53 + bob, GLASS[0]); c.line(CX + s * 3, 57 + bob, CX + s * 15, 52 + bob, GLASS[0]) }
  // O reflexo: olhos apagados de ponta-cabeça na faceta de baixo.
  for (const s of [-1, 1]) {
    const x = CX + s * 6, y = 96 + bob
    c.dot(x, y, GLASS[0]).dot(x + 1, y, GLASS[0]).dot(x, y - 1, IRIS[2]).dot(x + 1, y - 1, IRIS[2]).dot(x, y - 2, GLASS[0]).dot(x + 1, y - 2, GLASS[0])
  }

  // Patas da frente segurando um caco de espelho.
  const shard = union(poly([[CX - 8, 118 + bob], [CX + 6, 114 + bob], [CX + 9, 126 + bob], [CX - 5, 129 + bob]]))
  c.shape(shard, { ramp: GLASS, round: 3, spec: '#ffffff', specAt: 0.9 })
  c.line(CX - 4, 124 + bob, CX + 5, 117 + bob, '#ffffff')
  for (const side of [-1, 1]) {
    const sx = mirror(side)
    const g = Math.sin(ph + 1) * 0.8
    leg(c, [[sx(52), 96 + bob], [sx(40), 104 + g], [sx(50), 116 + bob], [sx(58), 120 + bob]], { ramp: CRYSTAL, spec: '#ffffff', r: [3.2, 2.4, 1.6] })
  }

  // Cintilos que acendem e somem.
  if (frame === 1 || frame === 2) sparkle(c, 92, 50 + bob, frame === 1 ? 2 : 4)
  if (frame === 5 || frame === 6) sparkle(c, 40, 88 + bob, frame === 5 ? 2 : 4)
  if (frame === 3) sparkle(c, CX, 30 + bob, 3)
  return c.toGrid(OUT)
}
