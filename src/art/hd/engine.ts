import { PixelGrid } from '../pixelGrid.ts'

/** Pixel art com volume: cada peça é uma máscara, sombreada por um campo de altura e luz do alto à esquerda. */
export type Mask = (x: number, y: number) => boolean
export interface PartOpts {
  /** Cores do escuro ao claro. ramp[0] é o contorno interno da peça. */
  ramp: readonly string[]
  /** Raio de arredondamento: quanto o volume demora a "subir" a partir da borda. */
  round?: number
  /** Brilho especular (cor) e o limiar para aparecer. */
  spec?: string
  specAt?: number
  /** Textura: fração de pixels que descem um tom (pelo, pedra). */
  grain?: number
  /** Sem contorno com o que está atrás. */
  soft?: boolean
  /** Tons fixos, sem luz: índice da rampa. */
  flat?: number
}

const LX = -0.55, LY = -0.75, LZ = 0.95
const LN = Math.hypot(LX, LY, LZ)
const L = [LX / LN, LY / LN, LZ / LN] as const

export const hash = (x: number, y: number, s = 0): number => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export class Canvas {
  readonly w: number
  readonly h: number
  readonly color: (string | null)[]
  readonly part: Int32Array
  readonly ramps: (readonly string[])[] = []
  readonly softs: boolean[] = []
  private next = 0

  constructor(w: number, h: number) {
    this.w = w; this.h = h
    this.color = Array<string | null>(w * h).fill(null)
    this.part = new Int32Array(w * h).fill(-1)
  }

  /** Peça nova, por cima do que já está desenhado. */
  shape(mask: Mask, o: PartOpts): number {
    const { w, h } = this
    const id = this.next++
    this.ramps[id] = o.ramp
    this.softs[id] = o.soft ?? false
    const inside = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask(x, y)) inside[y * w + x] = 1
    // Distância até a borda (chanfro 3-4).
    const INF = 1e9
    const d = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) d[i] = inside[i] ? INF : 0
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : (d[y * w + x] as number))
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!inside[i]) continue
      d[i] = Math.min(d[i] as number, at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4)
    }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x
      if (!inside[i]) continue
      d[i] = Math.min(d[i] as number, at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4)
    }
    const R = o.round ?? 8
    const height = (x: number, y: number) => {
      const t = Math.min(1, at(x, y) / 3 / R)
      return Math.sqrt(1 - (1 - t) ** 2) * R
    }
    const n = o.ramp.length
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!inside[i]) continue
      let idx: number
      if (o.flat !== undefined) idx = o.flat
      else {
        const nx = -(height(x + 1, y) - height(x - 1, y)) / 2
        const ny = -(height(x, y + 1) - height(x, y - 1)) / 2
        const nn = Math.hypot(nx, ny, 1)
        const dot = (nx * L[0] + ny * L[1] + L[2]) / nn
        let I = 0.1 + 0.92 * Math.max(0, dot) ** 2.2
        // Oclusão na borda do lado da sombra: o volume vira para longe da luz.
        const edge = at(x, y) / 3
        if (edge < 2.2 && dot < 0.75) I -= 0.18
        if (o.grain && hash(x, y, id) < o.grain) I -= 0.16
        idx = Math.max(1, Math.min(n - 1, Math.floor(I * n)))
        if (o.spec) {
          // Reflexo do espelho: R = 2(n·L)n - L, visto de frente.
          const rz = 2 * dot * (1 / nn) - L[2]
          if (rz > (o.specAt ?? 0.97)) { this.color[i] = o.spec; this.part[i] = id; continue }
        }
      }
      this.color[i] = o.ramp[idx] as string
      this.part[i] = id
    }
    return id
  }

  /** Pixel solto por cima, sem mexer nas peças. */
  dot(x: number, y: number, c: string): this {
    x = Math.round(x); y = Math.round(y)
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this
    this.color[y * this.w + x] = c
    return this
  }

  line(x0: number, y0: number, x1: number, y1: number, c: string): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
    for (let k = 0; k <= n; k++) this.dot(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, c)
  }

  /** Grade final, com contorno. */
  toGrid(out: string, post?: (px: (string | null)[]) => void): PixelGrid {
    const g = new PixelGrid(this.w, this.h)
    const px = this.outline(out)
    post?.(px)
    px.forEach((c, i) => { if (c) g.set(i % this.w, Math.floor(i / this.w), c) })
    return g
  }

  /** Contorno: escuro na silhueta, tom 0 da peça da frente onde ela encosta numa de trás. */
  outline(out: string): (string | null)[] {
    const { w, h } = this
    const res = this.color.slice()
    const pid = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : (this.part[y * w + x] as number))
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const me = pid(x, y)
      if (me < 0) continue
      const near = [pid(x - 1, y), pid(x + 1, y), pid(x, y - 1), pid(x, y + 1)]
      if (near.some((p) => p < 0)) res[y * w + x] = out
      else if (!this.softs[me] && near.some((p) => p < me && !this.softs[p] && p >= 0)) res[y * w + x] = (this.ramps[me] as readonly string[])[0] as string
    }
    return res
  }
}

/* ---------- formas ---------- */

export const circle = (cx: number, cy: number, r: number): Mask => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r
export const ellipse = (cx: number, cy: number, rx: number, ry: number): Mask => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
export const union = (...ms: Mask[]): Mask => (x, y) => ms.some((m) => m(x, y))
export const minus = (a: Mask, b: Mask): Mask => (x, y) => a(x, y) && !b(x, y)
export const poly = (pts: readonly (readonly [number, number])[]): Mask => (x, y) => {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i] as readonly [number, number], [xj, yj] = pts[j] as readonly [number, number]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
/** Cápsula afinando de r0 a r1 entre dois pontos. */
export const capsule = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number): Mask => (x, y) => {
  const dx = x1 - x0, dy = y1 - y0
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)))
  const r = r0 + (r1 - r0) * t
  return (x - (x0 + dx * t)) ** 2 + (y - (y0 + dy * t)) ** 2 <= r * r
}
/** Curva quadrática grossa, para patas e correntes. */
export const curve = (pts: readonly (readonly [number, number])[], r0: number, r1: number): Mask => {
  const segs: Mask[] = []
  const n = pts.length - 1
  for (let k = 0; k < n; k++) {
    const [ax, ay] = pts[k] as readonly [number, number], [bx, by] = pts[k + 1] as readonly [number, number]
    segs.push(capsule(ax, ay, bx, by, r0 + ((r1 - r0) * k) / n, r0 + ((r1 - r0) * (k + 1)) / n))
  }
  return union(...segs)
}

