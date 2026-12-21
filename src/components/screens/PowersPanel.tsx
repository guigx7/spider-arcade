import type { ReactNode } from 'react'
import { ARCHETYPES, ARTIFACT_IDS, ARTIFACTS } from '../../modes/arcade/artifacts'
import { POINTS } from '../../modes/arcade/balance'
import { BOSS_IDS, BOSSES, CONSUMABLE_IDS, CONSUMABLES, ENCHANT_IDS, ENCHANTS, RARITY_NAME } from '../../modes/arcade/content'
import { canUse, targetsFor } from '../../modes/arcade/round'
import { heldNow } from '../../modes/arcade/run'
import type { ConsumableId } from '../../modes/arcade/types'
import { arcadeSnapshotOf, type ArcadeSession } from '../../store/session'
import { ArtifactIcon, ConsumableIcon } from '../game/arcadeIcons'
import { MiniColumn } from '../game/MiniCards'
import { Button } from '../ui/Button'
import { PixelIcon } from '../ui/PixelIcon'

const DEMOS: Partial<Record<ConsumableId, readonly [ReactNode, ReactNode]>> = {
  dig: [
    <MiniColumn key="a" cards={['back', 'back', ['spades', 5]]} />,
    <MiniColumn key="b" cards={['back', ['hearts', 9], ['spades', 5]]} />,
  ],
  teleport: [
    <><MiniColumn key="a" cards={[['hearts', 4]]} /><MiniColumn key="b" cards={[['spades', 9]]} lift={1} /></>,
    <MiniColumn key="c" cards={[['hearts', 4], ['spades', 9]]} />,
  ],
  transmute: [
    <MiniColumn key="a" cards={[['spades', 8], ['hearts', 7]]} />,
    <MiniColumn key="b" cards={[['spades', 8], ['spades', 7]]} />,
  ],
  reorganize: [
    <MiniColumn key="a" cards={[['spades', 4], ['hearts', 9], ['spades', 6]]} />,
    <MiniColumn key="b" cards={[['hearts', 9], ['spades', 6], ['spades', 4]]} />,
  ],
}

/**
 * Guia do Arcade. Durante a corrida mostra o que está na mão e na fileira, e
 * deixa usar os poderes dali mesmo.
 */
export function PowersPanel({ session, onUse }: { session?: ArcadeSession; onUse?: (key: string) => void }) {
  const state = session && arcadeSnapshotOf(session)
  const hand = session && state ? heldNow(state, session.spent) : []
  const usable = (key: string) => {
    const held = hand.find((h) => h.key === key)
    if (!session || !state || !held) return false
    return CONSUMABLES[held.id].targeted ? targetsFor(session.config, state, held).length > 0 : canUse(session.config, state, { t: 'use', key })
  }
  const owned = new Set(session?.run.artifacts.map((a) => a.id) ?? [])
  return (
    <div className="guide" data-live={session !== undefined || undefined}>
      <section className="panel guide-intro">
        <h2>A conta</h2>
        <ol className="steps">
          <li><b>Pontue</b><span>Revelar carta vale {POINTS.reveal}, esvaziar coluna {POINTS.column}, sequência {POINTS.sequence}, e cada sequência seguida sem distribuir soma {POINTS.cascade} de cascata.</span></li>
          <li><b>Multiplique</b><span>Na sequência, os artefatos entram da esquerda para a direita: primeiro os pontos, depois o +mult, por fim os ×mult.</span></li>
          <li><b>Avance</b><span>Com a meta e o mínimo de sequências, o botão Avançar aparece. Seguir jogando só soma.</span></li>
        </ol>
        <p className="note">Mover cartas de um lado para o outro nunca rende pontos: cada carta revelada e cada coluna esvaziada pagam uma vez por rodada.</p>
      </section>

      <h2 className="guide-title">Poderes</h2>
      <ul className="power-cards">
        {CONSUMABLE_IDS.toSorted((a, b) => Number(hand.some((h) => h.id === b)) - Number(hand.some((h) => h.id === a))).map((id) => {
          const mine = hand.filter((h) => h.id === id)
          const demo = DEMOS[id]
          const first = mine[0]
          return (
            <li key={id} className="panel power-card" data-held={mine.length > 0 || undefined}>
              <header>
                <span className="power-badge"><ConsumableIcon id={id} /></span>
                <h3>{CONSUMABLES[id].name}</h3>
                {mine.length > 0 && <em>{mine.length > 1 ? `Na mão: ${mine.length}` : 'Na mão'}</em>}
              </header>
              {demo && <div className="demo" aria-hidden="true"><span>{demo[0]}</span><PixelIcon name="arrow" /><span>{demo[1]}</span></div>}
              <p>{CONSUMABLES[id].text}</p>
              {first && onUse && (
                <Button tone="reward" size="sm" silent disabled={!usable(first.key)} onClick={() => { onUse(first.key) }}>
                  {usable(first.key) ? (CONSUMABLES[id].targeted ? 'Escolher coluna' : 'Usar agora') : 'Sem efeito agora'}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      <p className="note">Usar um poder é definitivo: desfazer a jogada não devolve o poder.</p>

      <section className="panel">
        <h2>Artefatos</h2>
        <p className="note">Valem a corrida inteira. Cada arquétipo puxa para um jeito de jogar; a loja favorece o que combina com a sua fileira.</p>
        {Object.entries(ARCHETYPES).map(([key, type]) => (
          <div key={key} className="archetype">
            <h3>{type.name}<small>{type.text}</small></h3>
            <ul className="codex">
              {type.ids.map((id) => (
                <li key={id} data-held={owned.has(id) || undefined}>
                  <ArtifactIcon id={id} /><b>{ARTIFACTS[id].name}{owned.has(id) && <em>Ativo</em>}<small className="rarity" data-rarity={ARTIFACTS[id].rarity}>{RARITY_NAME[ARTIFACTS[id].rarity]}</small></b><span>{ARTIFACTS[id].text}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <ul className="codex">
          {ARTIFACT_IDS.filter((id) => !Object.values(ARCHETYPES).some((t) => t.ids.includes(id))).map((id) => (
            <li key={id} data-held={owned.has(id) || undefined}>
              <ArtifactIcon id={id} /><b>{ARTIFACTS[id].name}{owned.has(id) && <em>Ativo</em>}<small className="rarity" data-rarity={ARTIFACTS[id].rarity}>{RARITY_NAME[ARTIFACTS[id].rarity]}</small></b><span>{ARTIFACTS[id].text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>Chefes</h2>
        <p className="note">A terceira rodada de cada ato é um chefe. Ele aparece desde o começo do ato.</p>
        <ul className="codex">
          {BOSS_IDS.map((id) => (
            <li key={id} data-held={session?.config.boss === id || undefined}>
              <PixelIcon name="skull" /><b>{BOSSES[id].name}<small className="rarity">{BOSSES[id].lesson}</small></b><span>{BOSSES[id].text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>Cartas encantadas</h2>
        <p className="note">Encantamentos ficam na carta pela corrida toda e entram na conta quando ela fecha uma sequência.</p>
        <ul className="codex">
          {ENCHANT_IDS.map((id) => (
            <li key={id}><PixelIcon name={ENCHANTS[id].good ? 'rune' : 'skull'} /><b>{ENCHANTS[id].name}</b><span>{ENCHANTS[id].text}</span></li>
          ))}
        </ul>
      </section>
    </div>
  )
}
