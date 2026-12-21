import { RANKS, RUN_LENGTH } from '../../game/constants.ts'
import { createRng, pickOne, shuffled, type Rng } from '../../game/rng.ts'
import { solve } from '../../game/solver.ts'
import type { Suit } from '../../game/types.ts'
import {
  actOf, BOARD_CANDIDATES, BOARD_CANDIDATES_MAX, BOARD_SEARCH, CONTENT_VERSION, DECKS, DIFFICULTIES, ECONOMY, ENDLESS_GROWTH, EVENT_ROUNDS,
  isBossRound, MAIN_ROUNDS, MAX_ARTIFACT_SLOTS, MAX_CONSUMABLE_SLOTS, PROVEN_SHARE, RARITY_WEIGHT, ROUNDS, SCHEMA_VERSION, SHOP_ARTIFACTS, SYNERGY_PULL, type RoundSpec,
} from './balance.ts'
import { ARTIFACT_IDS, ARTIFACTS, owns } from './artifacts.ts'
import { cardIdOf, selectSets } from './board.ts'
import {
  ACT_BOSSES, BARGAIN_DISCOUNT, BLACK_MARKET_MARKUP, BLESSING_BOOST, BOSS_IDS, CONSUMABLE_IDS, ENCOUNTER_IDS, GOOD_ENCHANTS,
  MODEST_ENCHANTS, OBJECTIVE_IDS, PACT_COINS, WAGER_COINS, WEAVER_RULES, WEAVER_TARGET,
} from './content.ts'
import { enchantOf, isBoardCleared, roundMode } from './round.ts'
import type {
  ArcadeDeckId, ArcadeRun, ArtifactId, ArtifactInstance, BossId, BossRule, CardEnchant, DifficultyId, Earnings,
  Encounter, EncounterId, HeldConsumable, Objective, Rarity, RewardOffer, RewardOption, RoundConfig, RoundSnapshot, ShopItem, ShopState,
} from './types.ts'

/**
 * A corrida como máquina de estados: rodada → recompensa → loja → (evento) →
 * rodada. Toda escolha sorteada usa um fluxo próprio derivado da seed, e as
 * ofertas geradas ficam salvas na corrida: recarregar não muda nada.
 */

const stream = (run: Pick<ArcadeRun, 'seed'>, name: string, ...parts: (string | number)[]): Rng =>
  createRng([run.seed, name, ...parts].join(':'))

const deckOf = (run: Pick<ArcadeRun, 'deck'>): readonly Suit[] => DECKS[run.deck].sets
const ALL_CARDS = Array.from({ length: 8 * RUN_LENGTH }, (_, i) => i)

const EMPTY_STATS: ArcadeRun['stats'] = {
  sequences: 0, bestSequence: 0, maxMult: 1, consumablesUsed: 0, artifactsBought: 0, roundsWon: 0, bestCascade: 0, build: [], usedKinds: [], playMs: 0,
}

export function startRun(seed: string, deck: ArcadeDeckId = 'classic', difficulty: DifficultyId = 1, id = seed): ArcadeRun {
  const info = DECKS[deck]
  const curses = shuffled(ALL_CARDS, createRng(`${seed}:curses`)).slice(0, DIFFICULTIES[difficulty].startCurses)
  return {
    schema: SCHEMA_VERSION, content: CONTENT_VERSION, id, seed, deck, difficulty, round: 1, phase: 'round',
    coins: info.coins, totalScore: 0, artifacts: [], artifactSlots: info.artifactSlots, consumables: [...info.consumables],
    consumableSlots: info.consumableSlots, enchants: Object.fromEntries(curses.map((c) => [c, { id: 'cursed', uses: 0 }])),
    nextUid: 1, reward: null, shop: null, event: null, earnings: null, lastRoundScore: 0, blackMarket: false, nextTargetBoost: 0,
    wager: false, candidates: {}, stats: EMPTY_STATS, victory: false, endless: false, end: null,
  }
}

/* ---------- Rodadas ---------- */

export const isBoss = isBossRound

