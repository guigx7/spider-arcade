import type { PixelGrid } from '../pixelGrid.ts'
import { Canvas, capsule, circle, curve, ellipse, hash, minus, poly, union, type Mask } from './engine.ts'
import { FRAMES, GOLD, OUT, PAPER, S, CX, SILK } from './kit.ts'

/**
 * O Colecionador: aranha-paus marrom de cartola, monóculo de ouro e bigode de
 * seda, com um leque de cartas roubadas nas patas da frente.
 */
const FUR = ['#24120a', '#3c2012', '#5e3418', '#844b22', '#ac6a34', '#d4945a', '#f0c48a'] as const
const LEG = ['#1c0e08', '#2e180c', '#4a2814', '#6c3e1e', '#925a2e', '#b87c48'] as const
const HAT = ['#0e0a12', '#1c1524', '#2c2238', '#40324f', '#5c4a70'] as const
const BAND = ['#3a0a16', '#6e1026', '#9e2038', '#c83a52'] as const
const EYE = ['#062418', '#0f4a30', '#1f8a52', '#45d68a', '#b8ffd8'] as const
const RED = '#c42a46', INK = '#2c1d4a'

export function drawCollector(frame: number): PixelGrid {
  const frames = FRAMES
  const c = new Canvas(S, S)
  const ph = (frame / frames) * Math.PI * 2
  // Respiração: o corpo estica e encolhe preso no alto (o fio).
  const br = 1 + 0.03 * Math.sin(ph)
  const by = (y: number) => 30 + (y - 30) / br
  const B = (m: Mask): Mask => (x, y) => m(x, by(y))
  const bob = Math.round(Math.sin(ph) * 1.2)

  // Fio de seda do alto até a cartola.
  for (let y = 0; y < 16; y++) c.dot(CX, y, y % 7 === 3 ? SILK[4] : SILK[2])

  // ---- Patas de trás (três por lado), em três segmentos, com ondulação.
  const leg = (pts: readonly (readonly [number, number])[], spec = true) => {
    const [h, k, a, f] = pts as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]]
    c.shape(capsule(h[0], h[1], k[0], k[1], 4.6, 3.6), { ramp: LEG, round: 3.5, spec: spec ? '#c49a6c' : undefined, specAt: 0.9 })
    c.shape(capsule(k[0], k[1], a[0], a[1], 3.4, 2.4), { ramp: LEG, round: 3, spec: spec ? '#c49a6c' : undefined, specAt: 0.9 })
    c.shape(capsule(a[0], a[1], f[0], f[1], 2.2, 1), { ramp: LEG, round: 2 })
    c.dot(k[0], k[1] - 2, LEG[4]).dot(k[0] + 1, k[1] - 2, '#c49a6c')
  }
  const backs: [number, number, number, number, number, number, number, number][] = [
    // quadril, joelho, tornozelo e ponta do lado esquerdo; o direito espelha
    [48, 56, 24, 26, 12, 44, 6, 62],
    [44, 66, 14, 52, 6, 78, 4, 96],
    [46, 78, 20, 82, 12, 104, 12, 122],
  ]
  backs.forEach(([hx, hy, kx, ky, ax, ay, fx, fy], i) => {
    for (const side of [-1, 1]) {
      const sx = (x: number) => (side < 0 ? x : S - 1 - x)
      const wave = Math.sin(ph + i * 1.1 + (side > 0 ? Math.PI : 0)) * 1.8
      leg([[sx(hx), hy], [sx(kx), ky + wave], [sx(ax) - side * wave * 0.4, ay + wave * 0.7], [sx(fx) - side * wave * 0.3, fy + wave * 0.3]])
    }
  })

  // ---- Corpo: o naipe de paus em três lobos peludos.
  const stem = poly([[CX - 5, 80], [CX + 5, 80], [CX + 8, 92], [CX + 14, 99], [CX - 14, 99], [CX - 8, 92]])
  c.shape(B(stem), { ramp: FUR, round: 5, grain: 0.1 })
  const furry = { ramp: FUR, round: 17, grain: 0.1, spec: '#ecc896', specAt: 0.975 }
  c.shape(B(circle(CX - 21, 70, 18.5)), furry)
  c.shape(B(circle(CX + 21, 70, 18.5)), furry)
  c.shape(B(circle(CX, 48, 19.5)), furry)
  c.shape(B(ellipse(CX, 66, 13, 12)), { ...furry, soft: true, round: 12 })
  // Pelagem: tracinhos claros no lado da luz e escuros no da sombra.
  const body = union(circle(CX - 21, 70, 18.5), circle(CX + 21, 70, 18.5), circle(CX, 48, 19.5), circle(CX, 68, 15.5))
  for (let y = 26; y < 92; y++) for (let x = 0; x < S; x++) {
    if (!body(x, y) || !body(x + 2, y + 3) || !body(x - 2, y - 3)) continue
    const r = hash(x, y, 7)
    if (r < 0.035) { const lit = x + y < CX + 66; c.dot(x, by(y), lit ? FUR[5] : FUR[1]).dot(x + 1, by(y + 1), lit ? FUR[4] : FUR[1]) }
  }

  // ---- Rosto.
  const ey = 62 + bob * 0
  // Sobrancelhas de quem já sabe o preço de tudo.
  c.line(CX - 20, by(ey - 9), CX - 10, by(ey - 7), OUT)
  c.line(CX - 20, by(ey - 8), CX - 10, by(ey - 6), FUR[1])
  // Olho esquerdo, semicerrado de desdém.
  c.shape(B(ellipse(CX - 14, ey, 5.5, 4.6)), { ramp: EYE, round: 3, spec: EYE[4], specAt: 0.9 })
  c.shape(B(poly([[CX - 21, ey - 6], [CX - 7, ey - 6], [CX - 7, ey - 2], [CX - 21, ey - 1]])), { ramp: FUR, round: 2, flat: 2 })
  c.dot(CX - 15, by(ey + 1), '#04140c').dot(CX - 14, by(ey + 1), '#04140c').dot(CX - 15, by(ey + 2), '#04140c')
  // Olho direito arregalado atrás do monóculo.
  c.shape(B(ellipse(CX + 14, ey, 6.2, 6)), { ramp: EYE, round: 3 })
  c.shape(B(ellipse(CX + 14, ey + 1, 2.6, 3)), { ramp: ['#020a06', '#04140c', '#082818'], round: 1, flat: 1 })
  c.dot(CX + 12, by(ey - 2), EYE[4]).dot(CX + 13, by(ey - 2), EYE[4]).dot(CX + 12, by(ey - 1), EYE[3])
  // Olhinhos de cima.
  for (const s of [-1, 1]) c.shape(B(circle(CX + s * 7, 49, 2.2)), { ramp: EYE, round: 1 })
  // Monóculo: aro de ouro, lente e corrente balançando.
  const ring = minus(ellipse(CX + 14, ey, 9, 9), ellipse(CX + 14, ey, 7, 7))
  c.shape(B(ring), { ramp: GOLD, round: 1.5, spec: GOLD[4], specAt: 0.9 })
  const glint = frame === 3 || frame === 4
  for (let k = -5; k <= 5; k++) {
    const gx = CX + 14 + k, gy = by(ey - k - (frame - 3.5) * 2)
    if (glint && Math.abs(k) < 4) c.dot(gx, gy, '#ffffff')
  }
  c.dot(CX + 10, by(ey - 5), '#ffffff')
  const swing = Math.sin(ph + 0.6) * 3
  const chain: [number, number][] = [[CX + 22, by(ey + 4)], [CX + 26 + swing * 0.4, by(ey + 14)], [CX + 22 + swing, by(ey + 24)], [CX + 14 + swing * 0.6, by(ey + 28)]]
  for (let k = 0; k < chain.length - 1; k++) {
    const [ax, ay] = chain[k] as [number, number], [bx2, by2] = chain[k + 1] as [number, number]
    const n = Math.ceil(Math.hypot(bx2 - ax, by2 - ay))
    for (let t = 0; t <= n; t++) c.dot(ax + ((bx2 - ax) * t) / n, ay + ((by2 - ay) * t) / n, t % 3 === 0 ? GOLD[4] : t % 3 === 1 ? GOLD[2] : GOLD[1])
  }
  // Bigode de seda enrolado nas pontas.
  const stache = union(
    curve([[CX, by(72)], [CX - 8, by(70)], [CX - 15, by(73)], [CX - 17, by(69)]], 2.2, 1),
    curve([[CX, by(72)], [CX + 8, by(70)], [CX + 15, by(73)], [CX + 17, by(69)]], 2.2, 1),
  )
  c.shape(stache, { ramp: SILK, round: 1.6 })
  // Sorriso torto com um dente de ouro.
  c.line(CX - 5, by(77), CX + 6, by(76), OUT)
  c.dot(CX + 6, by(75), OUT)
  c.dot(CX + 2, by(77), GOLD[3]).dot(CX + 3, by(77), GOLD[3])
  // Quelíceras.
  for (const s of [-1, 1]) c.shape(B(capsule(CX + s * 3, 79, CX + s * 2, 84, 1.8, 1)), { ramp: LEG, round: 1 })

  // ---- Cartola com uma carta roubada na fita.
  const hy = 14 + bob * 0
  c.shape(B(poly([[CX - 12, hy], [CX + 12, hy], [CX + 11, hy + 19], [CX - 11, hy + 19]])), { ramp: HAT, round: 4, spec: HAT[4], specAt: 0.93 })
  c.shape(B(poly([[CX - 11, hy + 13], [CX + 11, hy + 13], [CX + 11, hy + 17], [CX - 11, hy + 17]])), { ramp: BAND, round: 1.5 })
  c.shape(B(ellipse(CX, hy + 20, 19, 3.6)), { ramp: HAT, round: 2 })
  const card = poly([[CX + 4, hy + 2], [CX + 12, hy], [CX + 15, hy + 12], [CX + 7, hy + 14]])
  c.shape(B(card), { ramp: PAPER, round: 2 })
  c.dot(CX + 9, by(hy + 4), RED).dot(CX + 10, by(hy + 4), RED).dot(CX + 9, by(hy + 5), RED)
  c.dot(CX + 11, by(hy + 9), RED).dot(CX + 10, by(hy + 10), RED)

  // ---- Leque de cartas roubadas, seguro pelas patas da frente.
  const fanY = 108 + Math.round(Math.sin(ph) * 1)
  const pick = frame >= 2 && frame <= 5 ? [0, -2, -4, -4, -2, 0][frame] ?? 0 : 0
  const faces: [string, string][] = [['A', INK], ['K', RED], ['Q', INK], ['J', RED], ['7', INK]]
  faces.forEach(([, ink], i) => {
    const a = (-0.62 + i * 0.31)
    const cx = CX + Math.sin(a) * 20, cy = fanY - Math.cos(a) * 8 + (i === 2 ? pick : 0)
    const ca = Math.cos(a), sa = Math.sin(a)
    const corner = (u: number, v: number): [number, number] => [cx + u * ca - v * sa, cy + u * sa + v * ca]
    const quad = poly([corner(-9, -13), corner(9, -13), corner(9, 13), corner(-9, 13)])
    c.shape(quad, { ramp: PAPER, round: 2 })
    // Índice e naipe no canto, inclinados com a carta.
    const [ix, iy] = corner(-6, -9)
    c.dot(ix, iy, ink).dot(ix, iy + 1, ink).dot(ix + 1, iy, ink).dot(ix, iy + 2, ink)
    const [px, py] = corner(1, -1)
    c.dot(px, py, ink).dot(px + 1, py, ink).dot(px - 1, py, ink).dot(px, py - 1, ink).dot(px, py + 1, ink)
    const [lx, ly] = corner(6, 10)
    c.dot(lx, ly, ink)
  })
  // Patas da frente agarrando o leque.
  for (const side of [-1, 1]) {
    const sx = (x: number) => (side < 0 ? x : S - 1 - x)
    const grip = Math.sin(ph * 1) * 0.8
    leg([[sx(50), by(84)], [sx(30), 92 + grip], [sx(32), 106], [sx(42), fanY + 4]])
  }

  return c.toGrid(OUT)
}

