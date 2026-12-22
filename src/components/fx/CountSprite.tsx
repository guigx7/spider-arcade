import { useEffect, useRef, useState } from 'react'
import { kick } from '../../animation/energy'
import { jolt } from '../../animation/layout'
import { burst } from '../../animation/particles'
import { confetti, css, dice, drawBits, fontReady, measure, mix, rasterIcon, rasterText, run, stagePoint, themeColor, type Bit, type Raster, type Rgb } from '../../animation/pixelText'
import type { IconName } from '../../art/icons'
import { ARTIFACTS } from '../../modes/arcade/artifacts'
import { entryText, sourceName } from '../../modes/arcade/labels'
import type { ArtifactId, ScoreEntry } from '../../modes/arcade/types'
import { play } from '../../services/audio'
import { isReduced, useSettings } from '../../store/settingsStore'
import { COUNT, countLength, countStep, useStage, type TallyEvent } from '../../store/stageStore'
import { formatNumber } from '../../utils/format'
import { ARTIFACT_ICONS } from '../game/artifactIcons'

const SUIT_NAME = { spades: 'espadas', hearts: 'copas', diamonds: 'ouros', clubs: 'paus' } as const
const CREAM: Rgb = [244, 236, 214]
const GREY: Rgb = [122, 116, 148]

const iconOf = (e: ScoreEntry): IconName =>
  e.source in ARTIFACTS ? ARTIFACT_ICONS[e.source as ArtifactId]
    : e.op === 'coins' ? 'coin' : e.source.startsWith('boss:') || e.source === 'curse' ? 'skull' : 'gem'

/** Quanto vale a sequência depois de `n` parcelas; a última bate com o total da regra. */
function valueAfter(base: number, entries: readonly ScoreEntry[], n: number, total: number): number {
  if (n >= entries.length) return total
  let flat = base, add = 1, final = 1
  for (const e of entries.slice(0, n)) {
    if (e.blocked) continue
    if (e.op === 'flat') flat += e.value
    else if (e.op === 'add') add += e.value
    else if (e.op === 'final' || e.op === 'boss') final *= e.value
  }
  return Math.floor(Math.max(0, flat * add * final) + 1e-9)
}

const centerOf = (selector: string) => {
  const r = document.querySelector(selector)?.getBoundingClientRect()
  return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null
}

/**
 * A conta de uma sequência é um número só, escrito em blocos no meio da mesa.
 * Cada artefato salta da fileira, bate nele e o faz crescer; os anulados pelo
 * chefe batem e caem. No fim o número acende em ouro e se desfaz: bloco por
 * bloco, ele voa até o placar, que só então soma.
 */
