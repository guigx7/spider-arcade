import { faceUrl } from '../../art/sprites'
import { SUITS_BY_COUNT } from '../../game/constants'
import type { SuitCount } from '../../game/types'
import { loadSession } from '../../services/sessionStorage'
import { play, unlockAudio } from '../../services/audio'
import { started, useGame } from '../../store/gameStore'
import { useSettings } from '../../store/settingsStore'
import { useStats } from '../../store/statsStore'
import { useUi } from '../../store/uiStore'
import { DIFFICULTY_NAME, formatNumber, formatTime, suitsLabel } from '../../utils/format'
import { ScreenFrame } from '../ui/ScreenFrame'

const LEVELS: readonly { suits: SuitCount; text: string }[] = [
  { suits: 1, text: 'Só espadas. Toda sequência em ordem anda junta.' },
  { suits: 2, text: 'Espadas e copas. Misturar naipes trava a pilha.' },
  { suits: 4, text: 'O baralho inteiro. Cada movimento conta.' },
]

export function NewGameScreen() {
  const skin = useSettings((s) => s.deck)
  const classic = useStats((s) => s.classic)
  const { navigate, ask } = useUi.getState()
  const begin = (suits: SuitCount) => {
    unlockAudio()
    play('button')
    const go = () => { navigate('game', () => { useGame.getState().startClassic(suits) }) }
    const saved = loadSession('classic')
    if (saved && started(saved.session)) {
      ask({
        title: 'Trocar de partida?',
        text: 'A partida clássica em andamento será encerrada e contará como derrota.',
        yes: 'Começar outra',
        onYes: go,
      })
    } else go()
  }
  return (
    <ScreenFrame title="Escolha a dificuldade" lead="Quanto mais naipes, menos cartas andam juntas.">
      <ul className="levels">
        {LEVELS.map(({ suits, text }) => {
          const s = classic[suits]
          const deck = SUITS_BY_COUNT[suits]
          return (
            <li key={suits}>
              <button type="button" className="level" data-suits={suits} onClick={() => { begin(suits) }}>
                <span className="level-fan" aria-hidden="true">
                  {deck.map((suit, i) => (
                    <img key={suit} src={faceUrl(suit, 1, false, skin)} alt="" draggable={false} style={{ '--r': `${(i - (deck.length - 1) / 2) * 15}deg` } as React.CSSProperties} />
                  ))}
                </span>
                <strong>{DIFFICULTY_NAME[suits]}</strong>
                <span className="level-suits">{suitsLabel(suits)}</span>
                <span className="level-text">{text}</span>
                <span className="level-record">
                  {s.bestScore === null ? 'Sem vitórias ainda' : `Recorde ${formatNumber(s.bestScore)} em ${formatTime(s.bestTime ?? 0)}`}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </ScreenFrame>
  )
}
