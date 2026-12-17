import { ArrowLeft } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useUi } from '../../store/uiStore'
import { Button } from './Button'

/** Moldura das telas fora da mesa: voltar, título e conteúdo rolável. */
export function ScreenFrame({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  const navigate = useUi((s) => s.navigate)
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !useUi.getState().confirm) navigate('menu') }
    addEventListener('keydown', key)
    return () => { removeEventListener('keydown', key) }
  }, [navigate])
  return (
    <main className="screen">
      <header className="screen-head">
        <Button icon={<ArrowLeft />} onClick={() => { navigate('menu') }}>Menu</Button>
        <div>
          <h1>{title}</h1>
          {lead && <p>{lead}</p>}
        </div>
      </header>
      <div className="screen-body">{children}</div>
    </main>
  )
}
