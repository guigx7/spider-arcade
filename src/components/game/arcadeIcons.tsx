import type { IconName } from '../../art/icons'
import type { ArtifactId, ConsumableId } from '../../modes/arcade/types'
import { PixelIcon } from '../ui/PixelIcon'

const ARTIFACT_ICONS: Record<ArtifactId, IconName> = {
  'copper-web': 'web', 'golden-core': 'coin', 'glass-eye': 'eye', 'vault-key': 'key', 'polished-glass': 'gem', 'lucky-token': 'tag',
  'open-gate': 'arrow', domino: 'cards', 'solar-crown': 'crown', 'empty-dungeon': 'mountain', 'silver-thread': 'spool',
  'hidden-map': 'map', 'reserve-battery': 'bolt', 'alchemy-kit': 'weight', 'spectral-engine': 'moon', 'dark-mirror': 'mirror',
  'broken-clock': 'clock', overload: 'flame', 'etched-sigil': 'rune', 'cursed-coin': 'coins', 'deep-reserve': 'rocket',
  'chaos-heart': 'heart', 'golden-spider': 'spider', 'web-of-fate': 'hourglass',
}
const CONSUMABLE_ICONS: Record<ConsumableId, IconName> = {
  vision: 'lantern', dig: 'shovel', transmute: 'brush', storage: 'pouch', 'second-chance': 'rewind', reorganize: 'comb',
  teleport: 'leap', purify: 'drop',
}

export const ArtifactIcon = ({ id }: { id: ArtifactId }) => <PixelIcon name={ARTIFACT_ICONS[id]} />
export const ConsumableIcon = ({ id }: { id: ConsumableId }) => <PixelIcon name={CONSUMABLE_ICONS[id]} />
