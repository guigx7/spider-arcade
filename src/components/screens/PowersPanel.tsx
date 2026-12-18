import type { ReactNode } from 'react'
import { PERK_IDS, PERKS, POWER_IDS, POWERS, PERK_SLOTS, RARITY_NAME } from '../../modes/arcade/catalog'
import { canUsePower, powerSlots, powerTargets } from '../../modes/arcade/mode'
import type { PowerId } from '../../modes/arcade/types'
import { arcadeSnapshotOf, type ArcadeSession } from '../../store/session'
import { PerkIcon, PowerIcon } from '../game/arcadeIcons'
import { MiniColumn } from '../game/MiniCards'
import { Button } from '../ui/Button'
import { PixelIcon } from '../ui/PixelIcon'

const DEMOS: Record<PowerId, readonly [ReactNode, ReactNode]> = {
  lantern: [
    <MiniColumn key="a" cards={['back', 'back', ['spades', 5]]} />,
    <MiniColumn key="b" cards={['back', ['hearts', 9], ['spades', 5]]} />,
  ],
  leap: [
    <><MiniColumn key="a" cards={[['hearts', 4]]} /><MiniColumn key="b" cards={[['spades', 9]]} lift={1} /></>,
    <MiniColumn key="c" cards={[['hearts', 4], ['spades', 9]]} />,
  ],
  dye: [
    <MiniColumn key="a" cards={[['spades', 8], ['hearts', 7], ['diamonds', 6]]} />,
    <MiniColumn key="b" cards={[['spades', 8], ['spades', 7], ['spades', 6]]} />,
  ],
  hourglass: [<Tally key="a" label="Restam" value="10" />, <Tally key="b" label="Restam" value="22" lit />],
  spark: [<Tally key="a" label="Pontos" value="+20" />, <Tally key="b" label="Pontos" value="+40" lit />],
  comb: [
    <MiniColumn key="a" cards={[['spades', 4], ['hearts', 9], ['spades', 6]]} />,
    <MiniColumn key="b" cards={[['hearts', 9], ['spades', 6], ['spades', 4]]} />,
  ],
}

function Tally({ label, value, lit }: { label: string; value: string; lit?: boolean }) {
  return <span className="tally" data-lit={lit || undefined}><small>{label}</small><b>{value}</b></span>
}

/** Guia dos poderes. Durante a corrida mostra também o que está na mão e deixa usar dali mesmo. */
export function PowersPanel({ session, onUse }: { session?: ArcadeSession; onUse?: (power: PowerId) => void }) {
  const state = session && arcadeSnapshotOf(session)
  const held = state?.arcade.powers ?? []
  const usable = (power: PowerId) => session !== undefined && state !== undefined && (
    POWERS[power].targeted ? powerTargets(session.config, state, power).length > 0 : canUsePower(session.config, state, { t: 'power', power })
  )
  // O que o jogador tem na mão vem primeiro.
  const powers = [...POWER_IDS].sort((a, b) => Number(held.includes(b)) - Number(held.includes(a)))
  const owned = session?.run.perks ?? []
  const perks = [...PERK_IDS].sort((a, b) => Number(owned.includes(b)) - Number(owned.includes(a)))
  return (
    <div className="guide" data-live={session !== undefined || undefined}>
      <section className="panel guide-intro">
        <h2>Como usar</h2>
        <ol className="steps">
          <li><b>Ganhe</b><span>A corrida começa com um poder. Sequências completas dão outros, e a loja vende.</span></li>
          <li><b>Toque</b><span>Eles ficam acima da mesa. Toque no poder, ou use as teclas 1 a {session ? powerSlots(owned) : 4}.</span></li>
          <li><b>Mire</b><span>Tinta e Pente pedem um alvo: escolha uma das colunas destacadas. Esc cancela.</span></li>
        </ol>
        <p className="note">Usar um poder não gasta movimento nem quebra o combo. Cada um some depois do uso.</p>
        {session?.config.modifier === 'eclipse' && <p className="guide-alert">O Eclipse desta rodada bloqueia todos os poderes.</p>}
      </section>

      <ul className="power-cards">
        {powers.map((id) => {
          const count = held.filter((p) => p === id).length
          const { name, text, how, tip } = POWERS[id]
          const [before, after] = DEMOS[id]
          return (
            <li key={id} className="panel power-card" data-held={count > 0 || undefined}>
              <header>
                <span className="power-badge"><PowerIcon id={id} /></span>
                <h3>{name}</h3>
                {count > 0 && <em>{count > 1 ? `Na mão: ${count}` : 'Na mão'}</em>}
              </header>
              <div className="demo" aria-hidden="true">
                <span>{before}</span><PixelIcon name="arrow" /><span>{after}</span>
              </div>
              <p>{text}</p>
              <dl>
                <div><dt>Como usar</dt><dd>{how}</dd></div>
                <div><dt>Boa hora</dt><dd>{tip}</dd></div>
              </dl>
              {count > 0 && onUse && (
                <Button tone="reward" size="sm" silent disabled={!usable(id)} onClick={() => { onUse(id) }}>
                  {usable(id) ? (POWERS[id].targeted ? 'Escolher coluna' : 'Usar agora') : 'Sem efeito agora'}
                </Button>
              )}
            </li>
          )
        })}
      </ul>

      <section className="panel">
        <h2>Talentos</h2>
        <p className="note">Funcionam sozinhos e valem até o fim da corrida. Você os compra na loja entre as rodadas, até {PERK_SLOTS} de uma vez. Na conta da sequência, a ordem importa: some mult antes de multiplicar.</p>
        <ul className="codex">
          {perks.map((id) => (
            <li key={id} data-held={owned.includes(id) || undefined}>
              <PerkIcon id={id} /><b>{PERKS[id].name}{owned.includes(id) && <em>Ativo</em>}<small className="rarity" data-rarity={PERKS[id].rarity}>{RARITY_NAME[PERKS[id].rarity]}</small></b><span>{PERKS[id].text}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
