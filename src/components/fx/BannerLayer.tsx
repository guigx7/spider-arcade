import { useEffect, useRef } from 'react'
import { BANNER_MS, useBanner, type Banner, type BannerTone } from '../../store/bannerStore'
import { isReduced } from '../../store/settingsStore'

export function BannerLayer() {
  const shown = useBanner((s) => s.shown)
  return shown ? <BannerSprite key={shown.id} banner={shown} /> : null
}

const FPS = 15
const FRAMES = Math.round((BANNER_MS / 1000) * FPS)
/** Quadro em que a palavra está inteira: o que aparece parado com movimento reduzido. */
const BUILT = 10
const INK: Rgb = [25, 19, 41]
const TONE_VAR: Record<BannerTone, string> = { reward: '--reward', primary: '--primary', select: '--selected', danger: '--danger' }

type Rgb = readonly [number, number, number]
interface Cell { readonly x: number; readonly y: number; readonly color: string; readonly at: number; readonly out: number }
interface Bit { x: number; y: number; vx: number; vy: number; readonly color: string; readonly life: number }

const css = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [0, 1, 2].map((i) => Math.round((a[i] as number) + ((b[i] as number) - (a[i] as number)) * k)) as unknown as Rgb

/** Lê uma cor do tema como RGB, desenhando-a num pixel. */
function themeColor(name: string): Rgb {
  const probe = document.createElement('canvas').getContext('2d')
  if (!probe) return [243, 195, 113]
  probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#f3c371'
  probe.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0] = probe.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

/**
 * A palavra se monta bloco a bloco, como um sprite sendo desenhado: cada bloco
 * acende branco no quadro em que chega e assume a cor depois. Quando está
 * inteira, uma varredura de um quadro e confete quadrado; no fim, se desfaz
 * em blocos. Na derrota, sem confete e com uma falha de imagem em faixa.
 * Só enfeite: o anúncio para leitores de tela é outro.
 */
function BannerSprite({ banner }: { banner: Banner }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const subRef = useRef<HTMLParagraphElement>(null)
  const clear = useBanner((s) => s.clear)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let timer = 0
    let alive = true
    const family = getComputedStyle(document.documentElement).getPropertyValue('--display').trim() || 'monospace'
    const finish = () => { if (alive) clear(banner.id) }

    const start = () => {
      if (!alive) return
      const W = window.innerWidth, H = window.innerHeight
      const max = banner.big ? Math.min(104, W * 0.12) : Math.min(68, W * 0.085)
      ctx.font = `${max}px ${family}`
      const wide = ctx.measureText(banner.text).width
      const fs = Math.max(20, Math.min(max, (max * W * 0.88) / Math.max(1, wide)))
      // Cada bloco da palavra vira um quadrado de `s` px na tela.
      const s = Math.max(3, Math.round(fs / 21))
      const low = Math.max(9, Math.round(fs / s))
      const gw = Math.ceil(W / s), gh = Math.ceil(H / s)
      canvas.width = gw
      canvas.height = gh

      const off = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      if (!off) { finish(); return }
      off.font = `${low}px ${family}`
      const lw = Math.ceil(off.measureText(banner.text).width) + 6, lh = Math.ceil(low * 1.3) + 5
      off.canvas.width = lw
      off.canvas.height = lh
      off.font = `${low}px ${family}`
      off.textBaseline = 'middle'
      off.fillText(banner.text, 3, lh / 2 - 1)
      const alpha = off.getImageData(0, 0, lw, lh).data
      const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < lw && y < lh && (alpha[(y * lw + x) * 4 + 3] ?? 0) > 110

      const base = themeColor(TONE_VAR[banner.tone])
      const light = css(mix(base, [255, 255, 255], 0.62)), mid = css(base), deep = css(mix(base, INK, 0.45)), ink = css(INK)
      let seed = 7
      const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
      const ox = Math.floor((gw - lw) / 2), oy = Math.floor((gh - lh) / 2) - (banner.sub ? 2 : 0)
      const cells: Cell[] = []
      for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
        let color: string | null = null
        if (solid(x, y)) color = !solid(x, y - 1) ? light : !solid(x, y + 1) ? deep : mid
        else {
          let near = false
          for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (solid(x + dx, y + dy)) { near = true; break }
          // Contorno de um bloco e sombra sólida de dois blocos para baixo.
          if (near || solid(x, y - 2) || solid(x - 1, y - 2)) color = ink
        }
        if (color) cells.push({ x: ox + x, y: oy + y, color, at: 1 + Math.floor(((x / lw) * 0.55 + rnd() * 0.45) * 8), out: FRAMES - 5 + Math.floor(rnd() * 5) })
      }

      const party = banner.big && banner.tone !== 'danger'
      const bits: Bit[] = party ? Array.from({ length: 26 }, (_, i) => {
        const a = rnd() * Math.PI * 2, v = (gw / 46) * (0.5 + rnd() * 0.8)
        return { x: gw / 2, y: oy + lh / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, color: [mid, light, '#f4ecd6', css(themeColor('--primary'))][i % 4] as string, life: 7 + Math.floor(rnd() * 4) }
      }) : []

      const sub = subRef.current
      if (sub) sub.style.top = `${(oy + lh + 1) * s}px`

      const draw = (f: number) => {
        ctx.clearRect(0, 0, gw, gh)
        const glitch = banner.tone === 'danger' && (f === 12 || f === 13)
        const band = oy + Math.floor(lh * (f === 12 ? 0.3 : 0.6))
        for (const c of cells) {
          if (f < c.at || f >= c.out) continue
          const shift = glitch && c.y >= band && c.y < band + 3 ? (f === 12 ? 2 : -2) : 0
          ctx.fillStyle = f === c.at && c.color !== ink ? '#ffffff' : c.color
          ctx.fillRect(c.x + shift, c.y, 1, 1)
        }
        // Varredura de um quadro quando a palavra fecha.
        if (f === BUILT && banner.tone !== 'danger') {
          ctx.globalCompositeOperation = 'source-atop'
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, oy + Math.floor(lh * 0.3), gw, 2)
          ctx.globalCompositeOperation = 'source-over'
        }
        const k = f - (BUILT - 1)
        for (const b of bits) {
          if (k < 0 || k > b.life) continue
          ctx.fillStyle = b.color
          const size = k > b.life - 2 ? 1 : 2
          ctx.fillRect(Math.round(b.x + b.vx * k), Math.round(b.y + b.vy * k + 0.45 * k * k), size, size)
        }
        if (sub) sub.dataset['on'] = f >= BUILT && f < FRAMES - 3 ? 'true' : 'false'
      }

      if (isReduced()) {
        draw(BUILT + 2)
        timer = window.setTimeout(finish, 900)
        return
      }
      let f = 0
      const tick = () => {
        if (!alive) return
        if (f >= FRAMES) { finish(); return }
        draw(f++)
        timer = window.setTimeout(tick, 1000 / FPS)
      }
      tick()
    }

    // A fonte em pixel precisa estar pronta antes de virar blocos.
    void document.fonts.load(`40px ${family}`).then(start, start)
    return () => { alive = false; window.clearTimeout(timer) }
  }, [banner, clear])

  return (
    <div className="banner" data-tone={banner.tone} aria-hidden="true">
      <canvas ref={canvasRef} className="banner-sprite" />
      {banner.sub && <p ref={subRef} className="banner-sub" data-on="false">{banner.sub}</p>}
    </div>
  )
}
