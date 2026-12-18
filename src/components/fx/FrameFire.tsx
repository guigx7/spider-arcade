import { useEffect, useRef } from 'react'
import { isReduced } from '../../store/settingsStore'

/**
 * Fogo em pixel art na moldura do tabuleiro, aceso pelo calor do combo (Arcade)
 * ou do ritmo (Clássico). Cada lado tem línguas em forma de ponta, com faixas de
 * cor limpas e contorno escuro, animadas em degraus a 10 quadros por segundo.
 */
const PX = 3
const MARGIN = 72
const LEVELS = [
  null,
  { top: 8, side: 4, bottom: 1, gap: 14, core: false },
  { top: 13, side: 6, bottom: 2, gap: 12, core: false },
  { top: 21, side: 9, bottom: 3, gap: 10, core: true },
] as const
/* Contorno, vermelho, laranja, ouro, miolo e ponta branca. */
const COLORS: readonly (readonly [number, number, number] | null)[] = [
  null, [42, 14, 34], [176, 40, 52], [236, 102, 50], [255, 170, 60], [255, 226, 140], [255, 247, 222],
]

interface Tongue { readonly phase: number; readonly speed: number; readonly size: number }
const TONGUES: readonly Tongue[] = Array.from({ length: 400 }, () => ({ phase: Math.random() * 6.28, speed: 0.5 + Math.random() * 0.9, size: 0.55 + Math.random() * 0.45 }))

const heatNow = (): number => Number(document.documentElement.dataset['heat'] ?? 0)

