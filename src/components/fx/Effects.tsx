import { useEffect, useRef, useState } from 'react'
import { attachParticles } from '../../animation/particles'
import { backUrl } from '../../art/sprites'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'

export function ParticleLayer() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => (ref.current ? attachParticles(ref.current) : undefined), [])
  return <canvas ref={ref} className="particles" aria-hidden="true" />
}

function grainTile(): string {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const g = canvas.getContext('2d')
  if (!g) return 'none'
  const image = g.createImageData(128, 128)
  for (let i = 0; i < image.data.length; i += 4) {
    const v = Math.random() * 255
    image.data[i] = image.data[i + 1] = image.data[i + 2] = v
    image.data[i + 3] = 255
  }
  g.putImageData(image, 0, 0)
  return `url(${canvas.toDataURL()})`
}

/** Monitor CRT. Linhas passam por cima de tudo em até 10%; vinheta e grão ficam atrás do jogo. */
export function CrtOver() {
  const { crt, scanlines } = useSettings()
  return crt && scanlines > 0 ? <div className="crt-lines" style={{ opacity: scanlines * 0.14 }} aria-hidden="true" /> : null
}

export function CrtUnder() {
  const { crt, vignette, grain } = useSettings()
  const [tile] = useState(grainTile)
  if (!crt) return null
  return (
    <>
      {grain > 0 && <div className="crt-grain" style={{ opacity: grain * 0.22, backgroundImage: tile }} aria-hidden="true" />}
      {vignette > 0 && <div className="crt-vignette" style={{ opacity: vignette }} aria-hidden="true" />}
    </>
  )
}

/** Troca de tela: dez colunas de versos caem e se recolhem, como a própria mesa. */
export function Curtain() {
  const phase = useUi((s) => s.curtain)
  const theme = useSettings((s) => s.theme)
  const deck = useSettings((s) => s.deck)
  if (phase === 'idle') return null
  return (
    <div className="curtain" data-phase={phase} aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} style={{ '--i': i, backgroundImage: `url(${backUrl(theme, deck)})` } as React.CSSProperties} />
      ))}
    </div>
  )
}
