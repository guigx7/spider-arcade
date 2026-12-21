import type { BossId } from '../../modes/arcade/types.ts'
import type { PixelGrid } from '../pixelGrid.ts'
import { drawCollector } from './collector.ts'
import { drawFog } from './fog.ts'
import { drawMonolith } from './monolith.ts'
import { drawReflection } from './reflection.ts'
import { drawTollkeeper } from './tollkeeper.ts'
import { drawWarden } from './warden.ts'
import { drawWeaver } from './weaver.ts'

/** Aranhas grandes dos chefes, feitas em código: um quadro (0 a 7) por chamada. */
export const HD_BOSSES: Partial<Record<BossId, (frame: number) => PixelGrid>> = {
  collector: drawCollector,
  warden: drawWarden,
  reflection: drawReflection,
  weaver: drawWeaver,
  fog: drawFog,
  tollkeeper: drawTollkeeper,
  monolith: drawMonolith,
}
