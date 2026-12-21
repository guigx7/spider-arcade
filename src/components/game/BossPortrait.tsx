import { useEffect, useState, type CSSProperties } from 'react'
import { bossSheetUrl } from '../../art/sprites'
import type { BossId } from '../../modes/arcade/types'

/** Lado de um quadro da aranha grande, em pixels da arte. */
export const BOSS_HD = 132

/** A aranha grande do chefe, em 8 quadros de animação parada, numa escala inteira. */
export function BossPortrait({ boss, scale }: { boss: BossId; scale: number }) {
  const [sheet, setSheet] = useState<{ boss: BossId; url: string } | null>(null)
  useEffect(() => {
    let live = true
    void bossSheetUrl(boss).then((url) => { if (live) setSheet({ boss, url }) })
    return () => { live = false }
  }, [boss])
  const url = sheet?.boss === boss ? sheet.url : null
  return (
    <span
      className="boss-hd"
      data-boss={boss}
      data-ready={url ? true : undefined}
      aria-hidden="true"
      style={{ '--hd': `${BOSS_HD * scale}px`, backgroundImage: url ? `url(${url})` : undefined } as CSSProperties}
    />
  )
}
