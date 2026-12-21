import { RANK_NAME, SUIT_NAME } from '../../game/constants.ts'
import type { Rank } from '../../game/types.ts'
import { ARTIFACTS } from './artifacts.ts'
import { DECKS } from './balance.ts'
import { rankOf, setOf } from './board.ts'
import { BOSSES, CONSUMABLES, ENCHANTS } from './content.ts'
import type { ArcadeRun, ArtifactId, BossId, EnchantId, ScoreEntry } from './types.ts'

/** Nome legível da origem de uma parcela da conta. */
export function sourceName(source: string): string {
  if (source in ARTIFACTS) return ARTIFACTS[source as ArtifactId].name
  if (source.startsWith('enchant:')) return `Carta ${ENCHANTS[source.slice(8) as EnchantId].name.toLowerCase()}`
  if (source.startsWith('boss:')) return BOSSES[source.slice(5) as BossId].name
  if (source in CONSUMABLES) return CONSUMABLES[source as keyof typeof CONSUMABLES].name
  if (source === 'curse') return 'Maldição na mesa'
  return source
}

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '').replace('.', ','))

/** "+15 pontos", "+0,5 mult", "×2", "+3 moedas". */
export function entryText(entry: Pick<ScoreEntry, 'op' | 'value'>): string {
  switch (entry.op) {
    case 'flat': return `${entry.value < 0 ? '−' : '+'}${num(Math.abs(entry.value))} pontos`
    case 'add': return `+${num(entry.value)} mult`
    case 'final': case 'boss': return `×${num(entry.value)}`
    case 'coins': return `${entry.value < 0 ? '−' : '+'}${num(Math.abs(entry.value))} moeda${Math.abs(entry.value) === 1 ? '' : 's'}`
  }
}

export const formatFactor = num

/** "Rainha de copas", a partir do ID da carta no baralho da corrida. */
export function runCardName(run: Pick<ArcadeRun, 'deck'>, id: number): string {
  const suit = DECKS[run.deck].sets[setOf(id)] ?? 'spades'
  return `${RANK_NAME[rankOf(id) as Rank]} de ${SUIT_NAME[suit]}`
}
