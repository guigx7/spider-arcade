import { useEffect, type ReactNode } from 'react'
import { useUi, type Screen } from '../../store/uiStore'
import { Button } from './Button'
import { PixelIcon } from './PixelIcon'

const BACK: Partial<Record<Screen, string>> = { arcade: 'Arcade', profile: 'Perfil', settings: 'Configurações', auth: 'Entrar' }

/** Moldura das telas fora da mesa: voltar, título e conteúdo rolável. */
export function ScreenFrame({ title, lead, back = 'menu', children }: { title: string; lead?: ReactNode; back?: Screen; children: ReactNode }) {
  const navigate = useUi((s) => s.navigate)
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !useUi.getState().confirm) navigate(back) }
    addEventListener('keydown', key)
    return () => { removeEventListener('keydown', key) }
  }, [navigate, back])
  return (
    <main className="screen">
      <header className="screen-head">
        <Button icon={<PixelIcon name="back" />} onClick={() => { navigate(back) }}>{BACK[back] ?? 'Menu'}</Button>
        <div>
          <h1>{title}</h1>
          {lead && <p>{lead}</p>}
        </div>
      </header>
      <div className="screen-body">{children}</div>
    </main>
  )
}
