import { useState, type CSSProperties } from 'react'
import type { BoardLayout } from '../../animation/layout'
import { BOSS_HD as HD, DealerPortrait } from './BossPortrait'

const reducedMotion = (): boolean =>
  document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Abertura da partida: a aranha da casa desce grande pelo fio até o meio da mesa,
 * mostra o Ás, balança e sobe de volta. Some sozinha e não bloqueia nenhum toque.
 */
export function MascotEntrance({ layout }: { layout: BoardLayout }) {
  const [done, setDone] = useState(reducedMotion)
  if (done) return null
  const scale = Math.max(1, Math.floor(Math.min(layout.width * 0.7, layout.height * 0.6) / HD))
  const size = HD * scale
  const top = Math.max(0, (layout.height - size) * 0.4)
  const style = { left: layout.width / 2 - size / 2, top, width: size, height: size, '--px': `${scale * 2}px`, '--fall': `${-(top + size)}px` } as CSSProperties
  return (
    <span className="mascot-entrance" style={style} aria-hidden="true" onAnimationEnd={(e) => { if (e.animationName === 'mascot-entrance') setDone(true) }}>
      <i className="thread" />
      <span className="body"><DealerPortrait scale={scale} /></span>
      <i className="burst" />
    </span>
  )
}
