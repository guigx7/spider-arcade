import { createRng, pickOne, shuffled } from '../../game/rng.ts'
import { MODIFIERS, PERK_IDS, POWER_IDS, ROUNDS, TOTAL_ROUNDS } from './catalog.ts'
import { objectiveProgress, powerSlots } from './mode.ts'
import type {
  ArcadeRoundConfig, ArcadeRun, ArcadeSnapshot, ModifierId, Objective, RewardOffer,
} from './types.ts'

/** Progressão entre rodadas. Tudo deriva da seed da corrida, então uma corrida é reproduzível. */

export const startRun = (seed: string): ArcadeRun => ({
  seed, round: 1, perks: [], powers: [pickOne(POWER_IDS, createRng(`${seed}:starter`))],
  totalScore: 0, bestCombo: 0, runsCompleted: 0, phase: 'playing', offers: [], picksLeft: 0,
})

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

function pickModifier(seed: string, round: number): ModifierId {
  if (round === 1) return 'none'
  const ids = (Object.keys(MODIFIERS) as ModifierId[]).filter((id) => id !== 'none')
  // Embaralhar uma vez por corrida evita repetir modificador.
  return shuffled(ids, createRng(`${seed}:modifiers`))[(round - 2) % ids.length] as ModifierId
}

export function roundConfig(run: ArcadeRun): ArcadeRoundConfig {
  const spec = ROUNDS[run.round - 1]
  if (!spec) throw new Error(`Rodada inexistente: ${run.round}`)
  const modifier = pickModifier(run.seed, run.round)
  const objective = pickObjective(run.seed, run.round)
  return {
    ...spec, seed: `${run.seed}:round:${run.round}`, round: run.round, modifier,
    // "Sem poderes" sob Eclipse seria automático.
    objective: modifier === 'eclipse' && objective.id === 'purist' ? { id: 'combo', goal: 7 } : objective,
    perks: run.perks, powers: run.powers,
  }
}

function makeOffers(run: ArcadeRun, pick: number): RewardOffer[] {
  const rng = createRng(`${run.seed}:offers:${run.round}:${pick}`)
  const perks = shuffled(PERK_IDS.filter((id) => !run.perks.includes(id)), rng)
  const roomForPower = run.powers.length < powerSlots(run.perks)
  const offers: RewardOffer[] = perks.slice(0, roomForPower ? 2 : 3).map((id) => ({ kind: 'perk', id }))
  if (roomForPower) offers.push({ kind: 'power', id: pickOne(POWER_IDS, rng) })
  return offers
}

/** Fecha a rodada: acumula resultados e abre a escolha de recompensas (ou encerra). */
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
  // Objetivo especial cumprido = uma segunda escolha.
  return { ...next, phase: 'reward', picksLeft: objectiveProgress(config, final).done ? 2 : 1, offers: makeOffers(next, 0) }
}

/** Aceita uma oferta; na última escolha, avança para a próxima rodada. */
export function chooseReward(run: ArcadeRun, index: number): ArcadeRun {
  const offer = run.offers[index]
  if (run.phase !== 'reward' || !offer) return run
  const next: ArcadeRun = offer.kind === 'perk'
    ? { ...run, perks: [...run.perks, offer.id] }
    : { ...run, powers: [...run.powers, offer.id] }
  const picksLeft = run.picksLeft - 1
  if (picksLeft > 0) return { ...next, picksLeft, offers: makeOffers(next, 1) }
  return { ...next, phase: 'playing', picksLeft: 0, offers: [], round: run.round + 1 }
}
