import { SHIPS, type Obstacle } from './course'
import { STAGES } from './stages'

/** Extra equipment. It only raises prizes, so that it never replaces an upgrade. One piece fits at a time. */
export const GEAR = {
  sponsor: {
    name: 'スポンサー旗',
    effect: 'すべての賞金',
    detail: 'いつでも安定して稼げる。',
    /** Waterway that has to be reached once. */
    area: 1,
    prize: 2,
  },
  horn: {
    name: '連鎖ホーン',
    effect: '連鎖の賞金',
    detail: '群れに突っ込むほど稼げる。',
    area: 5,
    prize: 4,
  },
  ram: {
    name: '大物狙いの衝角',
    effect: '硬い相手の賞金',
    detail: '漁船、コンテナ、氷山、岩、タンカーが狙い目。',
    area: 9,
    prize: 4,
  },
  turbo: {
    name: 'まくり過給器',
    effect: '大まくり中の賞金',
    detail: 'ゲージも1.5倍の速さでたまる。',
    area: 15,
    prize: 3,
  },
} as const
export type GearId = keyof typeof GEAR
export const GEAR_IDS = Object.keys(GEAR) as GearId[]
/** Every completed lap raises the factor of all pieces by this ratio. */
const PER_LAP = 2
const CHARGE = 1.5
const HARD = 2.4

export const isGear = (id: unknown): id is GearId => typeof id === 'string' && Object.hasOwn(GEAR, id)
export const unlocked = (id: GearId, bestArea: number) => bestArea >= GEAR[id].area
export const factor = (id: GearId, bestArea: number) =>
  GEAR[id].prize * PER_LAP ** Math.floor(bestArea / STAGES.length)

/** A piece as it is fitted for one run. The factor stays the same until the next start. */
export interface Fitted {
  id: GearId
  factor: number
}
export const fit = (id: GearId | null, bestArea: number): Fitted | null =>
  id && unlocked(id, bestArea) ? { id, factor: factor(id, bestArea) } : null

/** Prize factor for one wreck. */
export function reward(gear: Fitted | null, kind: Obstacle, chain: number, surge: boolean) {
  if (!gear) return 1
  const applies = {
    // Raises every kind of prize and is therefore applied where all of them are paid.
    sponsor: false,
    horn: chain > 1,
    ram: SHIPS[kind].armor >= HARD,
    turbo: surge,
  }[gear.id]
  return applies ? gear.factor : 1
}
export const overall = (gear: Fitted | null) => (gear?.id === 'sponsor' ? gear.factor : 1)
export const charging = (gear: Fitted | null) => (gear?.id === 'turbo' ? CHARGE : 1)
