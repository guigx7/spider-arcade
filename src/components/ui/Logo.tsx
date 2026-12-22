import { useState, type CSSProperties } from 'react'
import { LOGO, LOGO_LINE, type LogoPiece } from '../../art/logo'
import { letterUrl, spiderUrl } from '../../art/sprites'
import { play, unlockAudio } from '../../services/audio'
import { useSettings } from '../../store/settingsStore'

const box = (p: LogoPiece, i: number) => ({ '--x': p.x, '--y': p.y, '--w': p.w, '--h': p.h, '--i': i }) as CSSProperties

/** Marca animada do menu: as letras caem e a Aranha de Espadas desce pelo fio para ser o "A". */
export function Logo() {
  const theme = useSettings((s) => s.theme)
  const [jump, setJump] = useState(false)
  return (
    <span className="logo" role="img" aria-label="SpiderArcade">
      {LOGO.map((p, i) => p.letter
        ? <span key={p.id} className="logo-letter" style={box(p, i)}><img src={letterUrl(theme, p.letter, p.row)} alt="" draggable={false} /></span>
        : (
          // Brincadeira opcional, só para quem aponta: não é um controle, então fica fora do Tab.
          <span
            key={p.id}
            className="logo-spider"
            style={box(p, i)}
            data-jump={jump || undefined}
            onPointerDown={() => { unlockAudio(); play('select'); setJump(true) }}
            onAnimationEnd={(e) => { if (e.animationName === 'spider-jump') setJump(false) }}
          >
            <i className="thread" />
            <span className="body">
              <img src={spiderUrl(theme, 'rest')} alt="" draggable={false} />
              <img className="pose pose-step" src={spiderUrl(theme, 'step')} alt="" draggable={false} />
              <img className="pose pose-blink" src={spiderUrl(theme, 'blink')} alt="" draggable={false} />
            </span>
          </span>
        ))}
    </span>
  )
}

/** Versão em uma linha para o placar. */
export function LogoLine() {
  const theme = useSettings((s) => s.theme)
  return (
    <span className="hud-logo" aria-hidden="true">
      {LOGO_LINE.map((p, i) => <img key={p.id} style={box(p, i)} src={p.letter ? letterUrl(theme, p.letter, p.row) : spiderUrl(theme, 'rest')} alt="" draggable={false} />)}
    </span>
  )
}

/** A marca parada, para telas onde outra aranha já é a estrela. */
export function LogoStill() {
  const theme = useSettings((s) => s.theme)
  return (
    <span className="logo logo-still">
      {LOGO.map((p, i) => <img key={p.id} style={box(p, i)} src={p.letter ? letterUrl(theme, p.letter, p.row) : spiderUrl(theme, 'rest')} alt="" draggable={false} />)}
    </span>
  )
}
