import { useSyncExternalStore } from 'react'

/** Convite de instalação: só existe quando o navegador oferece. */
interface InstallEvent extends Event {
  prompt(): Promise<void>
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let offer: InstallEvent | null = null
const listeners = new Set<() => void>()
const changed = () => { listeners.forEach((fn) => { fn() }) }

export function watchInstall(): void {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    offer = e as InstallEvent
    changed()
  })
  addEventListener('appinstalled', () => {
    offer = null
    changed()
  })
}

export async function install(): Promise<void> {
  const current = offer
  if (!current) return
  offer = null
  changed()
  await current.prompt()
}

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
export const useCanInstall = (): boolean => useSyncExternalStore(subscribe, () => offer !== null)

export const isInstalled = (): boolean => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
/** No iPhone e no iPad a instalação é manual. */
export const needsManualInstall = (): boolean => /iPhone|iPad/.test(navigator.userAgent) && !isInstalled()
