import type { PixelGrid } from '../pixelGrid.ts'
import { Canvas, capsule, circle, curve, ellipse, poly, union } from './engine.ts'
import { CX, GOLD, OUT, SILK, eye, leg, legPairs, mirror, phase, sparkle, thread } from './kit.ts'

/**
 * A Tecelã: espadas dourada, a maior da corte, diante da própria teia bordada.
 * Tece com uma agulha de ouro: o fio sobe e desce e a teia cintila onde ela passa.
 */
const GILT = ['#3a2404', '#6a4408', '#9c6a10', '#d09a24', '#f0c850', '#fff0b0'] as const
const LEGS = ['#2a1a04', '#4a3008', '#7a5210', '#a87a20', '#d8a840'] as const
const LID = ['#3a2404', '#6a4408', '#9c6a10', '#d09a24'] as const
const IRIS = ['#2a0a2a', '#5a1a5a', '#a03aa0', '#e08ae0', '#ffe0ff'] as const

export function drawWeaver(frame: number): PixelGrid {
  const c = new Canvas(132, 132)
  const ph = phase(frame)

  // Teia bordada atrás de tudo: raios e anéis em fio de ouro velho.
  const WX = CX, WY = 60
  const spokes = 12
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2 + 0.13
    for (let r = 4; r < 62; r++) c.dot(WX + Math.cos(a) * r, WY + Math.sin(a) * r * 0.92, r % 9 === 0 ? GILT[3] : GILT[1])
  }
  for (let ring = 10; ring < 62; ring += 9) {
    for (let k = 0; k < spokes; k++) {
      const a0 = (k / spokes) * Math.PI * 2 + 0.13, a1 = ((k + 1) / spokes) * Math.PI * 2 + 0.13
      const sag = 0.86
      const x0 = WX + Math.cos(a0) * ring, y0 = WY + Math.sin(a0) * ring * 0.92
      const x1 = WX + Math.cos(a1) * ring, y1 = WY + Math.sin(a1) * ring * 0.92
      const mx = WX + Math.cos((a0 + a1) / 2) * ring * sag, my = WY + Math.sin((a0 + a1) / 2) * ring * 0.92 * sag
      // Onde a agulha acabou de passar, o fio acende.
      const lit = Math.abs(((k - frame * 1.5 + spokes) % spokes)) < 1.5 && ring > 30
      const col = lit ? GILT[5] : GILT[2]
      c.line(x0, y0, mx, my, col)
      c.line(mx, my, x1, y1, col)
    }
  }
  thread(c, 30)

  legPairs(c, [
    [[50, 58], [22, 24], [8, 44], [2, 64]],
    [[46, 70], [10, 60], [2, 86], [2, 104]],
    [[50, 84], [18, 94], [10, 114], [12, 130]],
  ], ph, { ramp: LEGS, spec: GILT[5], r: [4.4, 3.2, 2], knee: GILT[5] }, 1.6)

  // Corpo de espadas: a ponta sobe, dois lobos embaixo e o cabo.
  const breathe = Math.sin(ph) * 0.8
  const spade = union(
    poly([[CX, 30 - breathe], [CX + 30, 70], [CX - 30, 70]]),
    circle(CX - 15, 76, 17 + breathe * 0.4),
    circle(CX + 15, 76, 17 + breathe * 0.4),
    ellipse(CX, 62, 22, 22),
  )
  c.shape(poly([[CX - 4, 88], [CX + 4, 88], [CX + 9, 104], [CX - 9, 104]]), { ramp: GILT, round: 4 })
  c.shape(spade, { ramp: GILT, round: 15, spec: '#ffffff', specAt: 0.975, grain: 0.04 })
  // Bordado no ventre: uma teia pequena em fio escuro.
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6
    c.line(CX, 84, CX + Math.cos(a) * 9, 84 + Math.sin(a) * 6, GILT[1])
  }
  for (const r of [4, 8]) for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * Math.PI * 2 + Math.PI / 6, a1 = ((k + 1) / 6) * Math.PI * 2 + Math.PI / 6
    c.line(CX + Math.cos(a0) * r, 84 + Math.sin(a0) * r * 0.66, CX + Math.cos(a1) * r, 84 + Math.sin(a1) * r * 0.66, GILT[1])
  }
  // Tiara de ouro na ponta, com uma gota violeta.
  c.shape(union(ellipse(CX, 40, 7, 2.4), poly([[CX - 3, 40], [CX, 32], [CX + 3, 40]])), { ramp: GOLD, round: 1.4, spec: GOLD[4], specAt: 0.85 })
  c.shape(circle(CX, 36, 1.8), { ramp: IRIS, round: 1 })

  // Olhos de pálpebras pesadas, concentrada no bordado.
  const blink = frame === 6 ? 0.9 : 0.42
  eye(c, CX - 11, 62, 6, 6, IRIS, '#14041a', LID, blink)
  eye(c, CX + 11, 62, 6, 6, IRIS, '#14041a', LID, blink)
  for (const s of [-1, 1]) c.shape(circle(CX + s * 6, 50, 2.2), { ramp: IRIS, round: 1 })
  // Cílios longos.
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) c.line(CX + s * (6 + k * 4), 55, CX + s * (5 + k * 5), 52, OUT)

  // Agulha de ouro na pata direita, subindo e descendo com o fio.
  const stitch = Math.sin(ph) * 6
  const nx = 104, ny = 86 + stitch
  const sx = mirror(1)
  leg(c, [[sx(50), 90], [sx(34), 100], [sx(30), 92 + stitch * 0.6], [nx - 4, ny + 4]], { ramp: LEGS, spec: GILT[5], r: [4.2, 3, 2] })
  c.shape(capsule(nx - 9, ny + 13, nx + 7, ny - 12, 2, 0.8), { ramp: GOLD, round: 1, spec: '#ffffff', specAt: 0.8 })
  c.dot(nx + 4, ny - 8, OUT).dot(nx + 4, ny - 7, OUT)
  // O fio sai do olho da agulha até a teia.
  c.shape(curve([[nx + 4, ny - 7], [nx + 14, ny - 18], [nx + 4, ny - 34], [96, 34]], 0.7, 0.6), { ramp: SILK, round: 0.6, soft: true })
  // A outra pata da frente segura um carretel.
  const lx = mirror(-1)
  leg(c, [[lx(50), 90], [lx(32), 102], [lx(38), 112], [lx(46), 116]], { ramp: LEGS, spec: GILT[5], r: [4.2, 3, 2] })
  c.shape(ellipse(lx(50), 116, 5, 6), { ramp: ['#3a0a2a', '#6a1a4a', '#a03a7a', '#d86aa8', '#ffb0d8'], round: 3 })
  for (let y = 112; y <= 120; y += 2) c.line(lx(54), y, lx(46), y, '#5a1040')
  c.shape(union(ellipse(lx(50), 110, 6, 1.6), ellipse(lx(50), 122, 6, 1.6)), { ramp: GOLD, round: 1 })

  if (frame === 2 || frame === 3) sparkle(c, nx + 6, ny - 10, frame === 2 ? 2 : 3)
  return c.toGrid(OUT)
}
