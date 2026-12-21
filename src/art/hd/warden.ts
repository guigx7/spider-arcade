import type { PixelGrid } from '../pixelGrid.ts'
import { Canvas, capsule, circle, ellipse, hash, minus, poly, union } from './engine.ts'
import { CX, GOLD, OUT, legPairs, leg, mirror, phase, rrect, thread } from './kit.ts'

/**
 * O Carcereiro: um cadeado de ferro com pernas blindadas. Visor de fenda com
 * olhos de brasa, fechadura no ventre e um molho de chaves nas patas da frente.
 */
const STEEL = ['#14121c', '#262433', '#3b3a4d', '#55566b', '#767a8f', '#9ea4b8', '#cfd5e2'] as const
const IRON = ['#110f17', '#1e1c28', '#2f2d3d', '#454557', '#62647a', '#8a8ea4'] as const
const AMBER = ['#3a1a04', '#8a4a08', '#e08a18', '#ffc84a', '#fff0b0'] as const
const DIM = ['#2a1204', '#6a3406', '#b86a10', '#e8a030', '#ffd88a'] as const

export function drawWarden(frame: number): PixelGrid {
  const c = new Canvas(132, 132)
  const ph = phase(frame)
  const click = frame === 4 ? -4 : frame === 5 ? -2 : 0
  const glow = frame === 2 || frame === 3 || frame === 6
  thread(c, 12)

  legPairs(c, [
    [[40, 60], [16, 34], [8, 52], [4, 70]],
    [[36, 74], [10, 64], [4, 88], [4, 104]],
    [[40, 90], [16, 98], [12, 114], [14, 128]],
  ], ph, { ramp: IRON, spec: '#c8cde0', r: [5.2, 4, 2.6], knee: GOLD[3] }, 1.4)

  // Alça: um U grosso que sobe do corpo e abre um pouco no estalo.
  const sy = 50 + click
  const shackle = union(
    minus(ellipse(CX, sy - 4, 23, 30), ellipse(CX, sy - 4, 14, 21)),
  )
  c.shape((x, y) => shackle(x, y) && y < sy + 8 && !(x > CX + 5 && y > sy + 2 && click < 0), { ramp: STEEL, round: 4, spec: '#ffffff', specAt: 0.93 })

  // Corpo: caixa de ferro arredondada, com placa interna em relevo.
  c.shape(rrect(28, 48, 104, 106, 12), { ramp: STEEL, round: 9, grain: 0.05, spec: '#e8edf6', specAt: 0.985 })
  c.shape(rrect(35, 55, 97, 99, 7), { ramp: STEEL, round: 4, soft: true, grain: 0.04 })
  // Arranhões.
  for (const [x0, y0, x1, y1] of [[40, 86, 47, 82], [88, 58, 93, 63], [84, 92, 90, 90], [42, 60, 45, 58]] as const) c.line(x0, y0, x1, y1, STEEL[2])
  // Rebites na moldura.
  for (let x = 38; x <= 94; x += 9) for (const y of [52, 102]) { c.shape(circle(x, y, 2.2), { ramp: STEEL, round: 1.8, spec: '#ffffff', specAt: 0.75 }) }
  for (let y = 61; y <= 95; y += 9) for (const x of [31, 101]) { c.shape(circle(x, y, 2.2), { ramp: STEEL, round: 1.8, spec: '#ffffff', specAt: 0.75 }) }

  // Visor: fenda escura com dois olhos de brasa.
  c.shape(rrect(40, 62, 92, 75, 3), { ramp: ['#0a0810', '#0e0c16', '#16131f', '#1c1828'], round: 3 })
  for (const s of [-1, 1]) {
    c.shape(ellipse(CX + s * 12, 68.5, 7, 3.4), { ramp: glow ? AMBER : DIM, round: 2, spec: '#ffffff', specAt: 0.9 })
  }
  // Brasa vazando nas bordas da fenda.
  for (let x = 44; x <= 88; x += 3) if (hash(x, frame) < 0.35) c.dot(x, 63, glow ? AMBER[2] : DIM[1])
  // Sobrancelhas de ferro carrancudas.
  for (const s of [-1, 1]) c.shape(poly([[CX + s * 4, 60], [CX + s * 22, 57], [CX + s * 22, 61], [CX + s * 4, 63]]), { ramp: STEEL, round: 1.5 })

  // Fechadura no ventre, com um fio de brasa lá dentro.
  const hole = union(circle(CX, 84, 4.2), poly([[CX - 2, 86], [CX + 2, 86], [CX + 4, 96], [CX - 4, 96]]))
  c.shape(rrect(CX - 9, 77, CX + 9, 99, 5), { ramp: IRON, round: 3, spec: '#c8cde0', specAt: 0.9 })
  c.shape(hole, { ramp: ['#050308', '#0a0810', '#120f1a'], round: 1 })
  c.dot(CX, 84, glow ? AMBER[3] : DIM[2]).dot(CX, 92, glow ? AMBER[2] : DIM[1])

  // Molho de chaves balançando entre as patas da frente.
  const swing = Math.sin(ph) * 0.35
  const rx = CX, ry = 114
  c.shape(minus(circle(rx, ry, 6.5), circle(rx, ry, 4)), { ramp: GOLD, round: 1.4, spec: GOLD[4], specAt: 0.85 })
  ;[-0.5, 0, 0.5].forEach((off, i) => {
    const a = swing + off
    const bx = rx + Math.sin(a) * 6, by = ry + Math.cos(a) * 6
    const tx = rx + Math.sin(a) * 16, ty = ry + Math.cos(a) * 16
    c.shape(union(capsule(bx, by, tx, ty, 1.5, 1.5), circle(bx + Math.sin(a) * 1, by + Math.cos(a) * 1, 2.6)), { ramp: i === 1 ? IRON : GOLD, round: 1.2, spec: '#ffffff', specAt: 0.85 })
    c.dot(tx + Math.cos(a) * 2, ty - Math.sin(a) * 2, i === 1 ? IRON[3] : GOLD[2])
  })
  for (const side of [-1, 1]) {
    const sx = mirror(side)
    const g = Math.sin(ph) * 0.8
    leg(c, [[sx(44), 100], [sx(32), 108 + g], [sx(46), 116], [sx(59), ry - 1]], { ramp: IRON, spec: '#c8cde0', r: [5, 3.8, 2.4], knee: GOLD[3] })
  }
  return c.toGrid(OUT)
}
