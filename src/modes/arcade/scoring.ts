import { SCORE_CAP } from './balance.ts'
import { ARTIFACTS, scaled, type ColumnContext, type RevealContext, type SequenceContext } from './artifacts.ts'
import { CURSED_KING_FACTOR, ENCHANT_VALUES, MONOLITH_REVEALS, REFLECTION_SEQUENCES } from './content.ts'
import type { ArtifactInstance, BossRule, CardEnchant, ScoreBreakdown, ScoreEntry, ScoreKind } from './types.ts'

/**
 * Motor de pontuação. Para cada evento:
 *
 *   flat  = base + soma dos bônus fixos
 *   add   = 1 + soma dos multiplicadores aditivos
 *   final = produto dos multiplicadores finais
 *   total = piso(max(0, flat × add × final × chefe))
 *
 * As parcelas saem na ordem do cálculo, com a origem de cada uma, para a
 * interface mostrar a conta sem refazê-la.
 */

/** Soma as parcelas e arredonda uma vez, no fim. */
export function resolve(id: string, kind: ScoreKind, base: number, entries: readonly ScoreEntry[]): ScoreBreakdown {
  let flat = base
  let add = 1
  let final = 1
  let boss = 1
  let coins = 0
  for (const e of entries) {
    if (e.blocked) continue
    if (e.op === 'flat') flat += e.value
    else if (e.op === 'add') add += e.value
    else if (e.op === 'final') final *= e.value
    else if (e.op === 'boss') boss *= e.value
    else coins += e.value
  }
  // O epsilon evita que 1,7 × 100 vire 169,999… e perca um ponto.
  const raw = flat * add * final * boss
  const total = Math.floor(Math.min(SCORE_CAP, Math.max(0, raw)) + 1e-9)
  return { id, kind, base, entries, flat, add, final: final * boss, total, coins }
}

/** O que o chefe desliga ou reduz nesta conta. */
export interface BossFilter {
  readonly rules: readonly BossRule[]
  /** Sequências já completadas na rodada antes desta. */
  readonly sequencesBefore: number
  readonly reveals: number
}

function filterEntry(entry: ScoreEntry, artifact: ArtifactInstance | null, filter: BossFilter): ScoreEntry {
  const tags = artifact ? ARTIFACTS[artifact.id].tags : []
  if (entry.op === 'final' && filter.rules.includes('reflection') && filter.sequencesBefore < REFLECTION_SEQUENCES) return { ...entry, blocked: true }
  if (tags.includes('cascade') && filter.rules.includes('monolith') && filter.reveals < MONOLITH_REVEALS) return { ...entry, blocked: true }
  if (tags.includes('empty') && filter.rules.includes('collector') && (entry.op === 'flat' || entry.op === 'coins')) {
    return { ...entry, value: Math.floor(entry.value / 2) }
  }
  return entry
}

type Hook = (def: (typeof ARTIFACTS)[keyof typeof ARTIFACTS]) => readonly Pick<ScoreEntry, 'op' | 'value'>[]

/**
 * Parcelas dos artefatos na ordem da fileira. O Espelho Negro repete as
 * parcelas do primeiro artefato de pontuação que valeu nesta conta; espelho
 * não copia espelho, então não há recursão.
 */
export function artifactEntries(artifacts: readonly ArtifactInstance[], hook: Hook, filter: BossFilter): ScoreEntry[] {
  const entries: ScoreEntry[] = []
  let first: ScoreEntry[] | null = null
  for (const artifact of artifacts) {
    const def = ARTIFACTS[artifact.id]
    if (artifact.id === 'dark-mirror') {
      // O espelho olha a fileira inteira: guarda o lugar e resolve depois.
      entries.push({ source: `mirror:${artifact.uid}`, op: 'flat', value: 0, blocked: true })
      continue
    }
    const own = hook(def).map((c) => filterEntry({ source: artifact.id, ...scaled(c, artifact.level) }, artifact, filter))
    if (!first && def.scoring && own.some((e) => !e.blocked && e.value !== 0)) first = own
    entries.push(...own)
  }
  // Troca cada lugar de espelho pela cópia (ou some, se não há o que copiar).
  return entries.flatMap((e) => {
    if (!e.source.startsWith('mirror:')) return [e]
    if (!first) return []
    return first.map((c) => ({ ...c, source: 'dark-mirror' }))
  })
}

