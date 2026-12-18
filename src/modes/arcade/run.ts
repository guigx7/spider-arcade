import { createRng, pickOne, shuffled, type Rng } from '../../game/rng.ts'
import {
  COINS, DIFFICULTIES, MODIFIERS, PERK_IDS, PERK_SLOTS, PERKS, POWER_IDS, POWER_PRICE, PRICES, REROLL_PRICE, ROUNDS, TOTAL_ROUNDS, type RoundSpec,
} from './catalog.ts'
import { objectiveProgress, powerSlots } from './mode.ts'
import type {
  ArcadeDifficulty, ArcadeRoundConfig, ArcadeRun, ArcadeSnapshot, Earnings, ModifierId, Objective, PerkId, Rarity, Shop, ShopItem,
} from './types.ts'

/** Progressão entre rodadas. Tudo deriva da seed da corrida, então uma corrida é reproduzível. */

export function startRun(seed: string, difficulty: ArcadeDifficulty = 'normal'): ArcadeRun {
  const rules = DIFFICULTIES[difficulty]
  const rng = createRng(`${seed}:starter`)
  const powers = shuffled(POWER_IDS, rng).slice(0, rules.starterPowers)
  return {
    seed, difficulty, round: 1, perks: [], powers, coins: rules.coins,
    totalScore: 0, bestCombo: 0, runsCompleted: 0, phase: 'playing', shop: null, earnings: null,
  }
}

/** Meta e movimentos de uma rodada na dificuldade escolhida. */
export function roundSpec(round: number, difficulty: ArcadeDifficulty): RoundSpec {
  const spec = ROUNDS[round - 1]
  if (!spec) throw new Error(`Rodada inexistente: ${round}`)
  const rules = DIFFICULTIES[difficulty]
  return { suits: spec.suits, target: Math.round((spec.target * rules.target) / 100) * 100, moveLimit: spec.moveLimit + rules.moves }
}

function pickObjective(seed: string, round: number): Objective {
  const rng = createRng(`${seed}:objective:${round}`)
  const late = round > 4
  const pool: Objective[] = [
    { id: 'combo', goal: late ? 9 : 6 },
    { id: 'reveal', goal: late ? 18 : 12 },
    { id: 'empty', goal: late ? 2 : 1 },
    { id: 'spare', goal: late ? 20 : 15 },
    { id: 'purist', goal: 1 },
    { id: 'patient', goal: 2 },
  ]
  // Com quatro naipes uma sequência cedo é pura sorte.
  return pickOne(ROUNDS[round - 1]?.suits === 4 ? pool.slice(0, 5) : pool, rng)
}

function pickModifier(seed: string, round: number, early: boolean): ModifierId {
  if (round === 1 && !early) return 'none'
  const ids = (Object.keys(MODIFIERS) as ModifierId[]).filter((id) => id !== 'none')
  // Embaralhar uma vez por corrida evita repetir modificador.
  return shuffled(ids, createRng(`${seed}:modifiers`))[(round - (early ? 1 : 2)) % ids.length] as ModifierId
}

export function roundConfig(run: ArcadeRun): ArcadeRoundConfig {
  const spec = roundSpec(run.round, run.difficulty)
  const modifier = pickModifier(run.seed, run.round, DIFFICULTIES[run.difficulty].earlyModifiers)
  const objective = pickObjective(run.seed, run.round)
  return {
    ...spec, seed: `${run.seed}:round:${run.round}`, round: run.round, modifier,
    // "Sem poderes" sob Eclipse seria automático.
    objective: modifier === 'eclipse' && objective.id === 'purist' ? { id: 'combo', goal: 7 } : objective,
    perks: run.perks, powers: run.powers, runsBefore: run.runsCompleted, coins: run.coins,
  }
}

/* ---------- Loja ---------- */

export const sellPrice = (perk: PerkId): number => Math.max(1, Math.floor(PRICES[PERKS[perk].rarity] / 2))
export const rerollPrice = (shop: Shop, difficulty: ArcadeDifficulty): number => REROLL_PRICE + DIFFICULTIES[difficulty].markup + shop.rerolls

/** 60% comum, 30% incomum, 10% rara; se a raridade acabou, vale qualquer uma. */
function rollRarity(rng: Rng): Rarity {
  const r = rng()
  return r < 0.6 ? 'common' : r < 0.9 ? 'uncommon' : 'rare'
}

