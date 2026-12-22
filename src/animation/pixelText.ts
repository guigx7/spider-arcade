import { ICONS, type IconName } from '../art/icons.ts'

/** Palavras e ícones feitos de blocos: a mesma escrita em pixel nos letreiros e na conta. */
export type Rgb = readonly [number, number, number]
export interface Cell { readonly x: number; readonly y: number; readonly color: string; readonly ink: boolean }
export interface Raster { readonly w: number; readonly h: number; readonly cells: readonly Cell[] }
export interface Bit { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number; readonly color: string; readonly life: number }

export const INK: Rgb = [25, 19, 41]
export const css = ([r, g, b]: Rgb): string => `rgb(${r} ${g} ${b})`
export const mix = (a: Rgb, b: Rgb, k: number): Rgb => [0, 1, 2].map((i) => Math.round((a[i] as number) + ((b[i] as number) - (a[i] as number)) * k)) as unknown as Rgb

/** Lê uma cor do tema como RGB, desenhando-a num pixel. */
export function themeColor(name: string): Rgb {
  const probe = document.createElement('canvas').getContext('2d')
  if (!probe) return [243, 195, 113]
  probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#f3c371'
  probe.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0] = probe.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

export const displayFont = (): string => getComputedStyle(document.documentElement).getPropertyValue('--display').trim() || 'monospace'
/** A fonte em pixel precisa estar pronta antes de virar blocos. */
export const fontReady = (): Promise<unknown> => document.fonts.load(`40px ${displayFont()}`).catch(() => null)

/** Sorteio com semente fixa: a mesma cena se monta sempre igual. */
export function dice(seed = 7): () => number {
  let s = seed
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }
}

/** Pinta uma máscara com luz em cima, sombra embaixo, contorno de um bloco e degrau de dois. */
function paint(solid: (x: number, y: number) => boolean, w: number, h: number, base: Rgb): Cell[] {
  const light = css(mix(base, [255, 255, 255], 0.62)), mid = css(base), deep = css(mix(base, INK, 0.45)), ink = css(INK)
  const cells: Cell[] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (solid(x, y)) {
      cells.push({ x, y, color: !solid(x, y - 1) ? light : !solid(x, y + 1) ? deep : mid, ink: false })
      continue
    }
    let near = solid(x, y - 2) || solid(x - 1, y - 2)
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (solid(x + dx, y + dy)) { near = true; break }
    if (near) cells.push({ x, y, color: ink, ink: true })
  }
  return cells
}

/** Largura do texto em px, no tamanho pedido. */
export function measure(text: string, size: number): number {
  const c = document.createElement('canvas').getContext('2d')
  if (!c) return 0
  c.font = `${size}px ${displayFont()}`
  return c.measureText(text).width
}

/** O texto com `size` blocos de altura de fonte. */
export function rasterText(text: string, size: number, base: Rgb): Raster {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!c) return { w: 0, h: 0, cells: [] }
  const font = `${size}px ${displayFont()}`
  c.font = font
  const w = Math.ceil(c.measureText(text).width) + 6, h = Math.ceil(size * 1.3) + 5
  c.canvas.width = w
  c.canvas.height = h
  c.font = font
  c.textBaseline = 'middle'
  c.fillText(text, 3, h / 2 - 1)
  const alpha = c.getImageData(0, 0, w, h).data
  return { w, h, cells: paint((x, y) => x >= 0 && y >= 0 && x < w && y < h && (alpha[(y * w + x) * 4 + 3] ?? 0) > 110, w, h, base) }
}

/** Um ícone da casa, 12×12, com o mesmo contorno das letras. */
export function rasterIcon(name: IconName, base: Rgb): Raster {
  const rows: readonly string[] = ICONS[name]
  return { w: 15, h: 16, cells: paint((x, y) => { const ch = rows[y - 1]?.[x - 1]; return ch === '#' || ch === '+' }, 15, 16, base) }
}

/** Confete quadrado saindo de um ponto. */
export function confetti(x: number, y: number, n: number, power: number, colors: readonly string[], rnd: () => number): Bit[] {
  return Array.from({ length: n }, (_, i) => {
    const a = rnd() * Math.PI * 2, v = power * (0.5 + rnd() * 0.8)
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.45, color: colors[i % colors.length] as string, life: 7 + Math.floor(rnd() * 5) }
  })
}
/** Desenha o confete no quadro `k` da vida dele, a 15 quadros por segundo. */
export function drawBits(ctx: CanvasRenderingContext2D, bits: readonly Bit[], k: number): void {
  for (const b of bits) {
    if (k < 0 || k > b.life) continue
    ctx.fillStyle = b.color
    const size = k > b.life - 2 ? 1 : 2
    ctx.fillRect(Math.round(b.x + b.vx * k), Math.round(b.y + b.vy * k + 0.45 * k * k), size, size)
  }
}

/** Onde o palco escreve: o meio da mesa, um pouco acima do centro. */
export function stagePoint(): { x: number; y: number } {
  const r = document.querySelector('.board')?.getBoundingClientRect()
  return r ? { x: r.left + r.width / 2, y: r.top + r.height * 0.46 } : { x: innerWidth / 2, y: innerHeight * 0.48 }
}

/** Laço de quadros fixos, com o ritmo do jogo e a pressa do palco. */
export function run(fps: number, rate: () => number, frame: (ms: number) => boolean): () => void {
  let timer = 0
  let ms = 0
  let last = performance.now()
  const tick = () => {
    const now = performance.now()
    // Uma aba que voltou do fundo não salta a cena inteira.
    ms += Math.min(120, now - last) * rate()
    last = now
    if (frame(ms)) timer = window.setTimeout(tick, 1000 / fps)
  }
  if (frame(0)) timer = window.setTimeout(tick, 1000 / fps)
  return () => { clearTimeout(timer) }
}
