import type { ArcadeDifficulty, BossId, ModifierId, TagId, Objective, PerkId, PowerId, Rarity } from './types.ts'

/** Conteúdo do modo Arcade: nomes, descrições e números de balanceamento. */

export const TOTAL_ROUNDS = 8
export const BASE_POWER_SLOTS = 3
export const REWINDER_UNDOS = 4

export const POINTS = { link: 20, reveal: 15, kingToEmpty: 60 } as const
/** Fichas de uma sequência completa, antes dos talentos. */
export const RUN_CHIPS = 400

/** Loja e moedas. */
export const PERK_SLOTS = 5
export const PRICES: Record<Rarity, number> = { common: 4, uncommon: 6, rare: 8 }
export const POWER_PRICE = 3
export const REROLL_PRICE = 2
export interface DifficultyInfo {
  readonly name: string
  readonly text: string
  /** Multiplica a meta de cada rodada. */
  readonly target: number
  /** Soma ao limite de movimentos de cada rodada. */
  readonly moves: number
  readonly undos: number
  readonly coins: number
  readonly starterPowers: number
  readonly interestCap: number
  /** Soma ao preço de tudo na loja, inclusive a troca de estoque. */
  readonly markup: number
  /** Modificador desde a primeira rodada. */
  readonly earlyModifiers: boolean
}

export const DIFFICULTIES: Record<ArcadeDifficulty, DifficultyInfo> = {
  easy: {
    name: 'Fácil', text: 'Metas 20% menores, 15 movimentos a mais, 8 desfazeres, dois poderes e 6 moedas para começar.',
    target: 0.8, moves: 15, undos: 8, coins: 6, starterPowers: 2, interestCap: 5, markup: 0, earlyModifiers: false,
  },
  normal: {
    name: 'Normal', text: 'Metas originais, 5 desfazeres, um poder e 4 moedas para começar.',
    target: 1, moves: 0, undos: 5, coins: 4, starterPowers: 1, interestCap: 5, markup: 0, earlyModifiers: false,
  },
  hard: {
    name: 'Difícil', text: 'Metas 35% maiores, 10 movimentos a menos, 2 desfazeres, loja 1 moeda mais cara, juros até 3 e modificador já na primeira rodada.',
    target: 1.35, moves: -10, undos: 2, coins: 2, starterPowers: 1, interestCap: 3, markup: 1, earlyModifiers: true,
  },
}
export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as ArcadeDifficulty[]

/** Rodadas de chefe: não podem ser puladas. */
export const BOSS_ROUNDS: readonly number[] = [3, 6, 8]
export const BOSS_TARGET = 1.1

export const BOSSES: Record<BossId, { readonly name: string; readonly text: string }> = {
  weaver: { name: 'A Tecelã', text: 'Distribuir custa 5 movimentos e apaga o combo.' },
  moth: { name: 'A Mariposa', text: 'Cada carta revelada custa 1 movimento.' },
  thief: { name: 'O Ladrão de Seda', text: 'O primeiro talento da sua fileira fica desligado.' },
  widow: { name: 'A Viúva', text: 'Jogada sem efeito custa 3 movimentos a mais.' },
  sandglass: { name: 'A Clepsidra', text: '30% menos movimentos, mas sequências devolvem o dobro.' },
  cocoon: { name: 'O Casulo', text: 'Sem poderes e sem desfazer.' },
}
export const BOSS_IDS = Object.keys(BOSSES) as BossId[]

export const TAGS: Record<TagId, { readonly name: string; readonly text: string }> = {
  purse: { name: 'Bolsa', text: '+6 moedas na hora.' },
  arsenal: { name: 'Arsenal', text: 'Dois poderes na hora, se couberem.' },
  gift: { name: 'Presente', text: 'Um talento grátis na próxima loja.' },
  sale: { name: 'Liquidação', text: 'Tudo pela metade do preço na próxima loja.' },
  rare: { name: 'Raridade', text: 'A próxima loja traz um talento raro.' },
}
export const TAG_IDS = Object.keys(TAGS) as TagId[]

