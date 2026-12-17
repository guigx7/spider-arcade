import { useSyncExternalStore } from 'react'

export const canFullscreen = (): boolean => document.fullscreenEnabled

export async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
  } catch {
    // O navegador pode recusar fora de um gesto; o controle só continua desligado.
  }
}

const subscribe = (fn: () => void) => {
  document.addEventListener('fullscreenchange', fn)
  return () => { document.removeEventListener('fullscreenchange', fn) }
}
export const useFullscreen = (): boolean => useSyncExternalStore(subscribe, () => document.fullscreenElement !== null)
