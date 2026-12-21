import { useEffect } from 'react'
import { heldNow } from '../modes/arcade/run'
import { activateFocus, cancel, deal, hint, moveFocus, redoMove, undoMove, castPower } from '../store/interactions'
import { arcadeSnapshotOf } from '../store/session'
import { useGame } from '../store/gameStore'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { toggleFullscreen } from '../utils/fullscreen'

/** As setas trazem o foco para a mesa; senão Enter repetiria o último botão clicado. */
function steer(dx: number, dy: number): void {
  document.querySelector<HTMLElement>('.board')?.focus({ preventScroll: true })
  moveFocus(dx, dy)
}

/** Atalhos da partida. A mesma tabela aparece em "Como jogar". */
export function useGameKeys(active: boolean, askRestart: () => void): void {
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey) return
      const key = e.key.toLowerCase()
      const command = e.ctrlKey || e.metaKey
      const onControl = e.target instanceof HTMLElement && e.target.closest('button, input, a') !== null
      const run = (fn: () => void) => {
        e.preventDefault()
        fn()
      }
      if (command) {
        if (key === 'z') run(e.shiftKey ? redoMove : undoMove)
        else if (key === 'y') run(redoMove)
        return
      }
      switch (key) {
        case 'arrowleft': run(() => { steer(-1, 0) }); break
        case 'arrowright': run(() => { steer(1, 0) }); break
        case 'arrowup': run(() => { steer(0, -1) }); break
        case 'arrowdown': run(() => { steer(0, 1) }); break
        case 'enter':
        case ' ': if (!onControl) run(activateFocus); break
        case 'z':
        case 'u': run(undoMove); break
        case 'y': run(redoMove); break
        case 'h': run(hint); break
        case 'd': run(deal); break
        case 'a': run(() => { useGame.getState().advanceRound() }); break
        case 'r': run(askRestart); break
        case 'm': run(() => { useSettings.getState().update({ muted: !useSettings.getState().muted }) }); break
        case 'f': run(() => { void toggleFullscreen() }); break
        case 'p': run(() => { useUi.getState().openOverlay('pause') }); break
        case 'i': if (useGame.getState().session?.kind === 'arcade') run(() => { useUi.getState().openOverlay('powers') }); break
        case 'escape': run(() => { if (!cancel()) useUi.getState().openOverlay('pause') }); break
        default: {
          const { session } = useGame.getState()
          const slot = Number(key) - 1
          if (session?.kind !== 'arcade' || !Number.isInteger(slot)) return
          const held = heldNow(arcadeSnapshotOf(session), session.spent)[slot]
          if (held) run(() => { castPower(held.key) })
        }
      }
    }
    addEventListener('keydown', onKey)
    return () => { removeEventListener('keydown', onKey) }
  }, [active, askRestart])
}