/** Apostas do Difícil: cada nível soma a regra dele às anteriores. */
export const STAKES: readonly string[] = [
  'Metas 10% maiores.',
  'A corrida começa sem moedas e sem poder.',
  'A loja vende um talento a menos.',
  '10 movimentos a menos por rodada.',
  'Chefes com meta 25% maior.',
]
export const MAX_STAKE = STAKES.length

export const COINS = { round: 4, perMoves: 5, movesCap: 5, interestPer: 5, objective: 3 } as const
export const RARITY_NAME: Record<Rarity, string> = { common: 'Comum', uncommon: 'Incomum', rare: 'Raro' }
export const COMBO_STEP = 0.25
export const BASE_MULT_CAP = 4
export const RUN_BONUS_MOVES = 8

export interface PowerInfo { readonly name: string; readonly text: string; readonly how: string; readonly tip: string; readonly targeted: boolean }

export const POWERS: Record<PowerId, PowerInfo> = {
  lantern: { name: 'Lanterna', text: 'Revela a carta oculta mais alta de cada coluna.', how: 'Age na hora, em todas as colunas com carta fechada.', tip: 'Quando você não sabe qual coluna vale a pena abrir.', targeted: false },
  leap: { name: 'Salto', text: 'O próximo movimento pode pousar em qualquer coluna.', how: 'Ative e mova uma carta ou grupo para onde quiser, sem olhar o valor.', tip: 'Para destravar a mesa ou abrir uma carta fechada.', targeted: false },
  dye: { name: 'Tinta', text: 'Pinta a sequência decrescente do topo da coluna com o naipe da primeira carta dela.', how: 'Ative e toque em uma coluna destacada.', tip: 'Em uma descida longa de naipes misturados. Se for do Rei ao Ás, ela já sai completa.', targeted: true },
  hourglass: { name: 'Ampulheta', text: 'Ganha 12 movimentos.', how: 'Age na hora e soma ao contador Restam.', tip: 'Guarde para o fim da rodada, se a meta estiver perto.', targeted: false },
  spark: { name: 'Faísca', text: 'Dobra os pontos dos próximos 6 movimentos.', how: 'Age na hora. O contador aparece ao lado dos poderes.', tip: 'Logo antes de completar uma sequência, com o combo alto.', targeted: false },
  comb: { name: 'Pente', text: 'Reordena as cartas reveladas da coluna, da maior para a menor.', how: 'Ative e toque em uma coluna destacada.', tip: 'Em uma coluna bagunçada com muitas cartas abertas.', targeted: true },
}
export const POWER_IDS = Object.keys(POWERS) as PowerId[]

export interface PerkInfo { readonly name: string; readonly text: string; readonly rarity: Rarity }

