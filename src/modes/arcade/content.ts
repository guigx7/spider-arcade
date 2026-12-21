import type { BossId, BossRule, ConsumableId, EnchantId, EncounterId, Objective, ObjectiveId, Rarity } from './types.ts'

/** Conteúdo do Arcade V2 além dos artefatos: só textos e dados, sem regra. */

export const RARITY_NAME: Record<Rarity, string> = { common: 'Comum', uncommon: 'Incomum', rare: 'Raro', legendary: 'Lendário' }

/* ---------- Poderes ---------- */

export interface ConsumableInfo {
  readonly name: string
  readonly text: string
  /** Precisa de uma coluna como alvo. */
  readonly targeted: boolean
  /** Poder de informação: a Névoa bloqueia. */
  readonly info: boolean
  /** Altera uma carta (conta para o Kit Alquímico e o Coração do Caos). */
  readonly modifies: boolean
}

export const CONSUMABLES: Record<ConsumableId, ConsumableInfo> = {
  vision: { name: 'Visão', text: 'Mostra a carta oculta de cima das três colunas com mais ocultas. Ela continua fechada.', targeted: false, info: true, modifies: false },
  dig: { name: 'Escavação', text: 'Revela a carta oculta de cima de uma coluna, sem mexer nas outras.', targeted: true, info: false, modifies: false },
  transmute: { name: 'Transmutação', text: 'A carta do topo de uma coluna assume o naipe da carta logo acima, se ela for um valor acima. Vale até o fim da rodada.', targeted: true, info: false, modifies: true },
  storage: { name: 'Armazenamento', text: 'Guarda a carta do topo de uma coluna num espaço à parte. Ela volta para qualquer coluna onde caiba.', targeted: true, info: false, modifies: false },
  'second-chance': { name: 'Segunda Chance', text: 'Desfaz a última jogada ou distribuição, mesmo sem desfazer sobrando.', targeted: false, info: false, modifies: false },
  reorganize: { name: 'Reorganização', text: 'Reordena a próxima distribuição do monte para cada carta cair onde liga melhor.', targeted: false, info: false, modifies: false },
  teleport: { name: 'Teleporte', text: 'A próxima jogada pode pousar em qualquer coluna, sem olhar o valor.', targeted: false, info: false, modifies: false },
  purify: { name: 'Purificação', text: 'Tira a maldição da carta amaldiçoada mais alta de uma coluna.', targeted: true, info: false, modifies: false },
}
export const CONSUMABLE_IDS = Object.keys(CONSUMABLES) as ConsumableId[]

/* ---------- Chefes ---------- */

export interface BossInfo { readonly name: string; readonly text: string; readonly lesson: string }

export const BOSSES: Record<BossId, BossInfo> = {
  warden: { name: 'O Carcereiro', text: 'Uma coluna fica presa até a primeira sequência: não sai nem entra carta nela, mas a distribuição cai nela normalmente.', lesson: 'Organização' },
  reflection: { name: 'O Reflexo', text: 'Multiplicadores ×N não valem nas duas primeiras sequências.', lesson: 'Pontos base' },
  'cursed-king': { name: 'O Rei Amaldiçoado', text: 'Os Reis da mesa estão amaldiçoados: sequências rendem ×0,75 até você completar uma sequência com um deles.', lesson: 'Manipulação' },
  weaver: { name: 'A Tecelã', text: 'Duas regras de chefe ao mesmo tempo e meta 15% maior.', lesson: 'Teste final' },
  collector: { name: 'O Colecionador', text: 'Coluna vazia não dá pontos, e artefatos de coluna vazia valem a metade.', lesson: 'Flexibilidade' },
  fog: { name: 'A Névoa', text: 'Poderes de informação não funcionam. O que já está à mostra continua.', lesson: 'Raciocínio' },
  tollkeeper: { name: 'O Pedágio', text: 'O primeiro uso de cada poder custa 2 moedas.', lesson: 'Gestão' },
  monolith: { name: 'O Monólito', text: 'Bônus de cascata e artefatos de cascata só valem depois de revelar 8 cartas.', lesson: 'Adaptação' },
}
export const BOSS_IDS = Object.keys(BOSSES) as BossId[]

export const WEAVER_TARGET = 1.15
export const TOLL = 2
export const MONOLITH_REVEALS = 8
export const CURSED_KING_FACTOR = 0.75
export const REFLECTION_SEQUENCES = 2