export interface SequenceScoring {
  readonly ctx: SequenceContext
  readonly artifacts: readonly ArtifactInstance[]
  readonly filter: BossFilter
  /** Encantamentos das cartas da sequência, por ID. */
  readonly cards: readonly { readonly id: number; readonly enchant: CardEnchant }[]
  /** Cartas amaldiçoadas na mesa fora desta sequência. */
  readonly cursesOnBoard: number
  /** Rei Amaldiçoado em vigor (sem maldição quebrada nem quebrando agora). */
  readonly kingCurse: boolean
}

/** Conta de uma sequência completa: base 100, artefatos, encantamentos e chefe. */
export function scoreSequence(id: string, base: number, s: SequenceScoring): ScoreBreakdown {
  const entries = artifactEntries(s.artifacts, (def) => def.onSequence?.(s.ctx) ?? [], s.filter)
  let crystal = false
  for (const { enchant } of s.cards) {
    switch (enchant.id) {
      case 'gilded': entries.push({ source: 'enchant:gilded', op: 'coins', value: ENCHANT_VALUES.gilded }); break
      case 'spectral': entries.push({ source: 'enchant:spectral', op: 'flat', value: ENCHANT_VALUES.spectral }); break
      case 'evolving': entries.push({ source: 'enchant:evolving', op: 'flat', value: ENCHANT_VALUES.evolving * (enchant.uses + 1) }); break
      case 'crystal':
        if (!crystal) entries.push(filterEntry({ source: 'enchant:crystal', op: 'final', value: ENCHANT_VALUES.crystal }, null, s.filter))
        crystal = true
        break
      case 'cursed': entries.push({ source: 'enchant:cursed', op: 'coins', value: ENCHANT_VALUES.curseCoins }); break
      case 'chameleon': break
    }
  }
  if (s.cursesOnBoard > 0) entries.push({ source: 'curse', op: 'flat', value: -ENCHANT_VALUES.curse * s.cursesOnBoard })
  if (s.kingCurse) entries.push({ source: 'boss:cursed-king', op: 'boss', value: CURSED_KING_FACTOR })
  return resolve(id, 'sequence', base, entries)
}

export function scoreReveal(id: string, base: number, artifacts: readonly ArtifactInstance[], ctx: RevealContext, filter: BossFilter): ScoreBreakdown {
  return resolve(id, 'reveal', base, artifactEntries(artifacts, (def) => def.onReveal?.(ctx) ?? [], filter))
}

export function scoreColumn(id: string, base: number, artifacts: readonly ArtifactInstance[], ctx: ColumnContext, filter: BossFilter): ScoreBreakdown {
  const collector = filter.rules.includes('collector')
  const entries = artifactEntries(artifacts, (def) => def.onColumn?.(ctx) ?? [], filter)
  return resolve(id, 'column', collector ? 0 : base, collector ? [{ source: 'boss:collector', op: 'flat', value: -base, blocked: true }, ...entries] : entries)
}

/** Bônus base de cascata: evento próprio, fora dos multiplicadores dos artefatos. */
export function scoreCascade(id: string, base: number, filter: BossFilter): ScoreBreakdown {
  const blocked = filter.rules.includes('monolith') && filter.reveals < MONOLITH_REVEALS
  return resolve(id, 'cascade', blocked ? 0 : base, blocked ? [{ source: 'boss:monolith', op: 'flat', value: base, blocked: true }] : [])
}
