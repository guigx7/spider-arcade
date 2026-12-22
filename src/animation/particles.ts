import { isReduced, useSettings } from '../store/settingsStore.ts'

/**
 * Partículas quadradas em um canvas de tela cheia. O laço só roda enquanto há
 * algo vivo, e a quantidade tem teto, para não disputar quadro com as cartas.
 */
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; spin: number; gravity: number; glyph: number }

/** Confete em forma de naipe, 7×7: espadas, copas, ouros e paus em pixel. */
const SUIT_PIX = [
  ['...#...', '..###..', '.#####.', '#######', '#######', '...#...', '..###..'],
  ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
  ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
  ['..###..', '..###..', '##.#.##', '#######', '##.#.##', '...#...', '..###..'],
] as const
interface FloatText { x: number; y: number; text: string; color: string; life: number; max: number; size: number; rise: number }
interface Ring { x: number; y: number; life: number; max: number; from: number; to: number; color: string; turn: number }

const LIMIT = 420
let canvas: HTMLCanvasElement | null = null
let g: CanvasRenderingContext2D | null = null
let particles: Particle[] = []
let texts: FloatText[] = []
let rings: Ring[] = []
let frame = 0
let last = 0

export function attachParticles(element: HTMLCanvasElement): () => void {
  canvas = element
  g = element.getContext('2d')
  const resize = () => {
    const dpr = Math.min(2, devicePixelRatio || 1)
    element.width = innerWidth * dpr
    element.height = innerHeight * dpr
    g?.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  resize()
  addEventListener('resize', resize)
  return () => {
    removeEventListener('resize', resize)
    cancelAnimationFrame(frame)
    frame = 0
    particles = []
    texts = []
    rings = []
    canvas = g = null
  }
}

const wake = () => {
  if (frame || !canvas) return
  last = performance.now()
  frame = requestAnimationFrame(loop)
}

function loop(now: number): void {
  frame = 0
  if (!g || !canvas) return
  const dt = Math.min(40, now - last) / 1000
  last = now
  g.clearRect(0, 0, innerWidth, innerHeight)

  rings = rings.filter((r) => (r.life -= dt) > 0)
  for (const r of rings) drawRing(g, r)
  g.globalAlpha = 1

  particles = particles.filter((p) => (p.life -= dt) > 0)
  for (const p of particles) {
    p.vy += p.gravity * dt
    p.vx *= 1 - 1.6 * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    const k = p.life / p.max
    // Encolhe em degraus: aparência de sprite, não de vetor.
    const size = Math.max(2, Math.round((p.size * Math.min(1, k * 1.8)) / 2) * 2)
    const wide = Math.abs(Math.cos(p.spin * p.life)) * size
    g.globalAlpha = k < 0.25 ? k * 4 : 1
    g.fillStyle = p.color
    if (p.glyph >= 0) drawGlyph(g, p, k)
    else g.fillRect(Math.round(p.x - wide / 2), Math.round(p.y - size / 2), Math.max(2, Math.round(wide)), size)
  }

  texts = texts.filter((t) => (t.life -= dt) > 0)
  g.textAlign = 'center'
  for (const t of texts) {
    const k = 1 - t.life / t.max
    const pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.6 : k < 0.22 ? 1.2 - ((k - 0.12) / 0.1) * 0.2 : 1
    g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1
    g.font = `700 ${Math.round(t.size * pop)}px "Spidercade Pixel", "Pixelify Sans Variable", monospace`
    const y = t.y - (1 - (1 - k) ** 3) * t.rise
    g.lineWidth = Math.max(4, t.size / 6)
    g.strokeStyle = '#151329'
    g.lineJoin = 'round'
    g.strokeText(t.text, t.x, y)
    g.fillStyle = t.color
    g.fillText(t.text, t.x, y)
  }
  g.globalAlpha = 1
  if (particles.length > 0 || texts.length > 0 || rings.length > 0) frame = requestAnimationFrame(loop)
  else g.clearRect(0, 0, innerWidth, innerHeight)
}

/** Naipe em pixels inteiros; vira de lado como uma carta, encolhendo na largura. */
function drawGlyph(c: CanvasRenderingContext2D, p: Particle, k: number): void {
  const rows = SUIT_PIX[p.glyph] as readonly string[]
  const px = Math.max(1, Math.round((p.size / 7) * Math.min(1, k * 2.2)))
  const turn = Math.abs(Math.cos(p.spin * p.life))
  const cols = Math.max(1, Math.round(7 * turn))
  const x0 = Math.round(p.x - (cols * px) / 2), y0 = Math.round(p.y - (7 * px) / 2)
  for (let y = 0; y < 7; y++) for (let x = 0; x < cols; x++) {
    if ((rows[y] as string)[Math.floor((x * 7) / cols)] === '#') c.fillRect(x0 + x * px, y0 + y * px, px, px)
  }
}

/** Onda de choque em forma de teia: três anéis octogonais presos por raios. */
function drawRing(c: CanvasRenderingContext2D, r: Ring): void {
  const k = 1 - r.life / r.max
  const radius = r.from + (r.to - r.from) * (1 - (1 - k) ** 3)
  const at = (i: number, scale: number): [number, number] => {
    const a = (i / 8) * Math.PI * 2 + r.turn
    return [r.x + Math.cos(a) * radius * scale, r.y + Math.sin(a) * radius * scale]
  }
  c.globalAlpha = (1 - k) ** 1.2
  c.strokeStyle = r.color
  c.lineWidth = Math.max(1.5, 5 * (1 - k))
  c.beginPath()
  for (const scale of [1, 0.74, 0.5]) {
    for (let i = 0; i <= 8; i++) {
      const [x, y] = at(i, scale)
      if (i === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
  }
  for (let i = 0; i < 8; i++) {
    c.moveTo(...at(i, 0.38))
    c.lineTo(...at(i, 1.08))
  }
  c.stroke()
}

export function webRing(x: number, y: number, color: string, to = 170, life = 0.6): void {
  if (isReduced() || useSettings.getState().particles === 0) return
  if (rings.length >= 8) rings.shift()
  rings.push({ x, y, life, max: life, from: to * 0.12, to, color, turn: Math.PI / 8 })
  wake()
}

export interface Burst {
  readonly x: number
  readonly y: number
  readonly count: number
  readonly colors: readonly string[]
  readonly speed?: number
  readonly size?: number
  readonly life?: number
  readonly gravity?: number
  /** Direção central e abertura, em radianos. */
  readonly angle?: number
  readonly spread?: number
  /** Confete de naipes em vez de quadradinhos. */
  readonly suits?: boolean
}

export function burst({ x, y, count, colors, speed = 260, size = 8, life = 0.7, gravity = 520, angle = -Math.PI / 2, spread = Math.PI * 2, suits = false }: Burst): void {
  const amount = useSettings.getState().particles
  if (isReduced() || amount === 0) return
  const total = Math.min(Math.round(count * amount * 1.4), LIMIT - particles.length)
  for (let i = 0; i < total; i++) {
    const a = angle + (Math.random() - 0.5) * spread
    const v = speed * (0.35 + Math.random() * 0.8)
    const max = life * (0.6 + Math.random() * 0.7)
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max,
      size: size * (0.6 + Math.random() * 0.8), color: colors[i % colors.length] as string, spin: Math.random() * 12, gravity,
      glyph: suits ? i % 4 : -1,
    })
  }
  wake()
}

export function floatText(x: number, y: number, text: string, color: string, size = 26): void {
  const reduced = isReduced()
  // O texto inteiro cabe na tela, mesmo nascendo na primeira ou na última coluna.
  let half = 40
  if (g) {
    g.font = `700 ${Math.round(size * 1.2)}px "Spidercade Pixel", "Pixelify Sans Variable", monospace`
    half = Math.min(innerWidth / 2, g.measureText(text).width / 2 + 10)
  }
  texts.push({ x: Math.min(innerWidth - half, Math.max(half, x)), y, text, color, life: reduced ? 1 : 1.1, max: reduced ? 1 : 1.1, size, rise: reduced ? 0 : 54 })
  if (texts.length > 12) texts.shift()
  wake()
}

/** Ativas agora; usado só em testes de desempenho. */
export const liveParticles = (): number => particles.length
