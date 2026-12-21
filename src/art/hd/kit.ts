import type { Canvas} from './engine.ts';
import { capsule, ellipse, hash, type Mask } from './engine.ts'

/** Retângulo de cantos redondos. */
export const rrect = (x0: number, y0: number, x1: number, y1: number, r: number): Mask => (x, y) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r)
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
}

/** Peças comuns das aranhas grandes dos chefes: 132×132, 8 quadros de animação parada. */
export const S = 132
export const CX = 66
export const FRAMES = 8
export const OUT = '#170d22'
export const SILK = ['#8a7a62', '#b9a77f', '#dccaa4', '#f3e6c8', '#fffaf0'] as const
export const GOLD = ['#5a3608', '#8a5a10', '#c98a1c', '#f2c14e', '#fff0b0'] as const
export const PAPER = ['#a8987a', '#d6c8a8', '#ece2c8', '#f7f0de'] as const

export type Pt = readonly [number, number]
export type Ramp = readonly string[]

/** Fase do quadro, de 0 a 2π. */
export const phase = (frame: number): number => (frame / FRAMES) * Math.PI * 2

/** Espelha um x para o lado direito. */
export const mirror = (side: number) => (x: number): number => (side < 0 ? x : S - 1 - x)

/** Fio de seda do alto até `to`. */
export function thread(c: Canvas, to: number, x = CX): void {
  for (let y = 0; y < to; y++) c.dot(x, y, y % 7 === 3 ? SILK[4] : SILK[2])
}

export interface LegStyle {
  readonly ramp: Ramp
  readonly spec?: string
  /** Grossura da coxa, da canela e da ponta. */
  readonly r?: readonly [number, number, number]
  /** Cor do joelho aceso. */
  readonly knee?: string
}

/** Pata em três segmentos: quadril, joelho, tornozelo e ponta. */
export function leg(c: Canvas, [h, k, a, f]: readonly [Pt, Pt, Pt, Pt], st: LegStyle): void {
  const [r0, r1, r2] = st.r ?? [4.6, 3.4, 2.2]
  const o = { ramp: st.ramp, spec: st.spec, specAt: 0.9 }
  c.shape(capsule(h[0], h[1], k[0], k[1], r0, r0 * 0.78), { ...o, round: r0 * 0.75 })
  c.shape(capsule(k[0], k[1], a[0], a[1], r1, r1 * 0.7), { ...o, round: r1 * 0.85 })
  c.shape(capsule(a[0], a[1], f[0], f[1], r2, 1), { ramp: st.ramp, round: r2 * 0.9 })
  if (st.knee) c.dot(k[0], k[1] - Math.round(r0 * 0.5), st.knee).dot(k[0] + 1, k[1] - Math.round(r0 * 0.5), st.knee)
}

/** Patas do lado esquerdo [quadril, joelho, tornozelo, ponta], espelhadas e ondulando com a fase. */
export function legPairs(c: Canvas, left: readonly (readonly [Pt, Pt, Pt, Pt])[], ph: number, st: LegStyle, amp = 1.8): void {
  left.forEach(([h, k, a, f], i) => {
    for (const side of [-1, 1]) {
      const sx = mirror(side)
      const wave = Math.sin(ph + i * 1.1 + (side > 0 ? Math.PI : 0)) * amp
      leg(c, [[sx(h[0]), h[1]], [sx(k[0]), k[1] + wave], [sx(a[0]) - side * wave * 0.4, a[1] + wave * 0.7], [sx(f[0]) - side * wave * 0.3, f[1] + wave * 0.3]], st)
    }
  })
}

/** Olho redondo com pupila e brilho; `squint` fecha a pálpebra de cima (0 a 1). */
export function eye(c: Canvas, x: number, y: number, rx: number, ry: number, ramp: Ramp, pupil: string, lid?: Ramp, squint = 0): void {
  c.shape(ellipse(x, y, rx, ry), { ramp, round: Math.min(rx, ry) * 0.6, spec: ramp[ramp.length - 1], specAt: 0.92 })
  c.shape(ellipse(x + 0.5, y + 0.8, rx * 0.42, ry * 0.5), { ramp: [pupil, pupil, pupil], round: 1, flat: 1 })
  c.dot(x - rx * 0.35, y - ry * 0.4, '#ffffff')
  if (lid && squint > 0) {
    const top = y - ry - 1, cut = top + (ry * 2 + 2) * squint
    const m: Mask = (px, py) => py <= cut && ((px - x) / (rx + 1.2)) ** 2 + ((py - y) / (ry + 1.2)) ** 2 <= 1
    c.shape(m, { ramp: lid, round: 2 })
  }
}

/** Cintilo em cruz, de tamanho `r`. */
export function sparkle(c: Canvas, x: number, y: number, r: number, color = '#ffffff'): void {
  for (let k = -r; k <= r; k++) { c.dot(x + k, y, Math.abs(k) === r ? GOLD[4] : color); c.dot(x, y + k, Math.abs(k) === r ? GOLD[4] : color) }
}

/** Grão de poeira `k` caindo: nasce embaixo do corpo e desce com os quadros. */
export function hashDot(px: (string | null)[], w: number, k: number, frame: number, x0: number, x1: number, colors: readonly string[]): void {
  const x = Math.round(x0 + hash(k, 1) * (x1 - x0))
  const y = Math.round(104 + hash(k, 2) * 10 + (frame - 2) * (3 + hash(k, 3) * 3))
  if (y < 0 || y >= px.length / w || x < 0 || x >= w) return
  if (px[y * w + x]) return
  px[y * w + x] = colors[k % colors.length] as string
}
