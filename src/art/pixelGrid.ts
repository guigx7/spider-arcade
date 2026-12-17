/** Tela de pixels pura (sem DOM): serve ao navegador e ao script de ícones. */
export class PixelGrid {
  readonly w: number
  readonly h: number
  readonly data: Uint8ClampedArray<ArrayBuffer>

  constructor(w: number, h: number) {
    this.w = w
    this.h = h
    this.data = new Uint8ClampedArray(w * h * 4)
  }

  set(x: number, y: number, color: string | null): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const i = (y * this.w + x) * 4
    if (color === null) {
      this.data[i + 3] = 0
      return
    }
    const n = parseInt(color.slice(1), 16)
    this.data[i] = n >> 16
    this.data[i + 1] = (n >> 8) & 255
    this.data[i + 2] = n & 255
    this.data[i + 3] = 255
  }

  rect(x: number, y: number, w: number, h: number, color: string): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, color)
  }

  frame(x: number, y: number, w: number, h: number, color: string): void {
    this.rect(x, y, w, 1, color)
    this.rect(x, y + h - 1, w, 1, color)
    this.rect(x, y, 1, h, color)
    this.rect(x + w - 1, y, 1, h, color)
  }

  line(x0: number, y0: number, x1: number, y1: number, color: string): void {
    let x = Math.round(x0), y = Math.round(y0)
    const ex = Math.round(x1), ey = Math.round(y1)
    const dx = Math.abs(ex - x), dy = -Math.abs(ey - y)
    const sx = x < ex ? 1 : -1, sy = y < ey ? 1 : -1
    let err = dx + dy
    for (;;) {
      this.set(x, y, color)
      if (x === ex && y === ey) return
      const e2 = 2 * err
      if (e2 >= dy) { err += dy; x += sx }
      if (e2 <= dx) { err += dx; y += sy }
    }
  }

  /** Desenha linhas de texto; cada caractere é uma cor da paleta, e '.' é transparente. */
  stamp(rows: readonly string[], x: number, y: number, palette: Readonly<Record<string, string>>, flip = false): void {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const color = palette[row[i] as string]
        if (!color) continue
        if (flip) this.set(this.w - 1 - (x + i), this.h - 1 - (y + j), color)
        else this.set(x + i, y + j, color)
      }
    })
  }

  /** Recorta os cantos em degraus, para a silhueta arredondada pixelada. */
  roundCorners(steps: readonly number[]): void {
    steps.forEach((cut, row) => {
      for (let i = 0; i < cut; i++) {
        for (const y of [row, this.h - 1 - row]) {
          this.set(i, y, null)
          this.set(this.w - 1 - i, y, null)
        }
      }
    })
  }
}

/** Teia geométrica: raios retos e anéis poligonais. Motivo central da identidade. */
export function drawWeb(
  g: PixelGrid, cx: number, cy: number, rings: readonly number[], spokes: number, color: string, squash = 1, reach = 1,
): void {
  const at = (r: number, k: number): [number, number] => {
    const a = (k / spokes) * Math.PI * 2 - Math.PI / 2
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * squash]
  }
  const outer = (rings.at(-1) ?? 0) * reach
  for (let k = 0; k < spokes; k++) {
    const [x, y] = at(outer, k)
    g.line(cx, cy, x, y, color)
    for (const r of rings) {
      const [x0, y0] = at(r, k)
      const [x1, y1] = at(r, k + 1)
      g.line(x0, y0, x1, y1, color)
    }
  }
}
