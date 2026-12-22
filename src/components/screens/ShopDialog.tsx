import { motion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { burst } from '../../animation/particles'
import { ARTIFACTS } from '../../modes/arcade/artifacts'
import { DECKS, DIFFICULTIES, MAIN_ROUNDS } from '../../modes/arcade/balance'
import { runCardName } from '../../modes/arcade/labels'
import { CONSUMABLES, ENCHANTS, ENCOUNTERS, RARITY_NAME } from '../../modes/arcade/content'
import { canBuy, exchangeFor, rerollPrice, sellValue, type Refusal } from '../../modes/arcade/run'
import type { ArcadeRun, ArtifactId, ArtifactInstance, RewardOption, ShopItem } from '../../modes/arcade/types'
import { play } from '../../services/audio'
import { useGame } from '../../store/gameStore'
import { isReduced } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { formatNumber, plural } from '../../utils/format'
import { ArtifactIcon, ConsumableIcon } from '../game/arcadeIcons'
import { DealerPortrait } from '../game/BossPortrait'
import type { Award } from '../../modes/ledger'
import { XpSummary } from '../account/XpSummary'
import { Button } from '../ui/Button'
import { CountUp } from '../ui/CountUp'
import { Dialog } from '../ui/Dialog'
import { PixelIcon } from '../ui/PixelIcon'

const REFUSAL: Record<Refusal, string> = { coins: 'Moedas insuficientes', full: 'Sem espaço livre', sold: 'Indisponível', phase: 'Indisponível' }
const coins = (n: number) => plural(n, 'moeda', 'moedas')

/** Avisa a recusa do motor, se houver. */
const report = (refusal: Refusal | null) => {
  if (refusal) useUi.getState().notify(REFUSAL[refusal], 'bad')
}

/* ---------- Peças comuns ---------- */

/**
 * Fileira de artefatos. A ordem importa: a conta passa de cima para baixo, e o Espelho Negro copia o primeiro que valer.
 */
function Lineup({ run, tools, pick }: {
  run: ArcadeRun
  tools?: boolean
  /** Modo de escolha: cada artefato vira um botão (troca, forja, troca justa). */
  pick?: { label: (a: ArtifactInstance) => string; onPick: (a: ArtifactInstance) => void; can?: (a: ArtifactInstance) => boolean }
}) {
  const act = useGame((s) => s.shop)
  return (
    <ol className="lineup" data-pick={pick ? true : undefined}>
      {run.artifacts.map((artifact, i) => {
        const info = ARTIFACTS[artifact.id]
        return (
          <motion.li key={artifact.uid} layout={!isReduced()} className="perk" data-rarity={info.rarity}>
            <ArtifactIcon id={artifact.id} />
            <div className="perk-text">
              <strong>{info.name}{artifact.level > 1 && <em className="level"> +</em>}</strong>
              <span>{info.text}{artifact.level > 1 && ' Valores dobrados pela Forja.'}</span>
            </div>
            {pick && <Button size="sm" tone="select" disabled={pick.can ? !pick.can(artifact) : false} onClick={() => { pick.onPick(artifact) }}>{pick.label(artifact)}</Button>}
            {tools && !pick && (
              <div className="perk-tools">
                <button type="button" className="nudge" data-up aria-label={`${info.name}: contar antes`} title="Contar antes" disabled={i === 0} onClick={() => { play('select'); report(act({ t: 'shift', uid: artifact.uid, by: -1 })) }}><PixelIcon name="arrow" /></button>
                <button type="button" className="nudge" aria-label={`${info.name}: contar depois`} title="Contar depois" disabled={i === run.artifacts.length - 1} onClick={() => { play('select'); report(act({ t: 'shift', uid: artifact.uid, by: 1 })) }}><PixelIcon name="arrow" /></button>
                <button type="button" className="sell" onClick={() => { play('button'); report(act({ t: 'sell', uid: artifact.uid })) }} aria-label={`Vender ${info.name} por ${coins(sellValue(artifact))}`}>
                  Vender<span><PixelIcon name="coin" />{sellValue(artifact)}</span>
                </button>
              </div>
            )}
          </motion.li>
        )
      })}
      {!pick && run.artifactSlots > run.artifacts.length && <li className="perk-empty">{plural(run.artifactSlots - run.artifacts.length, 'espaço livre', 'espaços livres')}</li>}
    </ol>
  )
}

/** Poderes guardados para as próximas rodadas. */
function Hand({ run }: { run: ArcadeRun }) {
  return (
    <ul className="hand-row" aria-label={`Poderes guardados, ${run.consumables.length} de ${run.consumableSlots}`}>
      {Array.from({ length: run.consumableSlots }, (_, i) => {
        const id = run.consumables[i]
        return id
          ? <li key={i} title={`${CONSUMABLES[id].name}: ${CONSUMABLES[id].text}`}><ConsumableIcon id={id} /><span>{CONSUMABLES[id].name}</span></li>
          : <li key={i} data-empty aria-label="Espaço livre">Livre</li>
      })}
    </ul>
  )
}

function Purse({ run }: { run: ArcadeRun }) {
  return <p className="purse purse-small"><PixelIcon name="coin" /><strong>{run.coins}</strong><span>{run.coins === 1 ? 'moeda' : 'moedas'}</span></p>
}

/* ---------- Recompensa ---------- */

function optionView(run: ArcadeRun, option: RewardOption): { icon: ReactNode; title: string; text: string } {
  switch (option.kind) {
    case 'coins': return { icon: <PixelIcon name="coins" />, title: `${option.amount} moedas`, text: 'Para gastar na loja logo a seguir.' }
    case 'slot': return { icon: <PixelIcon name="gem" />, title: 'Espaço de artefato', text: `A fileira passa a ter ${run.artifactSlots + 1} espaços.` }
    case 'consumable-slot': return { icon: <PixelIcon name="pouch" />, title: 'Espaço de poder', text: `Você passa a guardar ${run.consumableSlots + 1} poderes.` }
    case 'consumable': return { icon: <ConsumableIcon id={option.id} />, title: CONSUMABLES[option.id].name, text: CONSUMABLES[option.id].text }
    case 'enchant': return { icon: <PixelIcon name="rune" />, title: `${ENCHANTS[option.enchant].name}: ${runCardName(run, option.cardId)}`, text: ENCHANTS[option.enchant].text }
    case 'artifact': return { icon: <PixelIcon name="crown" />, title: 'Artefato raro', text: 'Escolha um dos dois.' }
  }
}

export function RewardDialog({ run, onQuit }: { run: ArcadeRun; onQuit: () => void }) {
  const choose = useGame((s) => s.reward)
  const offer = run.reward
  // Artefato escolhido com a fileira cheia: falta dizer qual sai.
  const [swap, setSwap] = useState<{ index: number; id: ArtifactId } | null>(null)
  if (!offer) return null
  const full = run.artifacts.length >= run.artifactSlots
  const pickArtifact = (index: number, id: ArtifactId) => {
    if (full) setSwap({ index, id })
    else report(choose(index, { artifact: id }))
  }
  const boss = offer.boss
  return (
    <Dialog title={boss ? 'Chefe derrotado' : `Rodada ${run.round} vencida`} tone="reward" wide className="outcome shop reward">
      <div className="dialog-scroll">
        {run.earnings && (
          <div className="shop-head">
            <Settle lines={run.earnings.lines} coins={run.coins} gained={run.earnings.total} />
          </div>
        )}
        <p className="compare">{formatNumber(run.lastRoundScore)} pontos na rodada. Total da corrida: {formatNumber(run.totalScore)}</p>
        {swap
          ? (
            <>
              <h3>Sua fileira está cheia <small>Escolha o artefato que sai para {ARTIFACTS[swap.id].name} entrar. Ele é vendido pela metade do preço.</small></h3>
              <Lineup run={run} pick={{ label: (a) => `Trocar, +${sellValue(a)}`, onPick: (a) => { report(choose(swap.index, { artifact: swap.id, replace: a.uid })) } }} />
              <div className="actions"><Button onClick={() => { setSwap(null) }}>Voltar às recompensas</Button></div>
            </>
          )
          : (
            <>
              <h3>{boss ? 'Escolha uma recompensa grande' : 'Escolha uma recompensa'}</h3>
              <ul className="stock rewards">
                {offer.options.map((option, i) => {
                  if (option.kind === 'artifact') {
                    return option.ids.map((id) => (
                      <li key={`${i}-${id}`}>
                        <article className="ware" data-kind="artifact" data-rarity={ARTIFACTS[id].rarity}>
                          <div className="ware-art"><ArtifactIcon id={id} /></div>
                          <strong>{ARTIFACTS[id].name}</strong>
                          <span>{ARTIFACTS[id].text}</span>
                          <small>{`Artefato ${RARITY_NAME[ARTIFACTS[id].rarity].toLowerCase()}`}</small>
                          <Button size="sm" tone="primary" onClick={() => { pickArtifact(i, id) }}>Pegar</Button>
                        </article>
                      </li>
                    ))
                  }
                  const view = optionView(run, option)
                  return (
                    <li key={i}>
                      <article className="ware" data-kind={option.kind}>
                        <div className="ware-art">{view.icon}</div>
                        <strong>{view.title}</strong>
                        <span>{view.text}</span>
                        <Button size="sm" tone="primary" data-autofocus={i === 0 || undefined} onClick={() => { report(choose(i)) }}>Pegar</Button>
                      </article>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
      </div>
      <div className="actions shop-actions">
        <Button onClick={() => { report(choose(null)) }}>Pular recompensa</Button>
        <Button onClick={onQuit}>Salvar e sair</Button>
      </div>
    </Dialog>
  )
}

/* ---------- Loja ---------- */

export function ShopDialog({ run, onQuit }: { run: ArcadeRun; onQuit: () => void }) {
  const act = useGame((s) => s.shop)
  const navigate = useUi((s) => s.navigate)
  const [swap, setSwap] = useState<number | null>(null)
  const shop = run.shop
  if (!shop) return null
  const price = rerollPrice(run)
  const buy = (index: number) => {
    const refusal = canBuy(run, index)
    if (refusal === 'full' && shop.items[index]?.kind === 'artifact') setSwap(index)
    else report(act({ t: 'buy', index }))
  }
  const swapping = swap === null ? null : shop.items[swap]
  return (
    <Dialog title="Loja" tone="reward" wide className="outcome shop shop-floor">
      <div className="shop-top">
        <span className="shop-keeper" aria-hidden="true"><i className="thread" /><DealerPortrait scale={1} /></span>
        <Purse run={run} />
      </div>
      <div className="dialog-scroll">
        {swapping?.kind === 'artifact' && swap !== null
          ? (
            <section className="shop-swap">
              <h3>Sua fileira está cheia</h3>
              <p className="note">Escolha o artefato que sai para {ARTIFACTS[swapping.id].name} entrar. Ele é vendido pela metade do preço.</p>
              <Lineup run={run} pick={{
                label: (a) => `Trocar, +${sellValue(a)}`,
                can: (a) => canBuy(run, swap, a.uid) === null,
                onPick: (a) => { report(act({ t: 'buy', index: swap, replace: a.uid })); setSwap(null) },
              }} />
              <div className="actions"><Button onClick={() => { setSwap(null) }}>Voltar à loja</Button></div>
            </section>
          )
          : (
            <div className="shop-columns">
              <section>
                <h3>À venda{run.blackMarket && <small>Mercado negro: mais raros, 2 moedas a mais</small>}</h3>
                <ul className="stock">
                  {shop.items.map((item, i) => (
                    <motion.li
                      key={`${shop.rerolls}-${i}`}
                      data-wide={item.kind !== 'artifact' || undefined}
                      initial={isReduced() ? false : { rotateY: 90, y: 24 }}
                      animate={{ rotateY: 0, y: 0 }}
                      transition={{ type: 'spring', stiffness: 230, damping: 19, delay: 0.08 + i * 0.07 }}
                    >
                      <Ware run={run} item={item} index={i} onBuy={() => { buy(i) }} />
                    </motion.li>
                  ))}
                </ul>
              </section>
              <section className="shop-mine">
                <h3>Seus artefatos<small>{run.artifacts.length} de {run.artifactSlots}, contam de cima para baixo</small></h3>
                <Lineup run={run} tools />
                <h3>Seus poderes<small>{run.consumables.length} de {run.consumableSlots}</small></h3>
                <Hand run={run} />
              </section>
            </div>
          )}
      </div>
      <div className="actions shop-actions">
        <Button onClick={onQuit}>Salvar e sair</Button>
        <Button tone="select" icon={<PixelIcon name="restart" />} disabled={run.coins < price} aria-label={`Trocar estoque por ${coins(price)}`} onClick={() => { report(act({ t: 'reroll' })) }}>
          Trocar estoque<span className="price"><PixelIcon name="coin" />{price}</span>
        </Button>
        <Button tone="primary" size="lg" data-autofocus onClick={() => { navigate('game', () => { report(act({ t: 'leave' })) }) }}>
          Próxima rodada
        </Button>
      </div>
    </Dialog>
  )
}

function Ware({ run, item, index, onBuy }: { run: ArcadeRun; item: ShopItem; index: number; onBuy: () => void }) {
  const refusal = canBuy(run, index)
  // Fileira cheia não trava a compra: abre a troca.
  const blocked = refusal !== null && !(refusal === 'full' && item.kind === 'artifact')
  const label = item.sold ? 'Vendido' : blocked ? REFUSAL[refusal] : refusal === 'full' ? 'Trocar' : 'Comprar'
  const view = item.kind === 'artifact'
    ? { icon: <ArtifactIcon id={item.id} />, title: ARTIFACTS[item.id].name, text: ARTIFACTS[item.id].text, tag: `Artefato ${RARITY_NAME[ARTIFACTS[item.id].rarity].toLowerCase()}` }
    : item.kind === 'consumable'
      ? { icon: <ConsumableIcon id={item.id} />, title: CONSUMABLES[item.id].name, text: CONSUMABLES[item.id].text, tag: 'Poder, um uso' }
      : { icon: <PixelIcon name="rune" />, title: `${ENCHANTS[item.enchant].name}: ${runCardName(run, item.cardId)}`, text: ENCHANTS[item.enchant].text, tag: 'Encantamento de carta' }
  return (
    <article className="ware" data-kind={item.kind} data-rarity={item.kind === 'artifact' ? ARTIFACTS[item.id].rarity : undefined} data-sold={item.sold || undefined}>
      <div className="ware-art">{view.icon}</div>
      <strong>{view.title}</strong>
      <span>{view.text}</span>
      <small>{view.tag}</small>
      <Button size="sm" tone={blocked ? 'quiet' : 'primary'} disabled={blocked} onClick={onBuy} aria-label={`${label}: ${view.title}, ${coins(item.price)}`}>
        {label}{!item.sold && <span className="price"><PixelIcon name="coin" />{item.price}</span>}
      </Button>
    </article>
  )
}

/**
 * Acerto de contas da rodada: cada linha do recibo entra com o som de uma
 * moeda, a bolsa vai somando, e no fim ela estoura em moedas.
 */
function Settle({ lines, coins: total, gained }: { lines: readonly { label: string; value: number }[]; coins: number; gained: number }) {
  const [step, setStep] = useState(() => (isReduced() ? lines.length : 0))
  const purse = useRef<HTMLParagraphElement>(null)
  const count = lines.length
  useEffect(() => {
    if (isReduced()) return
    const timers = Array.from({ length: count }, (_, i) => setTimeout(() => { setStep(i + 1); play('gain', 3 + i * 3) }, 420 + i * 360))
    timers.push(setTimeout(() => {
      play('reward')
      const box = purse.current?.getBoundingClientRect()
      if (!box) return
      const css = getComputedStyle(document.documentElement)
      burst({ x: box.left + 40, y: box.top + box.height / 2, count: 26, colors: [css.getPropertyValue('--reward'), '#fff6dc', css.getPropertyValue('--reward-deep')], speed: 300, size: 8, life: 0.8, gravity: 520, angle: -Math.PI / 2, spread: Math.PI })
      purse.current?.animate([{ scale: 1.15, rotate: '-2deg' }, { scale: 1, rotate: '0deg' }], { duration: 420, easing: 'cubic-bezier(0.3, 1.8, 0.5, 1)' })
    }, 420 + count * 360 + 120))
    return () => { timers.forEach(clearTimeout) }
  }, [count])
  const pending = lines.slice(step).reduce((sum, l) => sum + l.value, 0)
  const shown = total - pending
  return (
    <>
      <dl className="receipt" aria-label="Moedas ganhas">
        {lines.map((l, i) => <div key={l.label} data-on={i < step || undefined}><dt>{l.label}</dt><dd>{l.value >= 0 ? '+' : '−'}{Math.abs(l.value)}</dd></div>)}
      </dl>
      <p ref={purse} className="purse" aria-live="polite" data-done={step >= count || undefined}>
        <PixelIcon name="coin" /><strong><CountUp value={shown} from={total - gained} duration={0.3} /></strong><span>{total === 1 ? 'moeda' : 'moedas'}<small>+{gained} nesta rodada</small></span>
      </p>
    </>
  )
}

/* ---------- Evento ---------- */

export function EventDialog({ run, onQuit }: { run: ArcadeRun; onQuit: () => void }) {
  const resolve = useGame((s) => s.encounter)
  const navigate = useUi((s) => s.navigate)
  const [target, setTarget] = useState<number | null>(null)
  const event = run.event
  if (!event) return null
  const info = ENCOUNTERS[event.id]
  const go = (accept: boolean, choice = {}) => { navigate('game', () => { report(resolve(accept, choice)) }) }
  const picks = event.id === 'forge' || event.id === 'exchange'
  const detail = (() => {
    switch (event.id) {
      case 'pact': return `Cartas amaldiçoadas: ${event.cardIds.map((id) => runCardName(run, id)).join(' e ')}.`
      case 'blessing': return `Carta abençoada: ${runCardName(run, event.cardIds[0] ?? 0)}.`
      case 'bargain': return event.artifact ? `${ARTIFACTS[event.artifact].name} por ${coins(event.price)}.` : ''
      default: return ''
    }
  })()
  return (
    <Dialog title={info.name} tone="plain" wide className="outcome shop event">
      <div className="dialog-scroll">
        <p className="event-text">{info.text}</p>
        {detail && <p className="note">{detail}</p>}
        {event.artifact && (event.id === 'crown-for-slot' || event.id === 'trade' || event.id === 'bargain') && (
          <article className="ware event-ware" data-kind="artifact" data-rarity={ARTIFACTS[event.artifact].rarity}><div className="ware-art"><ArtifactIcon id={event.artifact} /></div><strong>{ARTIFACTS[event.artifact].name}</strong><span>{ARTIFACTS[event.artifact].text}</span><small>{`Artefato ${RARITY_NAME[ARTIFACTS[event.artifact].rarity].toLowerCase()}`}</small></article>
        )}
        <div className="shop-bar"><Purse run={run} /><Hand run={run} /></div>
        {event.id === 'forge' && (
          <>
            <h3>{target === null ? 'Escolha o artefato que será aprimorado' : 'Agora o que será derretido'}</h3>
            <Lineup run={run} pick={target === null
              ? { label: () => 'Aprimorar', can: (a) => a.level === 1, onPick: (a) => { setTarget(a.uid) } }
              : { label: (a) => (a.uid === target ? 'Escolhido' : 'Derreter'), can: (a) => a.uid !== target, onPick: (a) => { go(true, { target, sacrifice: a.uid }) } }} />
          </>
        )}
        {event.id === 'exchange' && (
          <>
            <h3>Escolha o artefato que sai</h3>
            <Lineup run={run} pick={{
              label: (a) => { const to = exchangeFor(run, a.uid); return to ? `Vira ${ARTIFACTS[to].name}` : 'Sem troca' },
              can: (a) => exchangeFor(run, a.uid) !== null,
              onPick: (a) => { go(true, { target: a.uid }) },
            }} />
          </>
        )}
      </div>
      <div className="actions shop-actions">
        {!picks && <Button tone="primary" size="lg" data-autofocus onClick={() => { go(true) }}>{info.accept}</Button>}
        <Button size="lg" data-autofocus={picks || undefined} onClick={() => { go(false) }}>Recusar</Button>
        <Button onClick={onQuit}>Salvar e sair</Button>
      </div>
    </Dialog>
  )
}

/* ---------- Resumo ---------- */

export function RunSummary({ run, best, previousBest, award, stuck, onQuit }: { run: ArcadeRun; best: boolean; previousBest: number; award: Award | null; stuck?: boolean | undefined; onQuit: () => void }) {
  const navigate = useUi((s) => s.navigate)
  const notify = useUi((s) => s.notify)
  const endless = useGame((s) => s.endless)
  const won = run.victory
  const start = (seed?: string) => { navigate('game', () => { useGame.getState().startArcade(seed, run.deck, run.difficulty) }) }
  const copy = () => {
    void navigator.clipboard?.writeText(run.seed).then(() => { notify('Seed copiada', 'info') }, () => { notify(`Seed: ${run.seed}`, 'info') })
  }
  const reason = run.end?.reason === 'gave-up' ? 'Você encerrou a corrida.' : stuck ? 'A mesa travou sem saída.' : run.end?.won === false ? 'A rodada acabou antes da meta.' : null
  const title = !won ? 'Fim da corrida' : run.endless ? 'Fim do infinito' : 'Corrida vencida!'
  return (
    <Dialog title={title} tone={won ? 'reward' : 'danger'} wide className="outcome run-summary">
      <div className="dialog-scroll">
        <p className="final-score"><CountUp value={run.totalScore} from={0} duration={1} /><span>pontos</span></p>
        <p className="compare" data-best={best || undefined}>
          {best && <PixelIcon name="trophy" />}
          {best ? `Seu recorde no ${DECKS[run.deck].name}, ${DIFFICULTIES[run.difficulty].name}` : `Seu recorde aqui tem ${formatNumber(previousBest)} pontos`}
        </p>
        {reason && <p className="note">{reason}</p>}
        {award && <XpSummary award={award} />}
        <dl className="facts">
          <div><dt>Rodada</dt><dd>{run.endless ? `${MAIN_ROUNDS} + ${run.round - MAIN_ROUNDS}` : `${Math.min(run.round, MAIN_ROUNDS)}/${MAIN_ROUNDS}`}</dd></div>
          <div><dt>Melhor sequência</dt><dd>{formatNumber(run.stats.bestSequence)}</dd></div>
          <div><dt>Maior cascata</dt><dd>{run.stats.bestCascade}</dd></div>
          <div><dt>Sequências</dt><dd>{run.stats.sequences}</dd></div>
          <div><dt>Poderes usados</dt><dd>{run.stats.consumablesUsed}</dd></div>
          <div><dt>Maior mult</dt><dd>×{formatNumber(Math.round(run.stats.maxMult * 10) / 10)}</dd></div>
        </dl>
        {run.artifacts.length > 0 && (
          <>
            <h3 className="guide-title">Artefatos da corrida</h3>
            <ul className="build-row">
              {run.artifacts.map((a) => <li key={a.uid} title={ARTIFACTS[a.id].text}><ArtifactIcon id={a.id} /><span>{ARTIFACTS[a.id].name}{a.level > 1 ? ' +' : ''}</span></li>)}
            </ul>
          </>
        )}
        <p className="seed-line">
          <span>Seed <code>{run.seed}</code>, baralho {DECKS[run.deck].name}, {DIFFICULTIES[run.difficulty].name}</span>
          <Button size="sm" icon={<PixelIcon name="copy" />} onClick={copy}>Copiar seed</Button>
        </p>
      </div>
      <div className="stack">
        {won && !run.endless && run.end?.reason === 'victory' && (
          <Button tone="reward" size="lg" icon={<PixelIcon name="flame" />} onClick={endless}>Seguir no infinito<small>Metas crescem 40% a cada rodada</small></Button>
        )}
        <Button tone="primary" size="lg" data-autofocus onClick={() => { start() }}>Nova corrida</Button>
        <Button tone="select" icon={<PixelIcon name="restart" />} onClick={() => { start(run.seed) }}>Repetir esta seed</Button>
        <Button onClick={onQuit}>Menu</Button>
      </div>
    </Dialog>
  )
}
