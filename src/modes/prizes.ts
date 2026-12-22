import type { BossId } from './arcade/types.ts'

/** O que se ganha subindo de nível: avatares, molduras e títulos. Chefes vencidos dão o retrato deles. */
export type LevelAvatarId = 'ametista' | 'safira' | 'rosa' | 'dourado' | 'ambar'
export type AvatarId = LevelAvatarId | BossId
export type FrameId = 'simples' | 'bronze' | 'prata' | 'ouro' | 'rainha'

export interface LevelAvatar { readonly name: string; readonly level: number; readonly color: string }

/** A aranha da casa em cinco cores. A primeira já vem com todo mundo. */
export const LEVEL_AVATARS: Record<LevelAvatarId, LevelAvatar> = {
  ametista: { name: 'Ametista', level: 1, color: '#ad8aff' },
  safira: { name: 'Safira', level: 2, color: '#8fb8ff' },
  rosa: { name: 'Rosa', level: 4, color: '#ff9be0' },
  dourado: { name: 'Dourado', level: 8, color: '#ffe07a' },
  ambar: { name: 'Âmbar', level: 13, color: '#ffb13d' },
}
export const BOSS_AVATARS: Record<BossId, string> = {
  collector: 'Colecionador', warden: 'Carcereiro', reflection: 'Reflexo', weaver: 'Tecelã',
  fog: 'Névoa', tollkeeper: 'Pedágio', monolith: 'Monólito', 'cursed-king': 'Rei Amaldiçoado',
}
export const isLevelAvatar = (v: unknown): v is LevelAvatarId => typeof v === 'string' && Object.hasOwn(LEVEL_AVATARS, v)
export const isBossAvatar = (v: unknown): v is BossId => typeof v === 'string' && Object.hasOwn(BOSS_AVATARS, v)
export const isAvatar = (v: unknown): v is AvatarId => isLevelAvatar(v) || isBossAvatar(v)
export const avatarName = (id: AvatarId): string => (isLevelAvatar(id) ? LEVEL_AVATARS[id].name : BOSS_AVATARS[id])
export const avatarOpen = (id: AvatarId, level: number, bosses: readonly BossId[]): boolean =>
  (isLevelAvatar(id) ? level >= LEVEL_AVATARS[id].level : bosses.includes(id))

export const FRAMES: readonly { readonly id: FrameId; readonly level: number; readonly name: string }[] = [
  { id: 'bronze', level: 5, name: 'Moldura de bronze' },
  { id: 'prata', level: 10, name: 'Moldura de prata' },
  { id: 'ouro', level: 20, name: 'Moldura de ouro' },
  { id: 'rainha', level: 30, name: 'Moldura da Rainha' },
]
/** A moldura é sempre a do nível: não se escolhe. */
export const frameOf = (level: number): FrameId => FRAMES.findLast((f) => level >= f.level)?.id ?? 'simples'

export const TITLES: readonly { readonly name: string; readonly level: number }[] = [
  { name: 'Filhote', level: 1 }, { name: 'Fiandeira', level: 3 }, { name: 'Tecelã', level: 6 }, { name: 'Caçadora', level: 10 },
  { name: 'Armadeira', level: 15 }, { name: 'Tarântula', level: 20 }, { name: 'Viúva-negra', level: 25 }, { name: 'Rainha', level: 30 },
]
export const titlesOpen = (level: number): string[] => TITLES.filter((t) => level >= t.level).map((t) => t.name)
/** Título escolhido, se ainda vale; senão, o mais alto que a pessoa tem. */
export const titleOf = (chosen: string | null, level: number): string => {
  const open = titlesOpen(level)
  return chosen !== null && open.includes(chosen) ? chosen : (open.at(-1) ?? 'Filhote')
}

export type Prize =
  | { readonly kind: 'avatar'; readonly level: number; readonly name: string; readonly id: LevelAvatarId }
  | { readonly kind: 'frame'; readonly level: number; readonly name: string; readonly id: FrameId }

/** Avatares e molduras em ordem de nível: a trilha da tela de níveis. */
export const PRIZES: readonly Prize[] = [
  ...(Object.keys(LEVEL_AVATARS) as LevelAvatarId[]).filter((id) => LEVEL_AVATARS[id].level > 1)
    .map((id): Prize => ({ kind: 'avatar', level: LEVEL_AVATARS[id].level, name: `Avatar ${LEVEL_AVATARS[id].name}`, id })),
  ...FRAMES.map((f): Prize => ({ kind: 'frame', ...f })),
].toSorted((a, b) => a.level - b.level)

export const prizesBetween = (from: number, to: number): Prize[] => PRIZES.filter((p) => p.level > from && p.level <= to)
export const nextPrize = (level: number): Prize | null => PRIZES.find((p) => p.level > level) ?? null