/** Chefe de cada ato, revelado desde o começo do ato para dar tempo de preparar. */
export function bossFor(run: Pick<ArcadeRun, 'seed'>, index: number): BossId | null {
  if (!isBossRound(index)) return null
  const act = actOf(index)
  if (act > ACT_BOSSES.length) return pickOne(BOSS_IDS, stream(run, 'boss', act))
  const first = pickOne(ACT_BOSSES[0] as readonly BossId[], stream(run, 'boss', 1))
  if (act === 1) return first
  const second = pickOne((ACT_BOSSES[1] as readonly BossId[]).filter((b) => b !== first), stream(run, 'boss', 2))
  return act === 2 ? second : 'weaver'
}

/** Regras do chefe; a Tecelã junta duas compatíveis, sorteadas pela seed. */
export function rulesFor(run: Pick<ArcadeRun, 'seed'>, index: number): BossRule[] {
  const boss = bossFor(run, index)
  if (!boss) return []
  if (boss !== 'weaver') return [boss]
  return shuffled(WEAVER_RULES, stream(run, 'weaver', index)).slice(0, 2)
}

/** Meta e tamanho da mesa, com dificuldade, infinito e penalidades aceitas. */
export function specFor(run: Pick<ArcadeRun, 'seed' | 'difficulty' | 'nextTargetBoost'>, index: number): RoundSpec {
  const last = ROUNDS[MAIN_ROUNDS - 1] as RoundSpec
  // O infinito joga a mesa cheia: os 8 conjuntos do baralho, um Spider de 2 naipes inteiro.
  const base = ROUNDS[index - 1] ?? { ...last, sets: 8, target: Math.floor(last.target * ENDLESS_GROWTH ** (index - MAIN_ROUNDS)), minSequences: index > MAIN_ROUNDS + 3 ? 5 : 4 }
  const weaver = bossFor(run, index) === 'weaver' ? WEAVER_TARGET : 1
  const factor = DIFFICULTIES[run.difficulty].target * weaver * (1 + run.nextTargetBoost)
  // Metas redondas: múltiplos de 10 até 1.000, de 50 acima.
  const step = base.target * factor >= 1000 ? 50 : 10
  return { ...base, target: Math.round((base.target * factor) / step) * step }
}

function pickObjective(run: ArcadeRun, index: number, spec: RoundSpec): Objective | null {
  if (isBossRound(index)) return null
  const hidden = spec.sets * RUN_LENGTH - spec.deals * spec.columns - spec.columns
  if (run.wager) return { id: 'clear-board', goal: 1 }
  const id = pickOne(OBJECTIVE_IDS, stream(run, 'objective', index))
  return { id, goal: id === 'reveal' ? Math.max(5, Math.floor(hidden * 0.7)) : 1 }
}

/** Conjuntos da mesa: escolhidos pela seed, preferindo os que têm carta encantada. */
export function setsFor(run: ArcadeRun, index: number): number[] {
  const spec = specFor(run, index)
  return selectSets(deckOf(run), spec.sets, spec.suits, run.enchants, stream(run, 'sets', index))
}

/**
 * Coluna presa do Carcereiro. Muda com o candidato, para a validação poder
 * trocar a coluna junto com a mesa. Se nenhum candidato com coluna presa tiver
 * prova, a rodada sai sem ela.
 */
const blockedFor = (run: ArcadeRun, index: number, rules: readonly BossRule[], columns: number, candidate: number): number | null => {
  if (!rules.includes('warden') || candidate >= BOARD_CANDIDATES) return null
  return (Math.floor(stream(run, 'warden', index)() * columns) + candidate) % columns
}

/** Pontos da solução que limpa a mesa desta rodada, ou null se a busca não achou uma. */
export function proveRound(config: RoundConfig): number | null {
  let state = roundMode.init(config)
  const path = solve(state.table, { ...BOARD_SEARCH, blocked: config.blocked })
  if (!path) return null
  // A prova vale no motor da rodada, com chefe, artefatos e encantamentos: é o que o jogador vai jogar.
  for (const action of path) {
    const result = roundMode.apply(config, state, action)
    if (!result.ok) return null
    state = result.state
  }
  return isBoardCleared(state) ? state.score : null
}

