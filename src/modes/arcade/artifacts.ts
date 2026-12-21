import type { Suit } from '../../game/types.ts'
import type { ArcadeRun, ArtifactId, ArtifactInstance, ArtifactTag, CardEnchant, Rarity, ScoreEntry } from './types.ts'

/**
 * Artefatos: definição estática (nome, texto, raridade, preço, tags) e efeito
 * por gancho. A conta só chama os ganchos; quem decide se o efeito vale é o
 * próprio artefato, a partir do contexto do evento.
 */

/** Família do efeito: separa pontuação, economia, controle, defesa e escalada. */
export type Family = 'score' | 'economy' | 'control' | 'defense' | 'scaling'

export interface SequenceContext {
  readonly suit: Suit
  readonly cardIds: readonly number[]
  /** Posição desta sequência na cascata atual (1 = primeira desde a distribuição). */
  readonly cascade: number
  /** Posição na rodada (1 = primeira). */
  readonly inRound: number
  /** Sequências completadas na corrida antes desta. */
  readonly runBefore: number
  readonly emptyColumns: number
  /** Tirar a sequência revelou uma carta oculta. */
  readonly revealsOnRemoval: boolean
  readonly deals: number
  readonly consumablesUsed: number
  /** Alguma carta alterada na rodada ou encantada. */
  readonly modified: boolean
  readonly enchants: readonly CardEnchant[]
  /** Ganhos de uma vez por rodada já pagos. */
  readonly once: readonly string[]
}

export interface RevealContext {
  readonly cardId: number
}

export interface ColumnContext {
  readonly column: number
  /** Moedas da Chave do Cofre já pagas nesta rodada. */
  readonly vaultCoins: number
}

type Contribution = Pick<ScoreEntry, 'op' | 'value'>

export interface ArtifactDef {
  readonly name: string
  readonly text: string
  readonly rarity: Rarity
  readonly price: number
  readonly tags: readonly ArtifactTag[]
  readonly family: Family
  /** Pode copiar e ser copiado pelo Espelho Negro? */
  readonly scoring: boolean
  readonly onSequence?: (ctx: SequenceContext) => Contribution[]
  readonly onReveal?: (ctx: RevealContext) => Contribution[]
  readonly onColumn?: (ctx: ColumnContext) => Contribution[]
  /** Só aparece quando a corrida pode usar o efeito. */
  readonly eligible?: (run: ArcadeRun, deck: readonly Suit[]) => boolean
}

const flat = (value: number): Contribution[] => [{ op: 'flat', value }]
const add = (value: number): Contribution[] => [{ op: 'add', value }]
const final = (value: number): Contribution[] => [{ op: 'final', value }]
const coins = (value: number): Contribution[] => [{ op: 'coins', value }]
const none: Contribution[] = []

/** Teto de moedas por rodada da Chave do Cofre. */
export const VAULT_CAP = 6

