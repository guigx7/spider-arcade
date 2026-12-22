import { useEffect, useRef } from 'react'
import { stagePoint } from '../../animation/pixelText'
import { useStage, type Act } from '../../store/stageStore'
import { CountSprite } from './CountSprite'
import { PowerReveal } from './PowerReveal'
import { TitleSprite } from './TitleSprite'

/**
 * Um ato por vez, por cima da mesa. A faixa escura atrás das palavras é uma só:
 * abre no primeiro ato, fica aberta de um para o outro e fecha no fim.
 * Só enfeite: os anúncios para leitores de tela são outros.
 */
export function StageLayer() {
  const shown = useStage((s) => s.current)
  const band = useRef<HTMLElement>(null)
  const open = shown !== null && shown.act.kind !== 'power'
  useEffect(() => {
    const board = document.querySelector('.board')?.getBoundingClientRect()
    if (!open || !band.current) return
    const { style } = band.current
    style.top = `${stagePoint().y}px`
    style.left = `${board?.left ?? 0}px`
    style.width = `${board?.width ?? innerWidth}px`
  }, [open])
  return (
    <>
      <i ref={band} className="stage-band" data-on={open || undefined} aria-hidden="true" />
      {shown && <Scene key={shown.id} id={shown.id} act={shown.act} />}
    </>
  )
}

function Scene({ id, act }: { id: number; act: Act }) {
  switch (act.kind) {
    case 'title': return <TitleSprite id={id} act={act} />
    case 'count': return <CountSprite id={id} event={act.event} />
    case 'power': return <PowerReveal id={id} power={act.id} />
  }
}