/**
 * Escolhe a mesa da rodada: a primeira com solução provada até limpar tudo, sem
 * gastar poder. A meta também entra na garantia: não passa de uma parte do que
 * essa solução pontua. Feito uma vez por rodada; o save guarda o candidato e o
 * teto, e a mesa volta igual.
 */
export function prepareRound(run: ArcadeRun): ArcadeRun {
  const { round } = run
  if (run.candidates[round] !== undefined) return run
  for (let candidate = 0; candidate < BOARD_CANDIDATES_MAX; candidate++) {
    const tried = { ...run, candidates: { ...run.candidates, [round]: candidate } }
    const score = proveRound(roundConfig(tried))
    if (score !== null) return { ...tried, caps: { ...run.caps, [round]: Math.floor((score * PROVEN_SHARE) / 10) * 10 } }
  }
  throw new Error(`Nenhuma mesa com solução para a rodada ${round}`)
}

/** Mão inicial da rodada: cada poder com uma chave única. */
const handOf = (run: ArcadeRun): HeldConsumable[] => run.consumables.map((id, i) => ({ key: `r${run.round}-${i}`, id }))

export function roundConfig(run: ArcadeRun): RoundConfig {
  const index = run.round
  const spec = specFor(run, index)
  const boss = bossFor(run, index)
  const rules = rulesFor(run, index)
  const sets = setsFor(run, index)
  const ids = sets.flatMap((set) => RANKS.map((rank) => cardIdOf(set, rank)))
  const enchants: Record<number, CardEnchant> = {}
  for (const id of ids) if (run.enchants[id]) enchants[id] = run.enchants[id] as CardEnchant
  return {
    runSeed: run.seed, index, act: actOf(index), boss, rules, columns: spec.columns, deck: deckOf(run), sets, deals: spec.deals,
    candidate: run.candidates[index] ?? 0, target: Math.min(spec.target, run.caps?.[index] ?? Infinity), minSequences: spec.minSequences, objective: pickObjective(run, index, spec),
    artifacts: run.artifacts, consumables: handOf(run), consumableSlots: run.consumableSlots, enchants,
    runSequences: run.stats.sequences, coins: run.coins, blocked: blockedFor(run, index, rules, spec.columns, run.candidates[index] ?? 0),
    bossCursed: rules.includes('cursed-king') ? sets.map((set) => cardIdOf(set, 13)) : [],
    innatePeek: DECKS[run.deck].peek,
  }
}

/* ---------- Fim da rodada ---------- */

/** Poderes ainda na mão, sem os gastos (que o desfazer não devolve). */
export const heldNow = (state: RoundSnapshot, spent: readonly string[]): HeldConsumable[] =>
  state.round.hand.filter((h) => !spent.includes(h.key))

function cursedOnRound(config: RoundConfig, state: RoundSnapshot): boolean {
  const ids = [...config.sets.flatMap((set) => RANKS.map((r) => cardIdOf(set, r)))]
  return ids.some((id) => enchantOf(config, state.round, id)?.id === 'cursed')
}

/** O objetivo "vencer sem poderes" só se confere ao avançar. */
export const objectiveDone = (config: RoundConfig, state: RoundSnapshot): boolean =>
  state.round.objectiveDone || (config.objective?.id === 'no-consumables' && state.round.used === 0)

/** Moedas da rodada vencida, linha por linha. */
export function earningsFor(run: ArcadeRun, config: RoundConfig, state: RoundSnapshot, spent: readonly string[]): Earnings {
  const boss = config.boss !== null
  const base = Math.max(0, (boss ? ECONOMY.bossWin : ECONOMY.roundWin) + DIFFICULTIES[run.difficulty].roundCoins + DECKS[run.deck].roundCoins)
  const lines = [{ label: boss ? 'Chefe derrotado' : 'Rodada vencida', value: base }]
  if (objectiveDone(config, state)) lines.push({ label: 'Objetivo especial', value: ECONOMY.objective + (run.wager ? WAGER_COINS : 0) })
  if (isBoardCleared(state)) lines.push({ label: 'Mesa limpa', value: ECONOMY.cleared })
  if (state.round.coins !== 0) lines.push({ label: 'Artefatos e cartas na rodada', value: state.round.coins })
  if (owns(run.artifacts, 'reserve-battery') && heldNow(state, spent).length > 0) lines.push({ label: 'Bateria Reserva', value: 2 })
  if (owns(run.artifacts, 'cursed-coin') && cursedOnRound(config, state)) lines.push({ label: 'Moeda Maldita', value: 6 })
  const total = lines.reduce((n, l) => n + l.value, 0)
  return { lines, total }
}

