import { motion } from 'motion/react'
import { PERK_SLOTS, PERKS, POWERS, RARITY_NAME } from '../../modes/arcade/catalog'
import { powerSlots } from '../../modes/arcade/mode'
import { canBuy, earned, rerollPrice, sellPrice, type ShopRefusal } from '../../modes/arcade/run'
import type { ArcadeRun, PerkId, PowerId, ShopItem } from '../../modes/arcade/types'
import { useGame, type Outcome } from '../../store/gameStore'
import { isReduced } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { formatNumber, plural } from '../../utils/format'
import { ItemIcon, PerkIcon, PowerIcon } from '../game/arcadeIcons'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { PixelIcon } from '../ui/PixelIcon'

const REFUSAL: Record<ShopRefusal, string> = { coins: 'Moedas insuficientes', full: 'Sem espaço livre', sold: 'Vendido' }
const coins = (n: number) => plural(n, 'moeda', 'moedas')

/** Loja entre rodadas: moedas da rodada, a fileira de talentos e o estoque. */
export function ShopDialog({ outcome, onQuit }: { outcome: Extract<Outcome, { kind: 'arcade' }>; onQuit: () => void }) {
  const { run, roundScore } = outcome
  const act = useGame((s) => s.shop)
  const navigate = useUi((s) => s.navigate)
  const shop = run.shop
  const earnings = run.earnings
  if (!shop || !earnings) return null
  const price = rerollPrice(shop, run.difficulty)
  const lines = [
    { label: 'Rodada vencida', value: earnings.round },
    { label: 'Movimentos que sobraram', value: earnings.moves },
    { label: 'Juros sobre o que você guardou', value: earnings.interest },
    { label: 'Objetivo especial', value: earnings.objective },
  ].filter((l) => l.value > 0)

  return (
    <Dialog title={`Rodada ${run.round} vencida`} tone="reward" wide className="outcome shop">
      <div className="dialog-scroll">
        <p className="compare">
          {roundScore > 0 && `${formatNumber(roundScore)} pontos na rodada. `}Total da corrida: {formatNumber(run.totalScore)}
        </p>
        <div className="shop-head">
          <dl className="receipt" aria-label="Moedas ganhas">
            {lines.map((l) => <div key={l.label}><dt>{l.label}</dt><dd>+{l.value}</dd></div>)}
          </dl>
          <p className="purse" aria-live="polite">
            <PixelIcon name="coin" /><strong>{formatNumber(run.coins)}</strong><span>{run.coins === 1 ? 'moeda' : 'moedas'}<small>+{earned(earnings)} nesta rodada</small></span>
          </p>
        </div>

        <h3>Sua fileira <small>{run.perks.length}/{PERK_SLOTS}. A conta passa da esquerda para a direita.</small></h3>
        <Lineup run={run} onShift={(index, by) => { act({ t: 'shift', index, by }) }} onSell={(index) => { act({ t: 'sell', index }) }} />

        <h3>À venda</h3>
        <ul className="stock">
          {shop.items.map((item, i) => (
            <motion.li
              key={`${shop.rerolls}-${i}`}
              initial={isReduced() ? false : { rotateY: 90, y: 24 }}
              animate={{ rotateY: 0, y: 0 }}
              transition={{ type: 'spring', stiffness: 230, damping: 19, delay: 0.08 + i * 0.07 }}
            >
              <Ware run={run} item={item} index={i} onBuy={() => { act({ t: 'buy', index: i }) }} />
            </motion.li>
          ))}
        </ul>
      </div>
      <div className="actions shop-actions">
        <Button tone="select" icon={<PixelIcon name="restart" />} disabled={run.coins < price} aria-label={`Trocar estoque por ${coins(price)}`} onClick={() => { act({ t: 'reroll' }) }}>
          Trocar estoque · {price}
        </Button>
        <Button tone="primary" size="lg" data-autofocus onClick={() => { navigate('game', () => { act({ t: 'leave' }) }) }}>
          Próxima rodada
        </Button>
        <Button onClick={onQuit}>Salvar e sair</Button>
      </div>
    </Dialog>
  )
}

function Lineup({ run, onShift, onSell }: { run: ArcadeRun; onShift: (i: number, by: -1 | 1) => void; onSell: (i: number) => void }) {
  return (
    <ol className="lineup">
      {Array.from({ length: PERK_SLOTS }, (_, i) => {
        const perk = run.perks[i]
        if (!perk) return <li key={`empty-${i}`} className="lineup-empty" aria-label="Espaço livre"><span>Livre</span></li>
        const info = PERKS[perk]
        // Sem a bolsa, um poder some ao vender: avisa no rótulo.
        const losesPower = perk === 'silkPouch' && run.powers.length > powerSlots(run.perks.filter((p) => p !== perk))
        return (
          <motion.li key={perk} layout={!isReduced()} className="perk-card" data-rarity={info.rarity}>
            <PerkIcon id={perk} />
            <strong>{info.name}</strong>
            <span>{info.text}</span>
            <small>{RARITY_NAME[info.rarity]}</small>
            <div className="perk-tools">
              <Button size="sm" icon={<PixelIcon name="arrow" />} className="flip-x" aria-label={`Mover ${info.name} para a esquerda`} disabled={i === 0} onClick={() => { onShift(i, -1) }} />
              <Button size="sm" tone="danger" onClick={() => { onSell(i) }} aria-label={`Vender ${info.name} por ${coins(sellPrice(perk))}${losesPower ? ', e perder o poder do espaço extra' : ''}`}>
                Vender +{sellPrice(perk)}
              </Button>
              <Button size="sm" icon={<PixelIcon name="arrow" />} aria-label={`Mover ${info.name} para a direita`} disabled={i === run.perks.length - 1} onClick={() => { onShift(i, 1) }} />
            </div>
          </motion.li>
        )
      })}
    </ol>
  )
}

function Ware({ run, item, index, onBuy }: { run: ArcadeRun; item: ShopItem; index: number; onBuy: () => void }) {
  const refusal = canBuy(run, index)
  const perk = item.kind === 'perk' ? PERKS[item.id as PerkId] : null
  const info = perk ?? POWERS[item.id as PowerId]
  return (
    <article className="ware" data-kind={item.kind} data-rarity={perk?.rarity} data-sold={item.sold || undefined}>
      {item.kind === 'perk' ? <ItemIcon item={item} /> : <PowerIcon id={item.id as PowerId} />}
      <strong>{info.name}</strong>
      <span>{info.text}</span>
      <small>{perk ? `Talento ${RARITY_NAME[perk.rarity].toLowerCase()}` : 'Poder, um uso'}</small>
      <Button size="sm" tone={refusal ? 'quiet' : 'primary'} disabled={refusal !== null} onClick={onBuy}
        aria-label={item.sold ? `${info.name}: vendido` : `Comprar ${info.name} por ${coins(item.price)}`}>
        {item.sold ? 'Vendido' : refusal ? `${REFUSAL[refusal]} · ${item.price}` : <><PixelIcon name="coin" />Comprar por {item.price}</>}
      </Button>
    </article>
  )
}
