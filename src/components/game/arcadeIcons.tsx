import type { IconName } from '../../art/icons'
import { ARTIFACT_ICONS } from './artifactIcons'
import type { ArtifactId, ConsumableId } from '../../modes/arcade/types'
import { PixelIcon } from '../ui/PixelIcon'

const CONSUMABLE_ICONS: Record<ConsumableId, IconName> = {
  vision: 'lantern', dig: 'shovel', transmute: 'brush', storage: 'pouch', 'second-chance': 'rewind', reorganize: 'comb',
  teleport: 'leap', purify: 'drop',
}

export const ArtifactIcon = ({ id }: { id: ArtifactId }) => <PixelIcon name={ARTIFACT_ICONS[id]} />
export const ConsumableIcon = ({ id }: { id: ConsumableId }) => <PixelIcon name={CONSUMABLE_ICONS[id]} />