export const ARTIFACTS: Record<ArtifactId, ArtifactDef> = {
  'copper-web': {
    name: 'Teia de Cobre', text: '+15 pontos por sequência.', rarity: 'common', price: 4,
    tags: ['flat', 'sequence'], family: 'score', scoring: true,
    onSequence: () => flat(15),
  },
  'golden-core': {
    name: 'Núcleo de Ouro', text: '+3 moedas por sequência completa.', rarity: 'common', price: 5,
    tags: ['economy', 'sequence'], family: 'economy', scoring: false,
    onSequence: () => coins(3),
  },
  'glass-eye': {
    name: 'Olho de Vidro', text: 'Ao completar uma sequência, revela mais uma carta oculta: a de cima na coluna com mais ocultas.', rarity: 'common', price: 5,
    tags: ['reveal', 'control'], family: 'control', scoring: false,
  },
  'vault-key': {
    name: 'Chave do Cofre', text: '+2 moedas na primeira vez que cada coluna fica vazia, até 6 moedas por rodada.', rarity: 'common', price: 5,
    tags: ['economy', 'empty'], family: 'economy', scoring: false,
    onColumn: (ctx) => (ctx.vaultCoins < VAULT_CAP ? coins(Math.min(2, VAULT_CAP - ctx.vaultCoins)) : none),
  },
  'polished-glass': {
    name: 'Vidro Polido', text: '+10 pontos por carta revelada pela primeira vez.', rarity: 'common', price: 4,
    tags: ['reveal', 'flat'], family: 'score', scoring: true,
    onReveal: () => flat(10),
  },
  'lucky-token': {
    name: 'Ficha da Sorte', text: 'A primeira troca de estoque de cada loja custa 1 moeda a menos.', rarity: 'common', price: 4,
    tags: ['economy', 'shop'], family: 'economy', scoring: false,
  },
  'open-gate': {
    name: 'Portão Aberto', text: '+40 pontos na primeira sequência da rodada completada com uma coluna vazia na mesa.', rarity: 'common', price: 5,
    tags: ['empty', 'flat'], family: 'score', scoring: true,
    onSequence: (ctx) => (ctx.emptyColumns > 0 && !ctx.once.includes('open-gate') ? flat(40) : none),
  },
  domino: {
    name: 'Efeito Dominó', text: '+30 pontos por sequência anterior na mesma cascata.', rarity: 'uncommon', price: 7,
    tags: ['cascade', 'flat'], family: 'score', scoring: true,
    onSequence: (ctx) => (ctx.cascade > 1 ? flat(30 * (ctx.cascade - 1)) : none),
  },
  'solar-crown': {
    name: 'Coroa Solar', text: '+50 pontos em sequências de ouros.', rarity: 'uncommon', price: 7,
    tags: ['suit', 'flat'], family: 'score', scoring: true,
    onSequence: (ctx) => (ctx.suit === 'diamonds' ? flat(50) : none),
    eligible: (_run, deck) => deck.includes('diamonds'),
  },
  'empty-dungeon': {
    name: 'Masmorra Vazia', text: '+20 pontos por coluna vazia na mesa quando a sequência sai.', rarity: 'uncommon', price: 8,
    tags: ['empty', 'flat'], family: 'score', scoring: true,
    onSequence: (ctx) => (ctx.emptyColumns > 0 ? flat(20 * ctx.emptyColumns) : none),
  },
  'silver-thread': {
    name: 'Fio de Prata', text: '+20 pontos por sequência de cascata depois da primeira.', rarity: 'uncommon', price: 7,
    tags: ['cascade', 'flat'], family: 'score', scoring: true,
    onSequence: (ctx) => (ctx.cascade > 1 ? flat(20) : none),
  },
  'hidden-map': {
    name: 'Mapa Oculto', text: 'No começo da rodada, mostra a carta oculta de cima de duas colunas, sem virá-la.', rarity: 'uncommon', price: 7,
    tags: ['control', 'info'], family: 'control', scoring: false,
  },
  'reserve-battery': {
    name: 'Bateria Reserva', text: '+2 moedas ao vencer uma rodada com pelo menos um poder sem usar.', rarity: 'uncommon', price: 7,
    tags: ['economy', 'purity'], family: 'economy', scoring: false,
  },
  'alchemy-kit': {
    name: 'Kit Alquímico', text: 'A primeira carta alterada em cada rodada rende 2 moedas.', rarity: 'uncommon', price: 8,
    tags: ['manipulation', 'economy'], family: 'economy', scoring: false,
  },
  'spectral-engine': {
    name: 'Motor Espectral', text: '×1,5 em sequências de uma rodada em que nenhum poder foi usado.', rarity: 'rare', price: 11,
    tags: ['purity', 'final-mult'], family: 'score', scoring: true,
    onSequence: (ctx) => (ctx.consumablesUsed === 0 ? final(1.5) : none),
  },
  'dark-mirror': {
    name: 'Espelho Negro', text: 'Repete o efeito do primeiro artefato de pontuação da sua fileira que valeu na conta.', rarity: 'rare', price: 13,
    tags: ['copy', 'synergy'], family: 'score', scoring: false,
  },
  'broken-clock': {
    name: 'Relógio Quebrado', text: 'O primeiro poder usado em cada rodada não é gasto.', rarity: 'rare', price: 10,
    tags: ['manipulation', 'recovery'], family: 'defense', scoring: false,
  },
  overload: {
    name: 'Sobrecarga', text: '×2 a partir da terceira sequência da mesma cascata.', rarity: 'rare', price: 12,
    tags: ['cascade', 'final-mult'], family: 'score', scoring: true,
    onSequence: (ctx) => (ctx.cascade >= 3 ? final(2) : none),
  },
  'etched-sigil': {
    name: 'Selo Gravado', text: '+0,5 de mult em sequências com carta encantada.', rarity: 'rare', price: 11,
    tags: ['enchant', 'add-mult'], family: 'score', scoring: true,
    onSequence: (ctx) => (ctx.enchants.some((e) => e.id !== 'cursed') ? add(0.5) : none),
    eligible: (run) => run.round >= 4 || Object.values(run.enchants).some((e) => e.id !== 'cursed'),
  },
  'cursed-coin': {
    name: 'Moeda Maldita', text: '+6 moedas ao vencer uma rodada com uma carta amaldiçoada na mesa.', rarity: 'rare', price: 10,
    tags: ['curse', 'economy'], family: 'economy', scoring: false,
    eligible: (run) => run.difficulty >= 4 || Object.values(run.enchants).some((e) => e.id === 'cursed'),
  },
  'deep-reserve': {
    name: 'Reserva Profunda', text: 'Ao completar a segunda sequência da rodada, ganha um poder, se houver espaço.', rarity: 'rare', price: 10,
    tags: ['control', 'recovery'], family: 'defense', scoring: false,
  },
  'chaos-heart': {
    name: 'Coração do Caos', text: '×2 em sequências com pelo menos uma carta alterada ou encantada.', rarity: 'legendary', price: 18,
    tags: ['manipulation', 'modified'], family: 'score', scoring: true,
    onSequence: (ctx) => (ctx.modified ? final(2) : none),
  },
  'golden-spider': {
    name: 'Aranha Dourada', text: '+0,1 de mult por sequência já completada na corrida. Cresce sozinha.', rarity: 'legendary', price: 18,
    tags: ['scaling', 'sequence'], family: 'scaling', scoring: true,
    onSequence: (ctx) => (ctx.runBefore > 0 ? add(Math.round(ctx.runBefore) / 10) : none),
  },
  'web-of-fate': {
    name: 'Teia do Destino', text: '×2 na primeira sequência depois de cada distribuição, se ao sair ela revelar uma carta oculta.', rarity: 'legendary', price: 17,
    tags: ['reveal', 'sequence'], family: 'score', scoring: true,
    onSequence: (ctx) => (ctx.deals > 0 && ctx.cascade === 1 && ctx.revealsOnRemoval ? final(2) : none),
  },
}

