import { useEffect, useRef } from 'react'
import { confetti, css, dice, displayFont, drawBits, fontReady, measure, mix, rasterText, run, stagePoint, themeColor } from '../../animation/pixelText'
import { isReduced, useSettings } from '../../store/settingsStore'
import { useStage, type TitleAct, type TitleTone } from '../../store/stageStore'

const FPS = 15
const TONE_VAR: Record<TitleTone, string> = { reward: '--reward', primary: '--primary', select: '--selected', danger: '--danger' }

/**
 * A palavra se monta bloco a bloco, como um sprite sendo desenhado: cada bloco
 * acende branco no quadro em que chega e assume a cor depois. Quando está
 * inteira, uma varredura de um quadro e confete quadrado; no fim, se desfaz
 * em blocos. Na derrota, sem confete e com uma falha de imagem em faixa.
 */
export function TitleSprite({ id, act }: { id: number; act: TitleAct }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const subRef = useRef<HTMLParagraphElement>(null)
  const tone = act.tone ?? 'reward'

  useEffect(() => {
    let alive = true
    let stop = () => {}
    const finish = () => { if (alive) useStage.getState().done(id) }
    const start = () => {
      const canvas = canvasRef.current, ctx = canvas?.getContext('2d')
      if (!alive) return
      if (!canvas || !ctx) { finish(); return }
      act.onStart?.()
      const W = window.innerWidth, H = window.innerHeight
      const max = act.big ? Math.min(104, W * 0.12) : Math.min(78, W * 0.1)
      const fs = Math.max(20, Math.min(max, (max * W * 0.88) / Math.max(1, measure(act.text, max))))
      // Cada bloco da palavra vira um quadrado de `s` px na tela.
      const s = Math.max(3, Math.round(fs / 21))
      const gw = Math.ceil(W / s), gh = Math.ceil(H / s)
      canvas.width = gw
      canvas.height = gh
      const base = themeColor(TONE_VAR[tone])
      const art = rasterText(act.text, Math.max(9, Math.round(fs / s)), base)
      const at = stagePoint()
      const ox = Math.round(at.x / s - art.w / 2), oy = Math.round(at.y / s - art.h / 2) - (act.sub ? 2 : 0)
      const frames = Math.round(((act.ms ?? (act.big ? 1700 : 1400)) / 1000) * FPS)
      // Letreiro curto se monta depressa; o grande, com calma.
      const build = frames < 20 ? 5 : 8, built = build + 2
      const rnd = dice()
      const cells = art.cells.map((c) => ({ ...c, at: 1 + Math.floor(((c.x / art.w) * 0.55 + rnd() * 0.45) * build), out: frames - 5 + Math.floor(rnd() * 5) }))
      const party = tone !== 'danger'
      const bits = party ? confetti(ox + art.w / 2, oy + art.h / 2, act.big ? 34 : 22, (gw / 46) * (act.big ? 1 : 0.75), [css(base), css(mix(base, [255, 255, 255], 0.62)), '#f4ecd6', css(themeColor('--primary'))], rnd) : []
      const sub = subRef.current
      if (sub) { sub.style.left = `${at.x}px`; sub.style.top = `${(oy + art.h + 1) * s}px` }

      let drawn = -1
      const draw = (f: number) => {
        drawn = f
        ctx.clearRect(0, 0, gw, gh)
        const glitch = tone === 'danger' && (f === 12 || f === 13)
        const band = oy + Math.floor(art.h * (f === 12 ? 0.3 : 0.6))
        for (const c of cells) {
          if (f < c.at || f >= c.out) continue
          const y = oy + c.y
          const shift = glitch && y >= band && y < band + 3 ? (f === 12 ? 2 : -2) : 0
          ctx.fillStyle = f === c.at && !c.ink ? '#ffffff' : c.color
          ctx.fillRect(ox + c.x + shift, y, 1, 1)
        }
        // Varredura de um quadro quando a palavra fecha.
        if (f === built && party) {
          ctx.globalCompositeOperation = 'source-atop'
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, oy + Math.floor(art.h * 0.3), gw, 2)
          ctx.globalCompositeOperation = 'source-over'
        }
        drawBits(ctx, bits, f - built + 1)
        if (sub) sub.dataset['on'] = f >= built && f < frames - 3 ? 'true' : 'false'
      }

      if (isReduced()) {
        draw(built + 3)
        const timer = window.setTimeout(finish, 900)
        stop = () => { clearTimeout(timer) }
        return
      }
      const { speed } = useSettings.getState()
      stop = run(FPS * 2, () => speed * (useStage.getState().hurry ? 1.8 : 1), (ms) => {
        const f = Math.floor((ms / 1000) * FPS)
        if (f >= frames) { finish(); return false }
        if (f !== drawn) draw(f)
        return true
      })
    }
    void fontReady().then(start)
    return () => { alive = false; stop() }
  }, [act, id, tone])

  return (
    <div className="stage-act" data-tone={tone} aria-hidden="true" style={{ fontFamily: displayFont() }}>
      <canvas ref={canvasRef} className="stage-sprite" />
      {act.sub && <p ref={subRef} className="stage-label" data-on="false">{act.sub}</p>}
    </div>
  )
}
