import type { Rank, Suit } from '../../game/types'
import { backUrl, faceUrl } from '../../art/sprites'
import { useSettings } from '../../store/settingsStore'

export type MiniCard = 'back' | readonly [Suit, Rank]

/** Coluna em miniatura com as cartas de verdade, para explicar regras e poderes. Sem cartas, mostra o espaço vazio. */
export function MiniColumn({ cards, lift = 0, glow }: { cards: readonly MiniCard[]; lift?: number; glow?: 'good' | 'bad' }) {
  const { theme, deck } = useSettings()
  return (
    <span className="mini-column" data-glow={glow}>
      {cards.length === 0 && <i className="mini-slot" />}
      {cards.map((card, i) => (
        <img
          key={i}
          src={card === 'back' ? backUrl(theme, deck) : faceUrl(card[0], card[1], false, deck)}
          data-lifted={i >= cards.length - lift || undefined}
          alt=""
          draggable={false}
        />
      ))}
    </span>
  )
}
