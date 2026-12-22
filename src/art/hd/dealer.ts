import type { PixelGrid } from '../pixelGrid.ts'
import { mix } from '../logo.ts'
import { Canvas, capsule, circle, ellipse, hash, poly, union, type Mask } from './engine.ts'
import { CX, GOLD, OUT, PAPER, S, leg, legPairs, mirror, phase, sparkle, thread, type Pt } from './kit.ts'

/**
 * A aranha da casa em versão detalhada: corpo de espadas peludo, olhos grandes,
 * gravata-borboleta de ouro e um Ás de Espadas nas patas da frente. Usa a cor
 * da aranha do menu, que muda com o tema.
 */
const EYE = ['#6b6488', '#a9a2c4', '#ddd8ea', '#f6f2fb', '#ffffff'] as const
const PUPIL = '#120d24'
const MOUTH = '#1a1030'

export function drawDealer(frame: number, base: string): PixelGrid {
  const c = new Canvas(S, S)
  const ph = phase(frame)
  const FUR = [mix(base, OUT, 0.86), mix(base, OUT, 0.7), mix(base, OUT, 0.5), mix(base, OUT, 0.27), base, mix(base, '#ffffff', 0.17), mix(base, '#ffffff', 0.4)]
  const LIMB = [mix(base, OUT, 0.88), mix(base, OUT, 0.74), mix(base, OUT, 0.56), mix(base, OUT, 0.36), mix(base, OUT, 0.14), mix(base, '#ffffff', 0.22)]
  const shine = mix(base, '#ffffff', 0.78)
  // Respiração: o corpo estica e encolhe preso no fio.
  const br = 1 + 0.025 * Math.sin(ph)
  const by = (y: number) => 18 + (y - 18) / br
  const B = (m: Mask): Mask => (x, y) => m(x, by(y))
  thread(c, 20)

  legPairs(c, [
    [[44, 52], [20, 24], [9, 40], [5, 58]],
    [[40, 64], [11, 50], [5, 74], [3, 94]],
    [[44, 78], [18, 82], [11, 102], [13, 122]],
  ], ph, { ramp: LIMB, spec: shine, r: [5, 3.8, 2.5], knee: GOLD[3] }, 2)

  // Faixas escuras e cerdas nas patas, seguindo a mesma ondulação.
  for (const [i, [k, a, f]] of ([[[20, 24], [9, 40], [5, 58]], [[11, 50], [5, 74], [3, 94]], [[18, 82], [11, 102], [13, 122]]] as const).entries()) for (const side of [-1, 1]) {
    const sx = mirror(side), wave = Math.sin(ph + i * 1.1 + (side > 0 ? Math.PI : 0)) * 2
    const K: Pt = [sx(k[0]), k[1] + wave], A: Pt = [sx(a[0]) - side * wave * 0.4, a[1] + wave * 0.7], F: Pt = [sx(f[0]) - side * wave * 0.3, f[1] + wave * 0.3]
    for (const [p, q, t, r] of [[K, A, 0.35, 3], [K, A, 0.75, 2.4], [A, F, 0.3, 1.8]] as const) {
      const x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t
      c.shape(circle(x, y, r), { ramp: LIMB.slice(0, 4), round: 2, soft: true })
      c.dot(x + side * (r + 1), y - 1, LIMB[3] as string).dot(x + side * (r + 2), y - 2, LIMB[4] as string)
    }
  }

  // Corpo: a folha de espadas inteira num volume só, com o cabo embaixo.
  const stem = poly([[CX - 6, 74], [CX + 6, 74], [CX + 9, 88], [CX + 17, 97], [CX - 17, 97], [CX - 9, 88]])
  c.shape(B(stem), { ramp: FUR, round: 6, grain: 0.08 })
  const leaf = union(
    circle(CX - 20, 61, 20), circle(CX + 20, 61, 20),
    poly([[CX, 15], [CX + 4, 21], [CX + 11, 30], [CX + 22, 39], [CX + 34, 48], [CX + 30, 66], [CX, 80], [CX - 30, 66], [CX - 34, 48], [CX - 22, 39], [CX - 11, 30], [CX - 4, 21]]),
  )
  c.shape(B(leaf), { ramp: FUR, round: 19, grain: 0.07, spec: shine, specAt: 0.985 })
  // Pelagem: tufos claros do lado da luz e escuros do lado da sombra.
  for (let y = 22; y < 84; y++) for (let x = 24; x < 108; x++) {
    if (!leaf(x, y) || !leaf(x + 2, y + 3) || !leaf(x - 2, y - 3)) continue
    if (hash(x, y, 11) >= 0.05) continue
    const lit = x + y < CX + 58
    c.dot(x, by(y), (lit ? FUR[5] : FUR[2]) as string).dot(x + 1, by(y + 1), (lit ? FUR[4] : FUR[1]) as string)
  }
  // Teia de ouro bordada na testa.
  const web = GOLD[3], webDark = GOLD[2]
  for (let k = 0; k < 11; k++) c.dot(CX, by(25 + k), k % 3 === 2 ? GOLD[4] : web)
  for (const s of [-1, 1]) {
    c.line(CX, by(30), CX + s * 9, by(37), web)
    for (const [r, tone] of [[4, webDark], [8, web]] as const) c.line(CX, by(29 + r), CX + s * r, by(30 + r * 0.55), tone)
  }

  // Olhos: dois grandes, que olham de um lado para o outro, e dois pequenos em cima.
  const look = frame < 2 ? -1 : frame < 4 ? 0 : frame < 6 ? 1.6 : 0
  const blink = frame === 7 ? 1 : 0
  for (const s of [-1, 1]) {
    const x = CX + s * 13
    c.shape(B(ellipse(x, 60, 11, 12)), { ramp: [FUR[0] as string, FUR[1] as string, FUR[1] as string], round: 3 })
    if (blink) {
      c.shape(B(ellipse(x, 60, 9.5, 10.5)), { ramp: FUR, round: 7 })
      c.shape(B((px, py) => py > 61 && py < 63.4 && Math.abs(px - x) < 8), { ramp: [OUT, OUT, OUT], flat: 0 })
    } else {
      c.shape(B(ellipse(x, 60, 9.5, 10.5)), { ramp: EYE, round: 7 })
      c.shape(B(ellipse(x + look - s * 0.8, 62, 5.4, 6.6)), { ramp: [PUPIL, mix(base, PUPIL, 0.72), mix(base, PUPIL, 0.35)], round: 5 })
      c.shape(B(ellipse(x + look - s * 0.8, 62, 3, 4)), { ramp: [PUPIL, PUPIL, PUPIL], flat: 1, soft: true })
      for (const [dx, dy] of [[-3, -5], [-2, -5], [-3, -4], [-2, -4], [-1, -4], [-3, -3], [-2, -3]] as const) c.dot(x + look + dx, by(62 + dy), '#ffffff')
      c.dot(x + look + 2, by(65), '#cfc6ea')
    }
    c.shape(B(circle(CX + s * 25, 47, 3.3)), { ramp: [PUPIL, PUPIL, mix(base, PUPIL, 0.45)], round: 2 })
    c.dot(CX + s * 25 - 1, by(46), '#ffffff')
    // Sobrancelhas curtas e animadas.
    c.line(CX + s * 8, by(45 - (frame === 4 || frame === 5 ? 1 : 0)), CX + s * 17, by(44 - (frame === 4 || frame === 5 ? 2 : 0)), FUR[0] as string)
  }
  // Sorriso com dois dentinhos.
  for (let k = -6; k <= 6; k++) c.dot(CX + k, by(75.5 - (k * k) / 14), MOUTH)
  for (const s of [-1, 1]) {
    c.dot(CX + s * 7, by(71.5), MOUTH)
    c.shape(B(capsule(CX + s * 3, 75.6, CX + s * 3, 79, 1.5, 0.8)), { ramp: ['#8d86a8', '#e9e2f4', '#ffffff'], round: 1 })
  }

  // Gravata-borboleta de ouro no cabo.
  for (const s of [-1, 1]) c.shape(B(poly([[CX, 89], [CX + s * 14, 83], [CX + s * 15, 96], [CX, 91.5]])), { ramp: GOLD, round: 3, spec: GOLD[4], specAt: 0.93 })
  c.shape(B(ellipse(CX, 90, 3.6, 3.4)), { ramp: GOLD, round: 2.4, spec: '#ffffff', specAt: 0.93 })

  // O Ás de Espadas, que ela balança e faz brilhar.
  const ax = CX, ay = 113 + Math.round(Math.sin(ph) * 1)
  const at = (u: number, v: number): [number, number] => [ax + u, ay + v]
  c.shape(poly([at(-12, -16), at(12, -16), at(12, 16), at(-12, 16)]), { ramp: PAPER, round: 2.5 })
  const ink = mix(base, '#191329', 0.62)
  const pip = ['...#...', '..###..', '.#####.', '#######', '#######', '##.#.##', '...#...', '..###..']
  pip.forEach((row, j) => { [...row].forEach((ch, i) => { if (ch === '#') { const [x, y] = at(i - 3, j - 4); c.dot(x, y, ink) } }) })
  for (const [u, v, s] of [[-9, -13, 1], [9, 13, -1]] as const) for (const [i, j] of [[1, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2], [0, 3], [2, 3]] as const) { const [x, y] = at(u + i * s, v + j * s); c.dot(x, y, ink) }

  for (const side of [-1, 1]) {
    const sx = mirror(side), g = Math.sin(ph + (side > 0 ? 1 : 0)) * 1
    leg(c, [[sx(50), by(84)], [sx(31), 95 + g], [sx(38), 108 + g], [sx(54), ay + 3]], { ramp: LIMB, spec: shine, r: [4.8, 3.6, 2.4], knee: GOLD[3] })
  }
  if (frame === 3 || frame === 4) { const [x, y] = at(9, -13); sparkle(c, x, y, frame === 3 ? 2 : 4) }
  return c.toGrid(OUT)
}