function stock(run: ArcadeRun, rerolls: number): Shop {
  const rng = createRng(`${run.seed}:shop:${run.round}:${rerolls}`)
  const markup = DIFFICULTIES[run.difficulty].markup
  const free = PERK_IDS.filter((id) => !run.perks.includes(id))
  const perks: PerkId[] = []
  for (let i = 0; i < 3 && perks.length < free.length; i++) {
    const rarity = rollRarity(rng)
    const left = free.filter((id) => !perks.includes(id))
    const same = left.filter((id) => PERKS[id].rarity === rarity)
    perks.push(pickOne(same.length > 0 ? same : left, rng))
  }
  const items: ShopItem[] = [
    ...perks.map((id): ShopItem => ({ kind: 'perk', id, price: PRICES[PERKS[id].rarity] + markup, sold: false })),
    ...[0, 1].map((): ShopItem => ({ kind: 'power', id: pickOne(POWER_IDS, rng), price: POWER_PRICE + markup, sold: false })),
  ]
  return { items, rerolls }
}

/** Moedas da rodada: base, sobra de movimentos, juros sobre o que estava guardado e objetivo. */
export function earningsFor(run: ArcadeRun, config: ArcadeRoundConfig, final: ArcadeSnapshot): Earnings {
  return {
    round: COINS.round,
    moves: Math.min(COINS.movesCap, Math.floor(final.arcade.movesLeft / COINS.perMoves)),
    interest: Math.min(DIFFICULTIES[run.difficulty].interestCap, Math.floor(run.coins / COINS.interestPer)),
    objective: objectiveProgress(config, final).done ? COINS.objective : 0,
  }
}
export const earned = (e: Earnings): number => e.round + e.moves + e.interest + e.objective

/** Fecha a rodada: acumula resultados e abre a loja (ou encerra). */
export function finishRound(run: ArcadeRun, config: ArcadeRoundConfig, final: ArcadeSnapshot, won: boolean): ArcadeRun {
  const next: ArcadeRun = {
    ...run,
    powers: final.arcade.powers,
    totalScore: run.totalScore + final.score,
    bestCombo: Math.max(run.bestCombo, final.arcade.bestCombo),
    runsCompleted: run.runsCompleted + final.table.completed.length,
  }
  if (!won) return { ...next, phase: 'lost' }
  if (run.round >= TOTAL_ROUNDS) return { ...next, phase: 'cleared' }
  const earnings = earningsFor(run, config, final)
  const paid = { ...next, coins: run.coins + earned(earnings) }
  return { ...paid, phase: 'shop', earnings, shop: stock(paid, 0) }
}

export type ShopRefusal = 'coins' | 'full' | 'sold'

/** Pode comprar? Devolve o motivo quando não pode. */
export function canBuy(run: ArcadeRun, index: number): ShopRefusal | null {
  const item = run.shop?.items[index]
  if (run.phase !== 'shop' || !item || item.sold) return 'sold'
  if (run.coins < item.price) return 'coins'
  if (item.kind === 'perk' ? run.perks.length >= PERK_SLOTS : run.powers.length >= powerSlots(run.perks)) return 'full'
  return null
}

export function buy(run: ArcadeRun, index: number): ArcadeRun {
  const item = run.shop?.items[index]
  if (!item || !run.shop || canBuy(run, index)) return run
  const items = run.shop.items.map((it, i) => (i === index ? { ...it, sold: true } : it))
  const owned = item.kind === 'perk'
    ? { perks: [...run.perks, item.id as PerkId] }
    : { powers: [...run.powers, item.id as ArcadeRun['powers'][number]] }
  return { ...run, ...owned, coins: run.coins - item.price, shop: { ...run.shop, items } }
}

export function sell(run: ArcadeRun, index: number): ArcadeRun {
  const perk = run.perks[index]
  if (run.phase !== 'shop' || !perk) return run
  const perks = run.perks.filter((_, i) => i !== index)
  // Sem a Bolsa de seda, o poder que não cabe mais volta ao saco.
  return { ...run, perks, powers: run.powers.slice(0, powerSlots(perks)), coins: run.coins + sellPrice(perk) }
}

/** Troca um talento de lugar com o vizinho; a ordem muda a conta. */
export function shift(run: ArcadeRun, index: number, by: -1 | 1): ArcadeRun {
  const to = index + by
  if (run.phase !== 'shop' || to < 0 || to >= run.perks.length) return run
  const perks = [...run.perks]
  ;[perks[index], perks[to]] = [perks[to] as PerkId, perks[index] as PerkId]
  return { ...run, perks }
}

export function reroll(run: ArcadeRun): ArcadeRun {
  if (run.phase !== 'shop' || !run.shop || run.coins < rerollPrice(run.shop, run.difficulty)) return run
  return { ...run, coins: run.coins - rerollPrice(run.shop, run.difficulty), shop: stock(run, run.shop.rerolls + 1) }
}

export function leaveShop(run: ArcadeRun): ArcadeRun {
  if (run.phase !== 'shop') return run
  return { ...run, phase: 'playing', shop: null, earnings: null, round: run.round + 1 }
}