export interface RoundResult {
  readonly won: boolean
  readonly reason?: 'stuck' | 'gave-up'
  readonly spent: readonly string[]
  readonly playMs: number
}

/** Fecha a rodada: entrega moedas, atualiza baralho e estatísticas e passa para a recompensa ou o resumo. */
export function finishRound(run: ArcadeRun, config: RoundConfig, state: RoundSnapshot, result: RoundResult): ArcadeRun {
  const data = state.round
  const purityBonus = config.objective?.id === 'no-consumables' && data.used === 0 && result.won ? 50 : 0
  const score = state.score + purityBonus
  // Encantamentos: Evolutiva cresce, maldições quebradas saem.
  const enchants: Record<number, CardEnchant> = { ...run.enchants }
  for (const id of new Set(data.evolved)) {
    const e = enchants[id]
    if (e?.id === 'evolving') enchants[id] = { ...e, uses: e.uses + 1 }
  }
  const cleansed = new Set(data.purified.filter((id) => enchants[id]?.id === 'cursed'))
  const kept = Object.fromEntries(Object.entries(enchants).filter(([id]) => !cleansed.has(Number(id))))
  const stats = {
    ...run.stats,
    sequences: run.stats.sequences + state.table.completed.length,
    bestSequence: Math.max(run.stats.bestSequence, data.bestSequence),
    maxMult: Math.max(run.stats.maxMult, data.maxMult),
    consumablesUsed: run.stats.consumablesUsed + data.used,
    roundsWon: run.stats.roundsWon + (result.won ? 1 : 0),
    bestCascade: Math.max(run.stats.bestCascade, data.bestCascade),
    usedKinds: [...new Set([...run.stats.usedKinds, ...data.usedKinds])],
    playMs: run.stats.playMs + result.playMs,
  }
  const base: ArcadeRun = {
    ...run, enchants: kept, stats, totalScore: run.totalScore + score, lastRoundScore: score,
    consumables: heldNow(state, result.spent).map((h) => h.id), nextTargetBoost: 0, wager: false,
  }
  if (!result.won) return { ...base, phase: 'summary', end: { won: false, reason: result.reason ?? 'stuck' } }
  const earnings = earningsFor(run, config, state, result.spent)
  const paid: ArcadeRun = { ...base, coins: run.coins + earnings.total, earnings }
  if (run.round === MAIN_ROUNDS && !run.victory) {
    return { ...paid, victory: true, phase: 'summary', end: { won: true, reason: 'victory' }, reward: rewardOffer(paid) }
  }
  return { ...paid, phase: 'reward', reward: rewardOffer(paid) }
}

/* ---------- Recompensas ---------- */

function eligibleArtifacts(run: ArcadeRun, rarity?: Rarity): ArtifactId[] {
  return ARTIFACT_IDS.filter((id) => !owns(run.artifacts, id) && (ARTIFACTS[id].eligible?.(run, deckOf(run)) ?? true) && (!rarity || ARTIFACTS[id].rarity === rarity))
}

const hasCurses = (run: ArcadeRun) => Object.values(run.enchants).some((e) => e.id === 'cursed')
const offerableConsumables = (run: ArcadeRun) => CONSUMABLE_IDS.filter((id) => id !== 'purify' || hasCurses(run))
const freeCards = (run: ArcadeRun) => ALL_CARDS.filter((id) => !run.enchants[id])

