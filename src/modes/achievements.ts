import type { NewIcon } from '../art/medalIcons.ts'
import type { IconName } from '../art/icons.ts'

/** As 24 conquistas: nome, texto, tipo e ícone. A ordem é a da folha de medalhas. */
export type Tier = 'bronze' | 'prata' | 'ouro' | 'rainha'
export const TIERS: readonly Tier[] = ['bronze', 'prata', 'ouro', 'rainha']
export const TIER_NAME: Record<Tier, string> = { bronze: 'Bronze', prata: 'Prata', ouro: 'Ouro', rainha: 'Rainha' }
export const TIER_XP: Record<Tier, number> = { bronze: 50, prata: 100, ouro: 250, rainha: 1000 }

export interface Achievement {
  readonly name: string
  readonly text: string
  readonly tier: Tier
  readonly icon: IconName | NewIcon
  readonly color: string
  /** Só mostra nome e texto depois de ganha. */
  readonly secret?: boolean
}

export const ACHIEVEMENTS = {
  'first-win': { name: 'Primeira teia', text: 'Vencer uma partida', tier: 'bronze', icon: 'web2', color: '#9cf5cd' },
  'no-hint': { name: 'Por conta própria', text: 'Vencer sem usar dicas', tier: 'bronze', icon: 'bulb', color: '#ffe07a' },
  'free-three': { name: 'Espaço de sobra', text: 'Deixar 3 colunas vazias numa partida', tier: 'bronze', icon: 'slots', color: '#86e7ff' },
  'all-revealed': { name: 'Nada escondido', text: 'Virar todas as cartas da mesa', tier: 'bronze', icon: 'eye', color: '#f2e9ce' },
  'suited-ten': { name: 'Naipe em ordem', text: 'Juntar 10 cartas seguidas do mesmo naipe, com 2 ou 4 naipes', tier: 'bronze', icon: 'spade', color: '#ad8aff' },
  'arcade-first': { name: 'Ficha na máquina', text: 'Terminar uma corrida do Arcade', tier: 'bronze', icon: 'coin', color: '#f3c371' },
  'boss-first': { name: 'Sem medo de aranha', text: 'Derrotar o primeiro chefe', tier: 'bronze', icon: 'fang', color: '#ff7289' },
  'two-devices': { name: 'De casa nova', text: 'Continuar uma partida em outro dispositivo', tier: 'bronze', icon: 'devices', color: '#86e7ff' },
  'two-suits': { name: 'Dois naipes', text: 'Vencer com 2 naipes', tier: 'prata', icon: 'suits2', color: '#ff7289' },
  'no-undo': { name: 'Sem volta', text: 'Vencer sem desfazer nenhuma jogada', tier: 'prata', icon: 'undo', color: '#ff9d6b' },
  'three-stars': { name: 'Três estrelas', text: 'Ganhar as 3 estrelas numa partida', tier: 'prata', icon: 'star', color: '#ffd45e' },
  lightning: { name: 'Relâmpago', text: 'Vencer em menos de 5 minutos', tier: 'prata', icon: 'bolt', color: '#ffe07a' },
  'daily-three': { name: 'Três dias', text: 'Vencer o desafio 3 dias seguidos', tier: 'prata', icon: 'flame', color: '#ff9d6b' },
  record: { name: 'Novo recorde', text: 'Bater seu próprio recorde de pontos', tier: 'prata', icon: 'trophy', color: '#f3c371' },
  'pouch-full': { name: 'Bolsa cheia', text: 'Ter 5 poderes ao mesmo tempo no Arcade', tier: 'prata', icon: 'pouch', color: '#9cf5cd' },
  cascade: { name: 'Dominó', text: 'Fazer uma cascata de 3 no Arcade', tier: 'prata', icon: 'gem', color: '#ff9be0' },
  'four-suits': { name: 'Mestre aranha', text: 'Vencer com 4 naipes', tier: 'ouro', icon: 'four', color: '#ad8aff' },
  trance: { name: 'Em transe', text: 'Chegar a ritmo 15', tier: 'ouro', icon: 'spiral', color: '#ff9be0' },
  'daily-seven': { name: 'Semana cheia', text: 'Vencer o desafio 7 dias seguidos', tier: 'ouro', icon: 'calendar', color: '#9cf5cd' },
  'king-down': { name: 'Queda do Rei', text: 'Vencer o Rei Amaldiçoado', tier: 'ouro', icon: 'crown', color: '#ffd45e' },
  hundred: { name: 'Cem teias', text: 'Vencer 100 partidas', tier: 'ouro', icon: 'spool', color: '#86e7ff' },
  'night-owl': { name: 'Coruja', text: 'Vencer entre meia-noite e 5 da manhã', tier: 'prata', icon: 'moon', color: '#b9c3ff', secret: true },
  comeback: { name: 'Por um fio', text: 'Vencer uma rodada do Arcade na última jogada', tier: 'ouro', icon: 'hourglass', color: '#ff7289', secret: true },
  queen: { name: 'Rainha da teia', text: 'Ganhar todas as outras conquistas', tier: 'rainha', icon: 'spider', color: '#ffd45e' },
} as const satisfies Record<string, Achievement>

export type AchievementId = keyof typeof ACHIEVEMENTS
export const ACHIEVEMENT_IDS = Object.keys(ACHIEVEMENTS) as AchievementId[]
export const isAchievement = (v: unknown): v is AchievementId => typeof v === 'string' && Object.hasOwn(ACHIEVEMENTS, v)
export const achievement = (id: AchievementId): Achievement => ACHIEVEMENTS[id]
export const achievementXp = (id: AchievementId): number => TIER_XP[ACHIEVEMENTS[id].tier]
