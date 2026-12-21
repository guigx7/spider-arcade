import { createRng } from '../../game/rng.ts'
import type { MoveAction, TableState } from '../../game/types.ts'
import { ARCHETYPES, ARTIFACTS } from './artifacts.ts'
import { BOARD_NOISE } from './balance.ts'
import { playout } from './board.ts'
import { CONSUMABLES } from './content.ts'
import { canUse, isEligible, roundMode, targetsFor } from './round.ts'
import { buy, canBuy, chooseReward, finishRound, heldNow, leaveShop, prepareRound, resolveEncounter, roundConfig, startRun } from './run.ts'
import type { ArcadeDeckId, ArcadeRun, ArtifactId, DifficultyId, RoundAction, RoundConfig, RoundSnapshot } from './types.ts'

/**
 * Simulação de corridas inteiras para o balanceamento. O jogador simulado é
 * modesto: segue o caminho que provou a mesa, completa com o bot guloso e usa
 * poderes só quando trava. Compra pela política dada: um arquétipo, qualquer
 * coisa, ou nada. Jogadores de verdade pontuam mais; a simulação dá o piso.
 */

export type Policy = 'none' | 'any' | keyof typeof ARCHETYPES

export interface RoundLog {
  readonly round: number
  readonly target: number
  readonly score: number
  readonly won: boolean
}

export interface RunLog {
  readonly seed: string
  readonly policy: Policy
  readonly rounds: readonly RoundLog[]
  readonly victory: boolean
  readonly total: number
  readonly build: readonly ArtifactId[]
}

/** Partidas exploratórias por rodada; a simulação fica com a que mais pontua. Mais tentativas, jogador mais forte. */
export const DEFAULT_TRIES = 24

/** Reaplica um caminho na rodada, parando na primeira ação recusada. */
function follow(config: RoundConfig, path: readonly RoundAction[]): RoundSnapshot {
  let state = roundMode.init(config)
  for (const action of path) {
    const r = roundMode.apply(config, state, action)
    if (!r.ok) break
    state = r.state
  }
  return state
}

/**
 * Joga uma rodada: várias partidas do bot com ruído tentando completar todos
 * os conjuntos, fica com a de mais pontos e, se travou antes da meta, gasta
 * poderes que façam efeito e tenta de novo a partir dali.
 */
const allowFor = (config: RoundConfig) => (move: MoveAction, table: TableState) =>
  config.blocked === null || table.completed.length > 0 || (move.from !== config.blocked && move.to !== config.blocked)

/** O caminho de mais pontos entre várias partidas exploratórias, a partir do início da rodada. */
export function explorePath(config: RoundConfig, seed: string, tries = DEFAULT_TRIES): RoundAction[] {
  const rng = createRng(seed)
  const start = roundMode.init(config)
  let best = { score: -1, path: [] as RoundAction[] }
  for (let k = 0; k < tries; k++) {
    const { path } = playout(start.table, config.sets.length, allowFor(config), rng, k === 0 ? 0 : BOARD_NOISE)
    const score = follow(config, path).score
    if (score > best.score) best = { score, path }
  }
  return best.path
}

function playRound(run: ArcadeRun, tries: number): { state: RoundSnapshot; spent: string[]; config: RoundConfig } {
  const config = roundConfig(run)
  const allow = allowFor(config)
  const rng = createRng(`${run.seed}:sim:${run.round}:more`)
  const spent: string[] = []
  // Travou antes da meta: um poder de cada vez, e mais uma exploração.
  let state = follow(config, explorePath(config, `${run.seed}:sim:${run.round}`, tries))
  for (let i = 0; i < 4 && !isEligible(config, state); i++) {
    const held = heldNow(state, spent).find((h) => (CONSUMABLES[h.id].targeted ? targetsFor(config, state, h).length > 0 : canUse(config, state, { t: 'use', key: h.key })))
    if (!held) break
    const column = CONSUMABLES[held.id].targeted ? targetsFor(config, state, held)[0] : undefined
    const used = roundMode.apply(config, state, { t: 'use', key: held.key, ...(column === undefined ? {} : { column }) })
    if (!used.ok) break
    spent.push(held.key)
    state = used.state
    const stash = state.round.stash
    if (stash) {
      const to = state.table.columns.findIndex((_, c) => roundMode.apply(config, state, { t: 'unstash', to: c }).ok)
      const back = to >= 0 ? roundMode.apply(config, state, { t: 'unstash', to }) : null
      if (back?.ok) state = back.state
    }
    const more = playout(state.table, config.sets.length, allow, rng, BOARD_NOISE).path
    for (const action of more) {
      const r = roundMode.apply(config, state, action)
      if (!r.ok) break
      state = r.state
    }
  }
  return { state, spent, config }
}

const wanted = (policy: Policy, id: ArtifactId): boolean =>
  policy === 'any' || (policy !== 'none' && (ARCHETYPES[policy]?.ids.includes(id) ?? false))

/** Compra o que a política pede, enquanto houver moeda e espaço. */
function shopFor(run: ArcadeRun, policy: Policy): ArcadeRun {
  let next = run
  for (let pass = 0; pass < 2 && policy !== 'none'; pass++) {
    next.shop?.items.forEach((item, i) => {
      if (item.kind !== 'artifact' || item.sold) return
      // Na segunda passada, qualquer artefato serve para não deixar espaço vazio.
      if (!wanted(policy, item.id) && !(pass === 1 && next.artifacts.length < next.artifactSlots - 1)) return
      if (canBuy(next, i) !== null) return
      const bought = buy(next, i)
      if (typeof bought !== 'string') next = bought
    })
  }
  return next
}

function rewardFor(run: ArcadeRun, policy: Policy): ArcadeRun {
  const options = run.reward?.options ?? []
  const artifact = options.findIndex((o) => o.kind === 'artifact')
  const option = options[artifact]
  if (option?.kind === 'artifact' && run.artifacts.length < run.artifactSlots && policy !== 'none') {
    const id = option.ids.find((x) => wanted(policy, x)) ?? option.ids[0]
    const picked = chooseReward(run, artifact, id ? { artifact: id } : {})
    if (typeof picked !== 'string') return picked
  }
  const coins = options.findIndex((o) => o.kind === 'coins')
  const picked = chooseReward(run, coins >= 0 ? coins : null)
  return typeof picked === 'string' ? run : picked
}

export function simulateRun(seed: string, policy: Policy, deck: ArcadeDeckId = 'classic', difficulty: DifficultyId = 1, tries = DEFAULT_TRIES): RunLog {
  let run = startRun(seed, deck, difficulty)
  const rounds: RoundLog[] = []
  while (run.phase !== 'summary' && run.round <= 9) {
    if (run.phase === 'round') {
      run = prepareRound(run)
      const { state, spent, config } = playRound(run, tries)
      const won = isEligible(config, state)
      rounds.push({ round: run.round, target: config.target, score: state.score, won })
      run = finishRound(run, config, state, { won, reason: 'stuck', spent, playMs: 0 })
      continue
    }
    if (run.phase === 'reward') run = rewardFor(run, policy)
    else if (run.phase === 'shop') {
      const left = leaveShop(shopFor(run, policy))
      if (typeof left === 'string') break
      run = left
    } else if (run.phase === 'event') {
      const declined = resolveEncounter(run, false)
      if (typeof declined === 'string') break
      run = declined
    }
  }
  return { seed, policy, rounds, victory: run.victory, total: run.totalScore, build: run.artifacts.map((a) => a.id) }
}

export const artifactName = (id: ArtifactId): string => ARTIFACTS[id].name