/** Recompensa da rodada: três opções pequenas, ou três grandes depois do chefe. */
export function rewardOffer(run: ArcadeRun): RewardOffer {
  const rng = stream(run, 'reward', run.round)
  if (isBossRound(run.round)) {
    const rares = shuffled(eligibleArtifacts(run, 'rare'), rng).slice(0, 2)
    const slot: RewardOption = run.artifactSlots < MAX_ARTIFACT_SLOTS ? { kind: 'slot' }
      : run.consumableSlots < MAX_CONSUMABLE_SLOTS ? { kind: 'consumable-slot' } : { kind: 'coins', amount: ECONOMY.bossCoins + 5 }
    const options: RewardOption[] = [
      ...(rares.length > 0 ? [{ kind: 'artifact', ids: rares } as const] : []),
      slot,
      { kind: 'coins', amount: ECONOMY.bossCoins },
    ]
    return { boss: true, options }
  }
  const cards = shuffled(freeCards(run), rng)
  const enchant = (n: number): RewardOption => ({ kind: 'enchant', enchant: pickOne(MODEST_ENCHANTS, rng), cardId: cards[n] ?? 0 })
  const room = run.consumables.length < run.consumableSlots
  return {
    boss: false,
    options: [
      room ? { kind: 'consumable', id: pickOne(offerableConsumables(run), rng) } : enchant(1),
      enchant(0),
      { kind: 'coins', amount: ECONOMY.smallCoins },
    ],
  }
}

export type Refusal = 'coins' | 'full' | 'sold' | 'phase'

function addArtifact(run: ArcadeRun, id: ArtifactId, paid: number): ArcadeRun {
  const instance: ArtifactInstance = { uid: run.nextUid, id, paid, level: 1 }
  return { ...run, artifacts: [...run.artifacts, instance], nextUid: run.nextUid + 1, stats: { ...run.stats, build: [...run.stats.build, id] } }
}

/** Vende e devolve metade do preço pago, arredondada para baixo. */
export const sellValue = (a: ArtifactInstance): number => Math.floor(a.paid * ECONOMY.sellRatio)

function removeArtifact(run: ArcadeRun, uid: number, refund: boolean): ArcadeRun {
  const artifact = run.artifacts.find((a) => a.uid === uid)
  if (!artifact) return run
  return { ...run, artifacts: run.artifacts.filter((a) => a.uid !== uid), coins: run.coins + (refund ? sellValue(artifact) : 0) }
}

export interface Choice { readonly artifact?: ArtifactId; readonly replace?: number }

/** Escolhe uma opção (ou nenhuma, com `null`). Vale uma vez: depois vem a loja. */
export function chooseReward(run: ArcadeRun, index: number | null, choice: Choice = {}): ArcadeRun | Refusal {
  if (run.phase !== 'reward' || !run.reward) return 'phase'
  const option = index === null ? null : run.reward.options[index]
  let next: ArcadeRun = run
  if (option) {
    switch (option.kind) {
      case 'coins': next = { ...run, coins: run.coins + option.amount }; break
      case 'slot': next = { ...run, artifactSlots: Math.min(MAX_ARTIFACT_SLOTS, run.artifactSlots + 1) }; break
      case 'consumable-slot': next = { ...run, consumableSlots: Math.min(MAX_CONSUMABLE_SLOTS, run.consumableSlots + 1) }; break
      case 'consumable':
        if (run.consumables.length >= run.consumableSlots) return 'full'
        next = { ...run, consumables: [...run.consumables, option.id] }
        break
      case 'enchant': next = { ...run, enchants: { ...run.enchants, [option.cardId]: { id: option.enchant, uses: 0 } } }; break
      case 'artifact': {
        const id = choice.artifact ?? option.ids[0]
        if (!id || !option.ids.includes(id)) return 'sold'
        let base = run
        if (run.artifacts.length >= run.artifactSlots) {
          if (choice.replace === undefined) return 'full'
          base = removeArtifact(run, choice.replace, true)
          if (base === run) return 'sold'
        }
        next = addArtifact(base, id, ARTIFACTS[id].price)
        break
      }
    }
  }
  return openShop({ ...next, reward: null })
}

/* ---------- Loja ---------- */

const priceOf = (run: ArcadeRun, base: number) =>
  Math.round(base * DIFFICULTIES[run.difficulty].priceFactor) + (run.blackMarket ? BLACK_MARKET_MARKUP : 0)

const weights = (run: ArcadeRun): Record<Rarity, number> =>
  run.blackMarket ? { common: 30, uncommon: 35, rare: 28, legendary: 7 } : RARITY_WEIGHT

