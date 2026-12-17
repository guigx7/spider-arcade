import { useEffect, useRef } from 'react'
import { CARD_H, CARD_W } from '../../art/cardArt'
import { faceUrl } from '../../art/sprites'
import { RANKS, SUITS_BY_COUNT } from '../../game/constants'
import { isReduced, useSettings } from '../../store/settingsStore'

const TOTAL = 52
const LAUNCH = 0.13
const GRAVITY = 1500

interface Flyer { image: HTMLImageElement; x: number; y: number; vx: number; vy: number }

/**
 * Comemoração da vitória: o baralho salta do alto e quica, deixando rastro.
 * O rastro é só não limpar o canvas, então o custo é de poucas imagens por quadro.
 */
export function CardCascade() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const g = canvas?.getContext('2d')
    if (!canvas || !g || isReduced()) return
    const w = (canvas.width = innerWidth)
    const h = (canvas.height = innerHeight)
    const cardW = w < 640 ? CARD_W : CARD_W * 2
    const cardH = (cardW * CARD_H) / CARD_W
    g.imageSmoothingEnabled = false
    const { deck } = useSettings.getState()
    const images = [...RANKS].reverse().flatMap((rank) => SUITS_BY_COUNT[4].map((suit) => {
      const image = new Image()
      image.src = faceUrl(suit, rank, w < 640, deck)
      return image
    }))
    let flyers: Flyer[] = []
    let launched = 0
    let clock = 0
    let last = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const dt = Math.min(33, now - last) / 1000
      last = now
      clock += dt
      while (launched < TOTAL && clock > launched * LAUNCH) {
        const image = images[launched]
        const side = launched % 2 === 0 ? 1 : -1
        if (image) flyers.push({ image, x: w * (0.5 - side * (0.18 + Math.random() * 0.24)) - cardW / 2, y: -cardH, vx: side * (90 + Math.random() * 260), vy: Math.random() * 120 })
        launched++
      }
      for (const f of flyers) {
        f.vy += GRAVITY * dt
        f.x += f.vx * dt
        f.y += f.vy * dt
        if (f.y > h - cardH && f.vy > 0) {
          f.y = h - cardH
          f.vy *= -0.78
        }
        g.drawImage(f.image, Math.round(f.x), Math.round(f.y), cardW, cardH)
      }
      flyers = flyers.filter((f) => f.x > -cardW && f.x < w)
      if (launched < TOTAL || flyers.length > 0) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(frame) }
  }, [])
  return <canvas ref={ref} className="cascade" aria-hidden="true" />
}
