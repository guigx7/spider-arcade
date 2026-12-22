import { useEffect, useState, type CSSProperties } from 'react'
import { bossSheetUrl, dealerSheetUrl } from '../../art/sprites'
import type { BossId } from '../../modes/arcade/types'
import { useSettings } from '../../store/settingsStore'

/** Lado de um quadro da aranha grande, em pixels da arte. */
export const BOSS_HD = 132

function Sheet({ id, scale, load }: { id: string; scale: number; load: () => Promise<string> }) {
  const [sheet, setSheet] = useState<{ id: string; url: string } | null>(null)
  useEffect(() => {
    let live = true
    void load().then((url) => { if (live) setSheet({ id, url }) })
    return () => { live = false }
    // `load` muda a cada desenho; quem manda é o `id`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  const url = sheet?.id === id ? sheet.url : null
  return (
    <span
      className="boss-hd"
      data-boss={id}
      data-ready={url ? true : undefined}
      aria-hidden="true"
      style={{ '--hd': `${BOSS_HD * scale}px`, backgroundImage: url ? `url(${url})` : undefined } as CSSProperties}
    />
  )
}

/** A aranha grande do chefe, em 8 quadros de animação parada, numa escala inteira. */
export const BossPortrait = ({ boss, scale }: { boss: BossId; scale: number }) => <Sheet id={boss} scale={scale} load={() => bossSheetUrl(boss)} />

/** A aranha da casa pendurada no alto de um painel de fim de partida. */
export const DealerPerch = () => <span className="dealer-perch" aria-hidden="true"><i className="thread" /><DealerPortrait scale={1} /></span>

/** A aranha da casa, no mesmo capricho dos chefes. A do menu continua sendo a pequena. */
export function DealerPortrait({ scale }: { scale: number }) {
  const theme = useSettings((s) => s.theme)
  return <Sheet id={`dealer-${theme}`} scale={scale} load={() => dealerSheetUrl(theme)} />
}