export const PERKS: Record<PerkId, PerkInfo> = {
  heavyBody: { name: 'Abdômen pesado', text: '+120 fichas em cada sequência.', rarity: 'common' },
  venom: { name: 'Veneno', text: '+5 de mult em cada sequência.', rarity: 'common' },
  patience: { name: 'Paciência', text: '+4 fichas por movimento que ainda resta.', rarity: 'common' },
  eightLegs: { name: 'Oito patas', text: 'Cada rodada começa com 15 movimentos a mais.', rarity: 'common' },
  compoundEye: { name: 'Olho composto', text: 'Revelar cartas vale o triplo.', rarity: 'common' },
  rewinder: { name: 'Rebobinador', text: 'Mais 4 desfazeres por rodada.', rarity: 'common' },
  hotStart: { name: 'Largada quente', text: 'Cada rodada começa com combo 4.', rarity: 'common' },
  kingsWeb: { name: 'Teia do Rei', text: 'Levar um Rei para uma coluna vazia rende 60 pontos e mantém o combo.', rarity: 'common' },
  goldenThread: { name: 'Fio de ouro', text: '×1,5 de mult em cada sequência.', rarity: 'uncommon' },
  trophy: { name: 'Troféu de presas', text: '+1 de mult para cada sequência já completada na corrida. Cresce sozinho.', rarity: 'uncommon' },
  redWidow: { name: 'Viúva vermelha', text: '×2 de mult em sequências de copas ou ouros.', rarity: 'uncommon' },
  nightSpinner: { name: 'Fiandeira noturna', text: '×1,5 de mult em sequências de espadas ou paus.', rarity: 'uncommon' },
  miser: { name: 'Avareza', text: '+1 de mult para cada 2 moedas guardadas no início da rodada.', rarity: 'uncommon' },
  elasticSilk: { name: 'Seda elástica', text: 'Ao quebrar, o combo cai pela metade em vez de zerar.', rarity: 'uncommon' },
  silkPouch: { name: 'Bolsa de seda', text: 'Mais um espaço para poderes.', rarity: 'uncommon' },
  forager: { name: 'Coletora', text: 'Cada rodada começa com um poder extra.', rarity: 'uncommon' },
  firstBite: { name: 'Primeira mordida', text: '×3 de mult na primeira sequência de cada rodada.', rarity: 'rare' },
  queenOfWebs: { name: 'Rainha da teia', text: '×0,25 de mult a mais para cada talento na fileira.', rarity: 'rare' },
  highCeiling: { name: 'Teto alto', text: 'O multiplicador de combo sobe de ×4 para ×6.', rarity: 'rare' },
}
export const PERK_IDS = Object.keys(PERKS) as PerkId[]

export const MODIFIERS: Record<ModifierId, { readonly name: string; readonly text: string; readonly tone: 'neutral' | 'good' | 'bad' }> = {
  none: { name: 'Céu limpo', text: 'Nenhum efeito nesta rodada.', tone: 'neutral' },
  headwind: { name: 'Vento contra', text: 'Distribuir cartas custa 4 movimentos.', tone: 'bad' },
  thinLace: { name: 'Renda fina', text: 'O multiplicador não passa de ×2.', tone: 'bad' },
  darkNight: { name: 'Noite escura', text: 'Revelar cartas não dá pontos.', tone: 'bad' },
  doubleSilk: { name: 'Seda dupla', text: 'Ligar cartas do mesmo naipe vale o dobro.', tone: 'good' },
  rush: { name: 'Pressa', text: '20% menos movimentos, 30% mais pontos.', tone: 'neutral' },
  openWindow: { name: 'Janela aberta', text: 'A rodada começa com mais uma carta revelada por coluna.', tone: 'good' },
  eclipse: { name: 'Eclipse', text: 'Poderes não podem ser usados.', tone: 'bad' },
}

export const objectiveText = ({ id, goal }: Objective): string => {
  switch (id) {
    case 'combo': return `Alcance combo ${goal}`
    case 'reveal': return `Revele ${goal} cartas`
    case 'empty': return `Esvazie ${goal} ${goal === 1 ? 'coluna' : 'colunas diferentes'}`
    case 'spare': return `Termine com ${goal} movimentos sobrando`
    case 'purist': return 'Termine sem usar poderes'
    case 'patient': return `Complete uma sequência antes da ${goal + 1}ª distribuição`
  }
}

export interface RoundSpec { readonly suits: 1 | 2 | 4; readonly target: number; readonly moveLimit: number }

/** Dificuldade por rodada; calibrada com `npm run balance`. */
export const ROUNDS: readonly RoundSpec[] = [
  { suits: 1, target: 3000, moveLimit: 75 },
  { suits: 1, target: 5500, moveLimit: 95 },
  { suits: 2, target: 2000, moveLimit: 90 },
  { suits: 1, target: 9000, moveLimit: 115 },
  { suits: 2, target: 3400, moveLimit: 105 },
  { suits: 1, target: 12500, moveLimit: 125 },
  { suits: 2, target: 5000, moveLimit: 120 },
  { suits: 4, target: 2500, moveLimit: 120 },
]