/**
 * Sorteia artefatos por raridade entre os elegíveis. As duas primeiras ofertas
 * puxam para as tags da build; a terceira é livre, para dar como mudar de rumo.
 */
function rollArtifacts(run: ArcadeRun, rng: Rng, count: number): ArtifactId[] {
  const tags = new Set(run.artifacts.flatMap((a) => ARTIFACTS[a.id].tags))
  const picked: ArtifactId[] = []
  const w = weights(run)
  for (let i = 0; i < count; i++) {
    const pool = eligibleArtifacts(run).filter((id) => !picked.includes(id))
    if (pool.length === 0) break
    const pull = i < count - 1 && tags.size > 0
    const weightOf = (id: ArtifactId) => w[ARTIFACTS[id].rarity] * (pull && ARTIFACTS[id].tags.some((t) => tags.has(t)) ? SYNERGY_PULL : 1)
    const total = pool.reduce((n, id) => n + weightOf(id), 0)
    let roll = rng() * total
    const id = pool.find((x) => (roll -= weightOf(x)) < 0) ?? (pool.at(-1) as ArtifactId)
    picked.push(id)
  }
  return picked
}

function stock(run: ArcadeRun, rerolls: number): ShopState {
  const rng = stream(run, 'shop', run.round, rerolls)
  const items: ShopItem[] = rollArtifacts(run, rng, SHOP_ARTIFACTS).map((id) => ({ kind: 'artifact', id, price: priceOf(run, ARTIFACTS[id].price), sold: false }))
  items.push({ kind: 'consumable', id: pickOne(offerableConsumables(run), rng), price: priceOf(run, ECONOMY.consumablePrice), sold: false })
  // Encantamentos à venda a partir do segundo ato.
  if (actOf(run.round + 1) >= 2) {
    const cardId = pickOne(freeCards(run), rng)
    items.push({ kind: 'enchant', enchant: pickOne(GOOD_ENCHANTS, rng), cardId, price: priceOf(run, ECONOMY.enchantPrice), sold: false })
  }
  return { items, rerolls }
}

const openShop = (run: ArcadeRun): ArcadeRun => ({ ...run, phase: 'shop', shop: stock(run, 0) })

export function rerollPrice(run: ArcadeRun): number {
  const rerolls = run.shop?.rerolls ?? 0
  const lucky = rerolls === 0 && owns(run.artifacts, 'lucky-token') ? 1 : 0
  return Math.max(0, ECONOMY.reroll + rerolls * ECONOMY.rerollStep - lucky)
}

/** Pode comprar? Devolve o motivo quando não pode. */
export function canBuy(run: ArcadeRun, index: number, replace?: number): Refusal | null {
  const item = run.shop?.items[index]
  if (run.phase !== 'shop' || !item) return 'phase'
  if (item.sold) return 'sold'
  const refund = replace === undefined ? 0 : sellValue(run.artifacts.find((a) => a.uid === replace) ?? { uid: 0, id: 'copper-web', paid: 0, level: 1 })
  if (run.coins + refund < item.price) return 'coins'
  if (item.kind === 'artifact' && run.artifacts.length >= run.artifactSlots && replace === undefined) return 'full'
  if (item.kind === 'consumable' && run.consumables.length >= run.consumableSlots) return 'full'
  return null
}

export function buy(run: ArcadeRun, index: number, replace?: number): ArcadeRun | Refusal {
  const refusal = canBuy(run, index, replace)
  if (refusal) return refusal
  const shop = run.shop as ShopState
  const item = shop.items[index] as ShopItem
  const sold = { ...shop, items: shop.items.map((it, i) => (i === index ? { ...it, sold: true } : it)) }
  let next: ArcadeRun = { ...run, shop: sold }
  if (item.kind === 'artifact') {
    if (replace !== undefined && run.artifacts.length >= run.artifactSlots) next = removeArtifact(next, replace, true)
    next = addArtifact(next, item.id, item.price)
    next = { ...next, stats: { ...next.stats, artifactsBought: next.stats.artifactsBought + 1 } }
  } else if (item.kind === 'consumable') next = { ...next, consumables: [...next.consumables, item.id] }
  else next = { ...next, enchants: { ...next.enchants, [item.cardId]: { id: item.enchant, uses: 0 } } }
  return { ...next, coins: next.coins - item.price }
}

