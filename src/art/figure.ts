import { mix } from './logo.ts'
import type { PixelGrid } from './pixelGrid.ts'

/** Cor de uma região: base, luz no alto à esquerda e sombra embaixo à direita. */
export interface Tone {
  readonly base: string
  readonly light?: string
  readonly dark?: string
  /** Retícula de 1 bit: fração de tinta (0 a 1) em vez de cor cheia; o resto fica no papel. */
  readonly dither?: number
  /** Sem contorno nas bordas com regiões de trás (brilhos, bordados). */
  readonly flat?: boolean
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
/** Limiar de Bayer 4×4, de 0 a 1: base de toda retícula em pixel. */
export const bayer = (x: number, y: number): number => ((BAYER[(y & 3) * 4 + (x & 3)] ?? 0) + 0.5) / 16

/**
 * Figura montada por regiões, como uma ilustração em camadas: cada forma nova
 * fica na frente e ganha contorno onde encosta no fundo ou no que está atrás.
 * Depois vem o sombreado em degraus e os detalhes pixel a pixel.
 */
export class Figure {
  readonly w: number
  readonly h: number
  private readonly tones: (Tone | null)[]
  private readonly groups: number[]
  private readonly marks: { x: number; y: number; color: string }[] = []
  private next = 0

  constructor(w: number, h: number) {
    this.w = w
    this.h = h
    this.tones = Array<Tone | null>(w * h).fill(null)
    this.groups = Array<number>(w * h).fill(-1)
  }

  /** Região nova onde `test` vale; `join` mantém o grupo anterior (formas da mesma peça). */
  fill(tone: Tone, test: (x: number, y: number) => boolean, join = false): this {
    if (!join) this.next++
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!test(x, y)) continue
      this.tones[y * this.w + x] = tone
      this.groups[y * this.w + x] = this.next
    }
    return this
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, tone: Tone, join = false): this {
    return this.fill(tone, (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, join)
  }

  rect(x0: number, y0: number, w: number, h: number, tone: Tone, join = false): this {
    return this.fill(tone, (x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h, join)
  }

  /** Polígono pelos centros dos pixels. */
  poly(points: readonly (readonly [number, number])[], tone: Tone, join = false): this {
    return this.fill(tone, (x, y) => {
      let inside = false
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i] as readonly [number, number], [xj, yj] = points[j] as readonly [number, number]
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
      }
      return inside
    }, join)
  }

  /** Detalhe pixel a pixel, por cima de tudo. Com `mirror`, repete do outro lado do eixo. */
  dot(x: number, y: number, color: string, mirror = false): this {
    this.marks.push({ x, y, color })
    if (mirror) this.marks.push({ x: this.w - 1 - x, y, color })
    return this
  }

  line(x0: number, y0: number, x1: number, y1: number, color: string, mirror = false): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
    for (let k = 0; k <= n; k++) this.dot(Math.round(x0 + ((x1 - x0) * k) / Math.max(1, n)), Math.round(y0 + ((y1 - y0) * k) / Math.max(1, n)), color, mirror)
    return this
  }

  /** Desenha em (ox, oy). `paper` é a cor das falhas de retícula. */
  draw(g: PixelGrid, ox: number, oy: number, outline: string, paper = '#ffffff'): void {
    const { w, h } = this
    const group = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : (this.groups[y * w + x] as number))
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const tone = this.tones[y * w + x]
      if (!tone) continue
      const me = group(x, y)
      const near = [group(x - 1, y), group(x + 1, y), group(x, y - 1), group(x, y + 1)]
      if (near.some((n) => n === -1) || (!tone.flat && near.some((n) => n !== -1 && n < me))) { g.set(ox + x, oy + y, outline); continue }
      const lit = group(x - 1, y - 1) !== me || group(x - 1, y) !== me
      const shade = group(x + 1, y + 1) !== me || group(x + 2, y + 2) !== me || (tone.dither !== undefined && group(x + 3, y + 3) !== me)
      if (tone.dither !== undefined) {
        const amount = Math.min(1, Math.max(0, tone.dither + (shade ? 0.5 : lit ? -0.45 : 0)))
        g.set(ox + x, oy + y, bayer(x, y) < amount ? tone.base : paper)
        continue
      }
      g.set(ox + x, oy + y, shade && tone.dark ? tone.dark : lit && tone.light ? tone.light : tone.base)
    }
    for (const m of this.marks) g.set(ox + m.x, oy + m.y, m.color)
  }
}

/** Tom com luz e sombra derivadas da cor base. */
export const tone = (base: string, light = 0.35, dark = 0.3, shadow = '#000000'): Tone =>
  ({ base, light: mix(base, '#ffffff', light), dark: mix(base, shadow, dark) })
