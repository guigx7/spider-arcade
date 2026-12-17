import type { ModifierId, Objective, PerkId, PowerId } from './types.ts'

/** Conteúdo do modo Arcade: nomes, descrições e números de balanceamento. */

export const TOTAL_ROUNDS = 8
export const BASE_POWER_SLOTS = 3
export const BASE_UNDOS = 5
export const REWINDER_UNDOS = 4

export const POINTS = { link: 20, reveal: 15, run: 400, kingToEmpty: 60 } as const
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

export const PERKS: Record<PerkId, { readonly name: string; readonly text: string }> = {
  goldenThread: { name: 'Fio de ouro', text: 'Sequências completas valem 50% mais.' },
  elasticSilk: { name: 'Seda elástica', text: 'Ao quebrar, o combo cai pela metade em vez de zerar.' },
  eightLegs: { name: 'Oito patas', text: 'Cada rodada começa com 15 movimentos a mais.' },
  compoundEye: { name: 'Olho composto', text: 'Revelar cartas vale o triplo.' },
  silkPouch: { name: 'Bolsa de seda', text: 'Mais um espaço para poderes.' },
  rewinder: { name: 'Rebobinador', text: 'Mais 4 desfazeres por rodada.' },
  hotStart: { name: 'Largada quente', text: 'Cada rodada começa com combo 4.' },
  forager: { name: 'Coletora', text: 'Cada rodada começa com um poder extra.' },
  kingsWeb: { name: 'Teia do Rei', text: 'Levar um Rei para uma coluna vazia rende 60 pontos e mantém o combo.' },
  highCeiling: { name: 'Teto alto', text: 'O multiplicador máximo sobe de ×4 para ×6.' },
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
