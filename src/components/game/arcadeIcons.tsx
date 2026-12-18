import type { IconName } from '../../art/icons'
import type { PerkId, PowerId, ShopItem } from '../../modes/arcade/types'
import { PixelIcon } from '../ui/PixelIcon'

const POWER_ICONS: Record<PowerId, IconName> = {
  lantern: 'lantern', leap: 'leap', dye: 'brush', hourglass: 'hourglass', spark: 'bolt', comb: 'comb',
}
const PERK_ICONS: Record<PerkId, IconName> = {
  goldenThread: 'spool', elasticSilk: 'web', eightLegs: 'spider', compoundEye: 'eye', silkPouch: 'pouch',
  rewinder: 'rewind', hotStart: 'flame', forager: 'rocket', kingsWeb: 'crown', highCeiling: 'mountain',
  heavyBody: 'weight', venom: 'drop', patience: 'clock', trophy: 'trophy', redWidow: 'heart',
  nightSpinner: 'moon', miser: 'coins', firstBite: 'fang', queenOfWebs: 'gem',
}

export const PowerIcon = ({ id }: { id: PowerId }) => <PixelIcon name={POWER_ICONS[id]} />
export const PerkIcon = ({ id }: { id: PerkId }) => <PixelIcon name={PERK_ICONS[id]} />
export const ItemIcon = ({ item }: { item: Pick<ShopItem, 'kind' | 'id'> }) =>
  item.kind === 'perk' ? <PerkIcon id={item.id as PerkId} /> : <PowerIcon id={item.id as PowerId} />
