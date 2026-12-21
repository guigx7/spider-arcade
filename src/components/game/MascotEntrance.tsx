import { useState, type CSSProperties } from 'react'
import type { BoardLayout } from '../../animation/layout'
import { SPIDER_H, SPIDER_W } from '../../art/logo'
import { spiderUrl } from '../../art/sprites'
import { useSettings } from '../../store/settingsStore'

const reducedMotion = (): boolean =>
  document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Abertura da partida: a aranha do menu desce grande pelo fio até o meio da mesa,
 * pisca, sapateia e sobe de volta. Some sozinha e não bloqueia nenhum toque.
 */
export function MascotEntrance({ layout }: { layout: BoardLayout }) {
  const theme = useSettings((s) => s.theme)
  const [done, setDone] = useState(reducedMotion)
  if (done) return null
  const scale = Math.max(2, Math.floor(Math.min(layout.width * 0.42, layout.height * 0.34) / SPIDER_W))
  const w = SPIDER_W * scale, h = SPIDER_H * scale
  const top = Math.max(0, layout.height * 0.36 - h / 2)
  const style = { left: layout.width / 2 - w / 2, top, width: w, height: h, '--px': `${scale}px`, '--fall': `${-(top + h)}px` } as CSSProperties
  return (
    <span className="mascot-entrance" style={style} aria-hidden="true" onAnimationEnd={(e) => { if (e.animationName === 'mascot-entrance') setDone(true) }}>
      <i className="thread" />
      <span className="body">
        <img src={spiderUrl(theme, 'rest')} alt="" draggable={false} />
        <img className="pose pose-step" src={spiderUrl(theme, 'step')} alt="" draggable={false} />
        <img className="pose pose-blink" src={spiderUrl(theme, 'blink')} alt="" draggable={false} />
      </span>
      <i className="burst" />
    </span>
  )
}