/** Chefes de cada ato; a Tecelã fecha a corrida. */
export const ACT_BOSSES: readonly (readonly BossId[])[] = [
  ['warden', 'reflection', 'collector', 'fog'],
  ['tollkeeper', 'monolith', 'cursed-king', 'collector', 'reflection'],
  ['weaver'],
]
/** Regras que a Tecelã pode juntar: todas são compatíveis entre si. */
export const WEAVER_RULES: readonly BossRule[] = ['warden', 'reflection', 'collector', 'fog', 'tollkeeper', 'monolith']

/* ---------- Encantamentos ---------- */

export interface EnchantInfo { readonly name: string; readonly text: string; readonly good: boolean }

export const ENCHANTS: Record<EnchantId, EnchantInfo> = {
  gilded: { name: 'Dourada', text: '+3 moedas quando entra numa sequência.', good: true },
  spectral: { name: 'Espectral', text: '+40 pontos na sequência que a contém.', good: true },
  crystal: { name: 'Cristal', text: '×1,2 na sequência que a contém (uma vez por sequência).', good: true },
  evolving: { name: 'Evolutiva', text: '+10 pontos na sequência, e mais 10 a cada vez que já entrou numa sequência nesta corrida.', good: true },
  chameleon: { name: 'Camaleão', text: 'Ao pousar sobre uma carta um valor acima, assume o naipe dela até o fim da rodada.', good: true },
  cursed: { name: 'Amaldiçoada', text: 'Enquanto estiver na mesa fora de sequência, cada sequência rende 20 a menos. Ao entrar numa sequência, a maldição sai e rende 2 moedas.', good: false },
}
export const ENCHANT_IDS = Object.keys(ENCHANTS) as EnchantId[]
export const GOOD_ENCHANTS = ENCHANT_IDS.filter((id) => ENCHANTS[id].good)
/** Encantamentos de recompensa pequena, depois da rodada normal. */
export const MODEST_ENCHANTS: readonly EnchantId[] = ['gilded', 'spectral', 'evolving']

export const ENCHANT_VALUES = { gilded: 3, spectral: 40, crystal: 1.2, evolving: 10, curse: 20, curseCoins: 2 } as const

/* ---------- Objetivos secundários ---------- */

export function objectiveText({ id, goal }: Objective): string {
  switch (id) {
    case 'free-three': return 'Esvazie três colunas diferentes'
    case 'early-sequence': return 'Complete uma sequência antes da primeira distribuição'
    case 'double-cascade': return 'Complete duas sequências sem distribuir entre elas'
    case 'reveal': return `Revele ${goal} cartas`
    case 'no-consumables': return 'Vença sem usar poderes'
    case 'clear-board': return 'Limpe a mesa inteira'
  }
}
export const OBJECTIVE_IDS: readonly ObjectiveId[] = ['free-three', 'early-sequence', 'double-cascade', 'reveal', 'no-consumables', 'clear-board']

/* ---------- Eventos ---------- */

export interface EncounterInfo { readonly name: string; readonly text: string; readonly accept: string }

export const ENCOUNTERS: Record<EncounterId, EncounterInfo> = {
  pact: { name: 'Pacto de sangue', text: 'Ganhe 15 moedas. Duas cartas do seu baralho ficam amaldiçoadas.', accept: 'Aceitar o pacto' },
  forge: { name: 'A Forja', text: 'Derreta um artefato para aprimorar outro: os valores do aprimorado dobram.', accept: 'Forjar' },
  'crown-for-slot': { name: 'Coroa pesada', text: 'Receba um artefato lendário, mas perca um espaço de artefato.', accept: 'Pegar a coroa' },
  'black-market': { name: 'Mercado negro', text: 'As próximas lojas trazem mais itens raros, e tudo custa 2 moedas a mais.', accept: 'Abrir o mercado' },
  blessing: { name: 'Bênção torta', text: 'Uma carta ganha Cristal de graça. Em troca, a próxima rodada pede 15% a mais de pontos.', accept: 'Receber a bênção' },
  trade: { name: 'Escambo', text: 'Troque dois poderes por um artefato raro.', accept: 'Trocar' },
  bargain: { name: 'Pechincha', text: 'Um artefato com 40% de desconto, só agora.', accept: 'Comprar' },
  wager: { name: 'Aposta', text: 'O objetivo da próxima rodada fica mais difícil, mas vale 8 moedas a mais.', accept: 'Apostar' },
  exchange: { name: 'Troca justa', text: 'Troque um artefato por outro da mesma raridade, escolhido para a sua build.', accept: 'Trocar' },
}
export const ENCOUNTER_IDS = Object.keys(ENCOUNTERS) as EncounterId[]
export const PACT_COINS = 15
export const BLESSING_BOOST = 0.15
export const BARGAIN_DISCOUNT = 0.4
export const WAGER_COINS = 8
export const BLACK_MARKET_MARKUP = 2