export function FrameFire() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    const board = document.querySelector<HTMLElement>('.board')
    const host = canvas?.parentElement
    if (!canvas || !ctx || !board || !host) return
    let W = 0, H = 0, grid = new Uint8Array(0), image = ctx.createImageData(1, 1)
    let frame = { x0: 0, y0: 0, x1: 0, y1: 0 }
    let tick = 0, last = 0, raf = 0, shown = -1
    let sparks: { x: number; y: number; life: number }[] = []

    const measure = () => {
      const b = board.getBoundingClientRect(), h = host.getBoundingClientRect()
      const left = b.left - h.left - MARGIN, top = b.top - h.top - MARGIN
      Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${Math.ceil((b.width + MARGIN * 2) / PX) * PX}px`, height: `${Math.ceil((b.height + MARGIN * 2) / PX) * PX}px` })
      W = Math.ceil((b.width + MARGIN * 2) / PX)
      H = Math.ceil((b.height + MARGIN * 2) / PX)
      canvas.width = W
      canvas.height = H
      grid = new Uint8Array(W * H)
      image = ctx.createImageData(W, H)
      const m = Math.round(MARGIN / PX)
      frame = { x0: m, y0: m, x1: m + Math.round(b.width / PX) - 1, y1: m + Math.round(b.height / PX) - 1 }
      shown = -1
    }

    const put = (x: number, y: number, v: number) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return
      const { x0, y0, x1, y1 } = frame
      // Dentro da mesa só a borda arde; o pano fica limpo.
      if (x > x0 + 1 && x < x1 - 1 && y > y0 + 1 && y < y1 - 1) return
      const i = y * W + x
      if (v > (grid[i] ?? 0)) grid[i] = v
    }
    /* Altura da chama num ponto do lado: a maior das línguas vizinhas, cada uma em ponta. */
    const flameAt = (s: number, max: number, gap: number, seed: number) => {
      let h = 0
      const k = Math.floor(s / gap)
      for (let n = k - 1; n <= k + 1; n++) {
        const t = TONGUES[(((n + seed) % 400) + 400) % 400] as Tongue
        const center = n * gap + gap / 2 + Math.round(Math.sin(tick * 0.35 + t.phase))
        const pulse = 0.7 + 0.3 * Math.sin(tick * t.speed * 0.5 + t.phase)
        const height = Math.max(1, Math.round(max * t.size * pulse))
        const half = gap * 1.05
        const dist = Math.abs(s - center)
        if (dist < half) h = Math.max(h, Math.round(height * (1 - dist / half) ** 1.15))
      }
      return h
    }
    const band = (d: number, h: number, core: boolean) => {
      const r = d / Math.max(1, h)
      return r < 0.25 ? (core ? 6 : 5) : r < 0.5 ? 4 : r < 0.78 ? 3 : 2
    }

    const step = (level: number) => {
      tick++
      grid.fill(0)
      const L = LEVELS[level]
      if (!L) { sparks = []; return }
      const { x0, y0, x1, y1 } = frame
      // A própria moldura vira brasa.
      for (let x = x0; x <= x1; x++) { put(x, y0, 5); put(x, y0 + 1, 4); put(x, y1, 4); put(x, y1 - 1, 3) }
      for (let y = y0; y <= y1; y++) { put(x0, y, 4); put(x0 + 1, y, 3); put(x1, y, 4); put(x1 - 1, y, 3) }
      // Topo: as labaredas grandes.
      for (let x = x0 - 2; x <= x1 + 2; x++) {
        const h = flameAt(x - x0, L.top, L.gap, 0)
        for (let d = 0; d < h; d++) put(x, y0 - 1 - d, band(d, h, L.core))
        if (h > 0) put(x, y0 - 1 - h, 1)
      }
      // Laterais: línguas curtas que saem para fora e puxam para cima.
      for (let y = y0; y <= y1; y++) {
        const s = y1 - y
        const hl = flameAt(s, L.side, L.gap, 101), hr = flameAt(s, L.side, L.gap, 211)
        for (let d = 0; d < hl; d++) put(x0 - 1 - d, y - Math.floor(d * 0.7), band(d, hl, false))
        if (hl > 0) put(x0 - 1 - hl, y - Math.floor(hl * 0.7), 1)
        for (let d = 0; d < hr; d++) put(x1 + 1 + d, y - Math.floor(d * 0.7), band(d, hr, false))
        if (hr > 0) put(x1 + 1 + hr, y - Math.floor(hr * 0.7), 1)
      }
      // Base: só brasa rente à moldura.
      for (let x = x0; x <= x1; x++) {
        const h = Math.min(L.bottom, flameAt(x - x0, L.bottom + 1, L.gap, 307))
        for (let d = 0; d < h; d++) put(x, y1 + 1 + d, d === 0 ? 3 : 2)
      }
      // Faíscas: um bloco solto que sobe da ponta das labaredas.
      if (Math.random() < 0.15 + level * 0.12) sparks.push({ x: x0 + Math.floor(Math.random() * (x1 - x0)), y: y0 - 2 - Math.floor(Math.random() * L.top), life: 6 + Math.floor(Math.random() * 8) })
      sparks = sparks.filter((p) => { p.y -= 1; if (tick % 2) p.x += Math.round(Math.random() * 2 - 1); return --p.life > 0 })
      for (const p of sparks) put(p.x, p.y, p.life > 6 ? 5 : p.life > 3 ? 4 : 3)
    }

    const draw = () => {
      const d = image.data
      for (let i = 0; i < grid.length; i++) {
        const c = COLORS[grid[i] ?? 0], o = i * 4
        if (!c) { d[o + 3] = 0; continue }
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255
      }
      ctx.putImageData(image, 0, 0)
    }

    const loop = (t: number) => {
      raf = requestAnimationFrame(loop)
      const level = Math.max(0, Math.min(3, heatNow()))
      const still = isReduced()
      // Apagado ou com movimento reduzido, só redesenha quando o nível muda.
      if ((level === 0 || still) && level === shown) return
      if (t - last < 100 && level === shown) return
      last = t
      shown = level
      step(level)
      draw()
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(board)
    observer.observe(host)
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [])
  return <canvas ref={ref} className="frame-fire" aria-hidden="true" />
}
