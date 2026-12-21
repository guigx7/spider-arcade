import { useState } from 'react'
import { faceUrl } from '../../art/sprites'
import type { Suit } from '../../game/types'
import { DECK_IDS, DECKS, DIFFICULTIES, DIFFICULTY_IDS, isBossRound, MAIN_ROUNDS, ROUNDS } from '../../modes/arcade/balance'
import { CONSUMABLES } from '../../modes/arcade/content'
import { specFor } from '../../modes/arcade/run'
import type { ArcadeDeckId, DifficultyId } from '../../modes/arcade/types'
import { load, save } from '../../services/storage'
import { loadRun } from '../../services/sessionStorage'
import { useGame } from '../../store/gameStore'
import { useSettings } from '../../store/settingsStore'
import { arcadeKey, EMPTY_ARCADE, useStats } from '../../store/statsStore'
import { useUi } from '../../store/uiStore'
import { formatNumber } from '../../utils/format'
import { ConsumableIcon } from '../game/arcadeIcons'
import { Button } from '../ui/Button'
import { ScreenFrame } from '../ui/ScreenFrame'
import { PixelIcon } from '../ui/PixelIcon'

const lastDeck = (): ArcadeDeckId => {
  const raw = load('arcade:deck')
  return typeof raw === 'string' && raw in DECKS ? (raw as ArcadeDeckId) : 'classic'
}
const lastDifficulty = (): DifficultyId => {
  const raw = load('arcade:level')
  return typeof raw === 'number' && raw in DIFFICULTIES ? (raw as DifficultyId) : 1
}

const SUIT_NAME: Record<Suit, string> = { spades: 'espadas', hearts: 'copas', diamonds: 'ouros', clubs: 'paus' }

/** Os dois naipes do baralho, na ordem em que aparecem. */
const suitsOf = (deck: ArcadeDeckId): Suit[] => [...new Set(DECKS[deck].sets)]

/** Leque com o Ás de cada naipe e o Rei do primeiro, na skin escolhida pelo jogador. */
function DeckFan({ deck }: { deck: ArcadeDeckId }) {
  const skin = useSettings((s) => s.deck)
  const [a, b = a] = suitsOf(deck) as [Suit, Suit?]
  const cards: [Suit, 1 | 13][] = [[a, 13], [b, 1], [a, 1]]
  return (
    <span className="deck-fan" aria-hidden="true">
      {cards.map(([suit, rank], i) => <img key={i} src={faceUrl(suit, rank, false, skin)} alt="" draggable={false} />)}
    </span>
  )
}

const ACTS = [
  { act: 1, rounds: [1, 2, 3] },
  { act: 2, rounds: [4, 5, 6] },
  { act: 3, rounds: [7, 8, 9] },
] as const