export function sell(run: ArcadeRun, uid: number): ArcadeRun | Refusal {
  if (run.phase !== 'shop') return 'phase'
  const next = removeArtifact(run, uid, true)
  return next === run ? 'sold' : next
}

/** Troca um artefato de lugar com o vizinho: a ordem decide o que o Espelho Negro copia. */
export function shift(run: ArcadeRun, uid: number, by: -1 | 1): ArcadeRun | Refusal {
  const from = run.artifacts.findIndex((a) => a.uid === uid)
  const to = from + by
  if (run.phase !== 'shop' || from < 0 || to < 0 || to >= run.artifacts.length) return 'phase'
  const artifacts = [...run.artifacts]
  ;[artifacts[from], artifacts[to]] = [artifacts[to] as ArtifactInstance, artifacts[from] as ArtifactInstance]
  return { ...run, artifacts }
}

export function reroll(run: ArcadeRun): ArcadeRun | Refusal {
  if (run.phase !== 'shop' || !run.shop) return 'phase'
  const price = rerollPrice(run)
  if (run.coins < price) return 'coins'
  return { ...run, coins: run.coins - price, shop: stock(run, run.shop.rerolls + 1) }
}

/** Sai da loja: evento depois de algumas rodadas, ou a próxima rodada. */
export function leaveShop(run: ArcadeRun): ArcadeRun | Refusal {
  if (run.phase !== 'shop') return 'phase'
  const closed = { ...run, shop: null, earnings: null }
  const event = EVENT_ROUNDS.includes(run.round) ? encounterFor(closed) : null
  if (event) return { ...closed, phase: 'event', event }
  return nextRound(closed)
}

const nextRound = (run: ArcadeRun): ArcadeRun => ({ ...run, phase: 'round', round: run.round + 1, event: null })

/* ---------- Eventos ---------- */

function encounterEligible(run: ArcadeRun, id: EncounterId): boolean {
  const room = run.artifacts.length < run.artifactSlots
  switch (id) {
    case 'pact': case 'blessing': return true
    case 'forge': return run.artifacts.length >= 2
    case 'crown-for-slot': return run.artifacts.length <= run.artifactSlots - 2 && eligibleArtifacts(run, 'legendary').length > 0
    case 'black-market': return !run.blackMarket
    case 'trade': return run.consumables.length >= 2 && room && eligibleArtifacts(run, 'rare').length > 0
    case 'bargain': return room && eligibleArtifacts(run).some((a) => ARTIFACTS[a].rarity !== 'common')
    case 'wager': return !isBossRound(run.round + 1)
    case 'exchange': return run.artifacts.length >= 1
  }
}

export function encounterFor(run: ArcadeRun): Encounter | null {
  const rng = stream(run, 'event', run.round)
  const pool = ENCOUNTER_IDS.filter((id) => encounterEligible(run, id))
  if (pool.length === 0) return null
  const id = pickOne(pool, rng)
  const cards = shuffled(freeCards(run), rng).slice(0, 2)
  const artifact = id === 'crown-for-slot' ? pickOne(eligibleArtifacts(run, 'legendary'), rng)
    : id === 'trade' ? pickOne(eligibleArtifacts(run, 'rare'), rng)
      : id === 'bargain' ? pickOne(eligibleArtifacts(run).filter((a) => ARTIFACTS[a].rarity !== 'common'), rng) : null
  const price = artifact && id === 'bargain' ? Math.max(1, Math.round(priceOf(run, ARTIFACTS[artifact].price) * (1 - BARGAIN_DISCOUNT))) : 0
  return { id, cardIds: cards, artifact, price }
}

/** Artefato que a Troca justa entrega por outro: mesma raridade, puxando para a build. */
export function exchangeFor(run: ArcadeRun, uid: number): ArtifactId | null {
  const given = run.artifacts.find((a) => a.uid === uid)
  if (!given) return null
  const pool = eligibleArtifacts(run, ARTIFACTS[given.id].rarity)
  if (pool.length === 0) return null
  const tags = ARTIFACTS[given.id].tags
  const near = pool.filter((id) => ARTIFACTS[id].tags.some((t) => tags.includes(t)))
  return pickOne(near.length > 0 ? near : pool, stream(run, 'exchange', run.round, uid))
}