export function CountSprite({ id, event }: { id: number; event: TallyEvent }) {
  const { base, entries, total, kind } = event.breakdown
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const labelRef = useRef<HTMLParagraphElement>(null)
  const [step, setStep] = useState(0)

  useEffect(() => {
    let alive = true
    let stop = () => {}
    let released = false
    const release = () => { if (!released) { released = true; useStage.getState().release(total) } }
    const finish = () => { if (alive) { release(); useStage.getState().done(id) } }

    const start = () => {
      const canvas = canvasRef.current, ctx = canvas?.getContext('2d')
      if (!alive) return
      if (!canvas || !ctx) { finish(); return }
      const W = window.innerWidth, H = window.innerHeight
      const fs = Math.min(124, W * 0.2, (W * 0.8 * 100) / Math.max(1, measure(formatNumber(total), 100)))
      const s = Math.max(3, Math.round(fs / 21))
      const size = Math.round(fs / s)
      const gw = Math.ceil(W / s), gh = Math.ceil(H / s)
      canvas.width = gw
      canvas.height = gh
      const at = stagePoint()
      const cx = Math.round(at.x / s), cy = Math.round(at.y / s)
      const gold = themeColor('--reward'), blue = themeColor('--selected'), red = themeColor('--danger')
      const n = entries.length, each = countStep(n)
      const values = Array.from({ length: n + 1 }, (_, i) => valueAfter(base, entries, i, total))
      const art: Raster[] = values.map((v) => rasterText(formatNumber(v), size, CREAM))
      const final = rasterText(formatNumber(total), Math.round(size * 1.18), gold)
      const icons = entries.map((e) => rasterIcon(iconOf(e), e.blocked ? GREY : e.op === 'flat' ? blue : e.op === 'coins' ? gold : red))
      const label = labelRef.current
      if (label) { label.style.left = `${at.x}px`; label.style.top = `${(cy + Math.ceil(final.h / 2) + 2) * s}px`; label.dataset['on'] = 'true' }

      const origin = (a: Raster) => ({ x: cx - Math.round(a.w / 2), y: cy - Math.round(a.h / 2) })
      const put = (a: Raster, dy = 0, flash = false) => {
        const o = origin(a)
        for (const c of a.cells) { ctx.fillStyle = flash && !c.ink ? '#ffffff' : c.color; ctx.fillRect(o.x + c.x, o.y + c.y + dy, 1, 1) }
      }

      if (isReduced()) {
        put(final)
        setStep(n + 1)
        release()
        const timer = window.setTimeout(finish, 1100)
        stop = () => { clearTimeout(timer) }
        return
      }

      const rnd = dice(11)
      const first = art[0] as Raster
      const born = first.cells.map((c) => ((c.x / first.w) * 0.55 + rnd() * 0.45) * (COUNT.build - 150))
      const flight = final.cells.map((c) => (1 - c.x / final.w) * 0.25 + rnd() * 0.25)
      const sparks: { at: number; bits: Bit[] }[] = []
      const from = entries.map((e) => {
        const p = centerOf(`.artifact-row [data-artifact="${e.source}"]`)
        return p ? { x: p.x / s, y: p.y / s } : { x: cx, y: cy + 34 }
      })
      const shine = [css(mix(gold, [255, 255, 255], 0.5)), css(gold), '#fff6dc']
      const tTotal = COUNT.build + n * each, tFly = tTotal + COUNT.total, tEnd = countLength(n)
      let seen = -1
      let lit = false
      let target = { x: gw * 0.7, y: 6 }
      let landed = false
      play('combo', 2)

      /** Cada batida, uma vez só. */
      const hit = (i: number, ms: number) => {
        seen = i
        const e = entries[i] as ScoreEntry
        setStep(i + 1)
        const tint = e.blocked ? GREY : e.op === 'flat' ? blue : e.op === 'coins' ? gold : red
        play(e.blocked ? 'lose' : 'gain', 4 + i * 2)
        if (e.blocked) return
        kick(0.5)
        const top = cy - Math.round((art[i + 1] as Raster).h / 2) + 2
        sparks.push({ at: ms, bits: confetti(cx, top, 14, gw / 90, [css(tint), css(mix(tint, [255, 255, 255], 0.6)), '#fff6dc'], rnd) })
      }

      const { speed } = useSettings.getState()
      stop = run(30, () => speed * (useStage.getState().hurry ? 1.8 : 1), (ms) => {
        if (ms >= tEnd) { finish(); return false }
        ctx.clearRect(0, 0, gw, gh)
        if (ms < COUNT.build) {
          const o = origin(first)
          first.cells.forEach((c, i) => {
            const age = ms - (born[i] as number)
            if (age < 0) return
            ctx.fillStyle = age < 60 && !c.ink ? '#ffffff' : c.color
            ctx.fillRect(o.x + c.x, o.y + c.y, 1, 1)
          })
        } else if (ms < tTotal) {
          const i = Math.min(n - 1, Math.floor((ms - COUNT.build) / each))
          const k = (ms - COUNT.build - i * each) / each
          const after = k - 0.42
          if (after >= 0 && seen < i) hit(i, ms)
          const e = entries[i] as ScoreEntry
          // O número leva a batida: afunda, salta e assenta.
          const dy = after < 0 || e.blocked ? 0 : after < 0.09 ? 2 : after < 0.2 ? -2 : after < 0.3 ? -1 : 0
          put(art[after >= 0 ? i + 1 : i] as Raster, dy, after >= 0 && after < 0.09 && !e.blocked)
          // O ícone salta em arco da fileira até o alto do número.
          const icon = icons[i] as Raster, p = from[i] as { x: number; y: number }
          const goal = { x: cx, y: cy - Math.round((art[i] as Raster).h / 2) - 4 }
          let x = 0, y = 0, show = true
          if (after < 0) {
            const q = k / 0.42, t = q * q * (3 - 2 * q)
            x = p.x + (goal.x - p.x) * t
            y = p.y + (goal.y - p.y) * t - Math.sin(q * Math.PI) * 6
          } else if (e.blocked) {
            const f = after * each / 60
            x = goal.x + f * 3
            y = goal.y - f * 3 + f * f * 0.9
          } else show = after < 0.06
          if (show) for (const c of icon.cells) { ctx.fillStyle = c.color; ctx.fillRect(Math.round(x - icon.w / 2) + c.x, Math.round(y - icon.h / 2) + c.y, 1, 1) }
        } else if (ms < tFly) {
          if (!lit) {
            lit = true
            setStep(n + 1)
            kick(3)
            play('milestone', Math.min(12, 2 + n * 2))
            jolt()
            sparks.push({ at: ms, bits: confetti(cx, cy, 40, gw / 44, [...shine, css(red), css(blue)], rnd) })
          }
          const k = ms - tTotal
          put(final, k < 70 ? 2 : k < 150 ? -3 : k < 220 ? -1 : 0, k < 70)
          // Um brilho inclinado atravessa o número aceso.
          const sweep = (k - 220) / 260
          if (sweep > 0 && sweep < 1) {
            const o = origin(final), band = sweep * (final.w + final.h) - final.h * 0.5
            ctx.fillStyle = '#ffffff'
            for (const c of final.cells) if (!c.ink && Math.abs(c.x + c.y * 0.6 - band) < 2.2) ctx.fillRect(o.x + c.x, o.y + c.y, 1, 1)
          }
        } else {
          if (label) label.dataset['on'] = 'false'
          const p = centerOf('.meter-score')
          if (p) target = { x: p.x / s, y: p.y / s }
          const o = origin(final), q = (ms - tFly) / COUNT.fly
          let arrived = 0
          final.cells.forEach((c, i) => {
            const t = Math.max(0, Math.min(1, (q - (flight[i] as number)) / 0.5))
            if (t >= 1) { arrived++; return }
            const e = t * t * t
            const x = o.x + c.x + (target.x + (c.x - final.w / 2) * 0.12 - o.x - c.x) * e + Math.sin(t * Math.PI) * ((i % 7) - 3)
            const y = o.y + c.y + (target.y - o.y - c.y) * e + Math.sin(t * Math.PI) * 5
            if (c.ink && t > 0.05) return
            ctx.fillStyle = t > 0.05 && i % 3 === 0 ? '#fff6dc' : c.color
            ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
          })
          if (!landed && arrived > final.cells.length * 0.12) {
            landed = true
            release()
            play('reward')
            const px = { x: target.x * s, y: target.y * s }
            burst({ ...px, count: 26, colors: shine, speed: 240, size: 7, life: 0.6, gravity: 300 })
            document.querySelector('.meter-score')?.animate(
              [{ transform: 'scale(1)' }, { transform: 'scale(1.14)', borderColor: css(gold) }, { transform: 'scale(0.98)' }, { transform: 'scale(1)' }],
              { duration: 420, easing: 'steps(7)' },
            )
          }
        }
        for (const spark of sparks) drawBits(ctx, spark.bits, ((ms - spark.at) / 1000) * 15)
        return true
      })
    }
    void fontReady().then(start)
    return () => { alive = false; stop() }
  }, [id, base, entries, total])

  const active = step > 0 && step <= entries.length ? entries[step - 1] : undefined
  return (
    <div className="stage-act" aria-hidden="true">
      <canvas ref={canvasRef} className="stage-sprite" />
      <p ref={labelRef} className="stage-label" data-on="false" data-op={active?.op} data-blocked={active?.blocked || undefined}>
        {active
          ? <>{sourceName(active.source)}<b key={step}>{active.blocked ? 'anulado' : entryText(active)}</b></>
          : kind === 'sequence' ? `Sequência de ${SUIT_NAME[event.suit]}` : 'Pontos'}
      </p>
    </div>
  )
}