export function ArcadeScreen() {
  const [deck, setDeck] = useState(lastDeck)
  const [difficulty, setDifficulty] = useState(lastDifficulty)
  const [seed, setSeed] = useState('')
  const stats = useStats((s) => s.arcadeBy[arcadeKey(deck, difficulty)] ?? EMPTY_ARCADE)
  const { navigate, ask } = useUi.getState()
  const [run] = useState(() => {
    const saved = loadRun()
    return saved && saved.phase !== 'summary' ? saved : null
  })
  const chooseDeck = (d: ArcadeDeckId) => { setDeck(d); save('arcade:deck', d) }
  const chooseDifficulty = (d: DifficultyId) => { setDifficulty(d); save('arcade:level', d) }
  const begin = () => {
    navigate('game', () => {
      if (run) useGame.getState().giveUpRun()
      useGame.getState().startArcade(seed.trim() || undefined, deck, difficulty)
    })
  }
  const info = DECKS[deck]
  const level = DIFFICULTIES[difficulty]
  const preview = { seed: 'preview', difficulty, nextTargetBoost: 0 }
  return (
    <ScreenFrame title="Arcade" lead="Nove rodadas em três atos. Bata a meta de pontos com o mínimo de sequências, monte uma fileira de artefatos na loja e derrube um chefe no fim de cada ato.">
      <div className="arcade-home">
        {run && (
          <section className="panel arcade-resume">
            <div>
              <h2>Corrida em andamento</h2>
              <p>{DECKS[run.deck].name}, {DIFFICULTIES[run.difficulty].name}. Rodada {run.round} de {MAIN_ROUNDS}, {formatNumber(run.totalScore)} pontos.</p>
            </div>
            <Button tone="select" size="lg" icon={<PixelIcon name="play" />} onClick={() => { if (useGame.getState().resume('arcade')) navigate('game') }}>
              Continuar corrida
            </Button>
          </section>
        )}
        <section className="panel arcade-start">
          <fieldset className="pick-group">
            <legend>Baralho</legend>
            <div className="deck-picks">
              {DECK_IDS.map((d) => {
                const item = DECKS[d]
                return (
                  <label key={d} className="deck-pick" data-checked={d === deck || undefined}>
                    <input type="radio" name="arcade-deck" value={d} checked={d === deck} onChange={() => { chooseDeck(d) }} />
                    <DeckFan deck={d} />
                    <strong>{item.name}</strong>
                    <span className="deck-suits">{suitsOf(d).map((suit) => SUIT_NAME[suit]).join(' e ')}</span>
                    <span className="deck-stats">
                      <span title="Moedas no início"><PixelIcon name="coin" />{item.coins}</span>
                      <span title="Espaços de artefato"><PixelIcon name="gem" />{item.artifactSlots}</span>
                      <span title="Espaços de poder"><PixelIcon name="bolt" />{item.consumableSlots}</span>
                      {item.consumables.map((id) => <span key={id} className="deck-gift" title={`Começa com ${CONSUMABLES[id].name}`}><ConsumableIcon id={id} /></span>)}
                    </span>
                  </label>
                )
              })}
            </div>
            <p className="note pick-note">{info.text}</p>
          </fieldset>

          <fieldset className="pick-group">
            <legend>Dificuldade</legend>
            <div className="level-picks">
              {DIFFICULTY_IDS.map((d) => (
                <label key={d} className="level-pick" data-checked={d === difficulty || undefined} data-level={d}>
                  <input type="radio" name="arcade-level" value={d} checked={d === difficulty} onChange={() => { chooseDifficulty(d) }} />
                  <span className="level-skulls" aria-hidden="true">{Array.from({ length: 4 }, (_, i) => <i key={i} data-on={i < d || undefined} />)}</span>
                  <strong>{DIFFICULTIES[d].name}</strong>
                  <small>{DIFFICULTIES[d].undos} desfazeres</small>
                </label>
              ))}
            </div>
            <p className="note pick-note">{level.text}</p>
          </fieldset>

          <div className="pick-group">
            <h3 className="legend">A corrida</h3>
            <ol className="acts" aria-label="Metas das nove rodadas">
              {ACTS.map(({ act, rounds }) => {
                const spec = ROUNDS[rounds[0] - 1]
                return (
                  <li key={act} className="act">
                    <span className="act-name">Ato {act}<small>{spec?.columns} colunas, {spec?.suits === 1 ? '1 naipe' : '2 naipes'}</small></span>
                    <ol className="act-rounds">
                      {rounds.map((index) => {
                        const boss = isBossRound(index)
                        const state = run ? (index < run.round ? 'done' : index === run.round ? 'now' : 'next') : 'next'
                        return (
                          <li key={index} data-boss={boss || undefined} data-state={state} aria-label={`Rodada ${index}${boss ? ', chefe' : ''}: meta de ${formatNumber(specFor(preview, index).target)} pontos`}>
                            <b>{boss ? <PixelIcon name="skull" /> : index}</b>
                            <span>{formatNumber(specFor(preview, index).target)}</span>
                          </li>
                        )
                      })}
                    </ol>
                  </li>
                )
              })}
            </ol>
          </div>

          <div className="arcade-go">
            <Button
              tone="danger"
              size="lg"
              icon={<PixelIcon name="swords" />}
              onClick={() => {
                if (run) ask({ title: 'Abandonar a corrida?', text: `Você está na rodada ${run.round}. A corrida atual será encerrada e registrada.`, yes: 'Começar outra', onYes: begin })
                else begin()
              }}
            >
              Nova corrida<small>{info.name}, {level.name}</small>
            </Button>
            <label className="seed-field">
              <span>Seed (opcional)</span>
              <input type="text" value={seed} maxLength={32} spellCheck={false} autoComplete="off" placeholder="Sorteada" onChange={(e) => { setSeed(e.target.value) }} />
            </label>
            {stats.played > 0 ? (
              <dl className="facts arcade-facts">
                <div><dt>Melhor corrida</dt><dd>{formatNumber(stats.bestScore)}</dd></div>
                <div><dt>Rodada mais alta</dt><dd>{stats.bestRound > MAIN_ROUNDS ? `${MAIN_ROUNDS} + ${stats.bestRound - MAIN_ROUNDS}` : stats.bestRound}</dd></div>
                <div><dt>Vitórias</dt><dd>{stats.cleared} de {stats.played}</dd></div>
              </dl>
            ) : (
              <p className="note arcade-first">Primeira corrida com {info.name} no {level.name}.</p>
            )}
          </div>
        </section>
        <section className="panel">
          <h2>Como se joga</h2>
          <ul className="plain-list">
            <li>Cada rodada tem uma meta de pontos e um mínimo de sequências. Com os dois, o botão Avançar aparece, e você pode seguir jogando para somar mais.</li>
            <li>Revelar carta, esvaziar coluna e completar sequência dão pontos. Sequências seguidas sem distribuir viram cascata.</li>
            <li>Os artefatos multiplicam a conta da sequência, na ordem da fileira. Depois de cada rodada vêm a recompensa e a loja.</li>
            <li>Perde a rodada quem trava a mesa sem desfazer nem poder que ajude. Toda mesa é testada antes por um robô que consegue vencê-la.</li>
          </ul>
        </section>
        <section className="panel arcade-powers">
          <h2>Artefatos, poderes e chefes</h2>
          <p>24 artefatos em sete arquétipos, 8 poderes de um uso, 6 encantamentos de carta e 8 chefes.</p>
          <Button tone="reward" icon={<PixelIcon name="bolt" />} onClick={() => { navigate('powers') }}>Abrir o guia</Button>
        </section>
      </div>
    </ScreenFrame>
  )
}