export interface EncounterChoice { readonly target?: number; readonly sacrifice?: number }

/** Aceita (com as escolhas que o evento pede) ou recusa; recusar nunca pune. */
export function resolveEncounter(run: ArcadeRun, accept: boolean, choice: EncounterChoice = {}): ArcadeRun | Refusal {
  if (run.phase !== 'event' || !run.event) return 'phase'
  if (!accept) return nextRound(run)
  const e = run.event
  let next: ArcadeRun = run
  switch (e.id) {
    case 'pact':
      next = { ...run, coins: run.coins + PACT_COINS, enchants: { ...run.enchants, ...Object.fromEntries(e.cardIds.map((c) => [c, { id: 'cursed', uses: 0 }])) } }
      break
    case 'forge': {
      const target = run.artifacts.find((a) => a.uid === choice.target)
      if (!target || choice.sacrifice === undefined || choice.sacrifice === target.uid || target.level > 1) return 'sold'
      const without = removeArtifact(run, choice.sacrifice, false)
      if (without === run) return 'sold'
      next = { ...without, artifacts: without.artifacts.map((a) => (a.uid === target.uid ? { ...a, level: 2 } : a)) }
      break
    }
    case 'crown-for-slot':
      if (!e.artifact || run.artifacts.length > run.artifactSlots - 2) return 'full'
      next = addArtifact({ ...run, artifactSlots: run.artifactSlots - 1 }, e.artifact, 0)
      break
    case 'black-market': next = { ...run, blackMarket: true }; break
    case 'blessing': next = { ...run, enchants: { ...run.enchants, [e.cardIds[0] ?? 0]: { id: 'crystal', uses: 0 } }, nextTargetBoost: BLESSING_BOOST }; break
    case 'trade':
      if (!e.artifact || run.consumables.length < 2 || run.artifacts.length >= run.artifactSlots) return 'full'
      next = addArtifact({ ...run, consumables: run.consumables.slice(2) }, e.artifact, 0)
      break
    case 'bargain':
      if (!e.artifact) return 'sold'
      if (run.coins < e.price) return 'coins'
      if (run.artifacts.length >= run.artifactSlots) return 'full'
      next = addArtifact({ ...run, coins: run.coins - e.price }, e.artifact, e.price)
      break
    case 'wager': next = { ...run, wager: true }; break
    case 'exchange': {
      const swap = choice.target === undefined ? null : exchangeFor(run, choice.target)
      const given = run.artifacts.find((a) => a.uid === choice.target)
      if (!swap || !given) return 'sold'
      const at = run.artifacts.indexOf(given)
      const instance: ArtifactInstance = { uid: run.nextUid, id: swap, paid: given.paid, level: 1 }
      next = { ...run, artifacts: run.artifacts.map((a, i) => (i === at ? instance : a)), nextUid: run.nextUid + 1, stats: { ...run.stats, build: [...run.stats.build, swap] } }
      break
    }
  }
  return nextRound(next)
}

/* ---------- Fim da corrida e infinito ---------- */

/** Depois do chefe final: segue no infinito, com a vitória já registrada. */
export function continueEndless(run: ArcadeRun): ArcadeRun | Refusal {
  if (run.phase !== 'summary' || !run.victory || run.end?.won !== true || run.endless) return 'phase'
  return { ...run, endless: true, end: null, phase: 'reward' }
}

/** Encerra entre rodadas, sem perder nada do que foi conquistado. */
export function stopRun(run: ArcadeRun): ArcadeRun {
  if (run.phase === 'summary') return run
  return { ...run, phase: 'summary', end: run.victory ? { won: true, reason: 'endless-stop' } : { won: false, reason: 'gave-up' } }
}

/** Rodada mais alta alcançada pelo infinito, para os recordes. */
export const endlessRound = (run: ArcadeRun): number => (run.endless ? run.round - MAIN_ROUNDS : 0)

export const bossRoundOfAct = (index: number): number => Math.ceil(index / 3) * 3