export const ARTIFACT_IDS = Object.keys(ARTIFACTS) as ArtifactId[]

/** Aprimorado pela Forja: valores dobram; multiplicador final ×2 vira ×3. */
export function scaled(entry: Contribution, level: number): Contribution {
  if (level <= 1) return entry
  if (entry.op === 'final') return { ...entry, value: 1 + (entry.value - 1) * level }
  return { ...entry, value: entry.value * level }
}

export const owns = (artifacts: readonly ArtifactInstance[], id: ArtifactId): boolean => artifacts.some((a) => a.id === id)

/** Arquétipos da especificação, para o guia e a simulação. */
export const ARCHETYPES: Record<string, { readonly name: string; readonly text: string; readonly ids: readonly ArtifactId[] }> = {
  cascade: { name: 'Cascata', text: 'Várias sequências entre uma distribuição e outra.', ids: ['domino', 'dark-mirror', 'overload', 'silver-thread'] },
  fortune: { name: 'Fortuna', text: 'Moedas viram poder na loja.', ids: ['golden-core', 'vault-key', 'lucky-token', 'reserve-battery'] },
  void: { name: 'Vazio', text: 'Abrir e manter colunas vazias.', ids: ['empty-dungeon', 'open-gate', 'vault-key', 'dark-mirror'] },
  oracle: { name: 'Oráculo', text: 'Ver e revelar cartas antes de todo mundo.', ids: ['glass-eye', 'hidden-map', 'web-of-fate', 'polished-glass'] },
  alchemy: { name: 'Alquimia', text: 'Alterar e encantar cartas.', ids: ['alchemy-kit', 'etched-sigil', 'chaos-heart'] },
  purity: { name: 'Pureza', text: 'Vencer sem gastar poderes.', ids: ['spectral-engine', 'reserve-battery'] },
  evolution: { name: 'Evolução', text: 'Ficar mais forte a cada sequência da corrida.', ids: ['golden-spider', 'etched-sigil'] },
}
