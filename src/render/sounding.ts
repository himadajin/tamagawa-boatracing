import { Vector4 } from 'three'
import { smooth } from '../game/math'
import type { Place } from '../game/stages'

/** Stations where an animal waits beside the route. They alternate between starboard and port. */
export const PODS = [374, 1034] as const
export const SHOAL = [163, 451, 962, 1438] as const
export const flank = (index: number) => (index % 2 ? -1 : 1)
/** The next animal, or the last one while its wake still spreads astern. */
function closest(stations: readonly number[], offset: number) {
  const next = stations.findIndex((at) => offset < at + 33)
  return next < 0 ? stations.length - 1 : next
}

/** Both the model and its surface disturbance use waterway coordinates.
 * Progress is keyed to the vessel's approach, so an animal can clear the
 * shipping channel at any upgrade level. Body undulation uses simulation time. */
export function sounding(distance: number) {
  const approach = smooth((260 - distance) / 185)
  return {
    x: 15.74 - 4.51 * approach,
    z: 4.63 - 6.16 * approach,
    pitch: smooth((196 - distance) / 110),
    depth: smooth((102 - distance) / 76),
    breath: smooth((distance - 62) / 84) * smooth((291 - distance) / 57),
  }
}
export function swimming(at: number, t: number, distance: number) {
  const s = flank(SHOAL.findIndex((station) => station === at))
  return {
    x: s * (17.61 + 1.07 * Math.cos(0.366 * t) - 1.67 * smooth((135 - distance) / 96)),
    z: 6.77 * Math.sin(0.261 * t + at),
    depth: smooth((58 - distance) / 41),
    rise: 1 - smooth((distance - 181) / 110),
  }
}

/** Centre and spreading radius, in metres, of the most recent dive. Only
 * one animal can be close enough to leave a visible pressure ring at a time. */
export class SurfaceRing extends Vector4 {
  update(place: Place, t: number) {
    const { stage, offset } = place
    this.w = 0
    if (stage.id === 'pacific') {
      const i = closest(PODS, offset)
      const d = PODS[i] - offset
      const { x, z, pitch, depth } = sounding(d)
      const release = smooth((94 - d) / 112)
      const amplitude = (0.41 + 0.75 * pitch + 0.23 * depth) * smooth((260 - d) / 134) * smooth((d + 17) / 48)
      this.set(flank(i) * (x - 1.11), z - d + 2.14, 1.36 + 5.71 * release, amplitude)
    } else if (stage.id === 'ancient') {
      const at = SHOAL[closest(SHOAL, offset)]
      const d = at - offset
      const { x, z, rise, depth } = swimming(at, t, d)
      const amplitude = (0.36 + 0.32 * depth) * rise * smooth((d + 17) / 38)
      this.set(x - 1.31 * Math.sign(x), z - d - 1.02, 1.204 + 3.4 * smooth((55 - d) / 69), amplitude)
    }
  }
}
