import {
  Brush, Crown, Eye, Flame, Footprints, Hourglass, Lamp, ListOrdered, Mountain, Package, Rewind, Rocket, Shell, Sparkles, Wind, Zap,
  type LucideIcon,
} from 'lucide-react'
import type { PerkId, PowerId, RewardOffer } from '../../modes/arcade/types'

const POWER_ICONS: Record<PowerId, LucideIcon> = {
  lantern: Lamp, leap: Wind, dye: Brush, hourglass: Hourglass, spark: Zap, comb: ListOrdered,
}
const PERK_ICONS: Record<PerkId, LucideIcon> = {
  goldenThread: Sparkles, elasticSilk: Shell, eightLegs: Footprints, compoundEye: Eye, silkPouch: Package,
  rewinder: Rewind, hotStart: Flame, forager: Rocket, kingsWeb: Crown, highCeiling: Mountain,
}

export function PowerIcon({ id }: { id: PowerId }) {
  const Icon = POWER_ICONS[id]
  return <Icon aria-hidden="true" />
}
export function PerkIcon({ id }: { id: PerkId }) {
  const Icon = PERK_ICONS[id]
  return <Icon aria-hidden="true" />
}
export const OfferIcon = ({ offer }: { offer: RewardOffer }) =>
  offer.kind === 'perk' ? <PerkIcon id={offer.id} /> : <PowerIcon id={offer.id} />
