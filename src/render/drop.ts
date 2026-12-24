import { FALLS } from '../game/landmarks'
import { clamp, smooth } from '../game/math'
import type { Place } from '../game/stages'
import type { Boat } from '../game/boat'

// Keep the cockpit near the origin during the 57 m descent. The water and gorge
// move together, independently of camera easing and the craft's local jump arc.
export class Drop {
  brink = 1e4
  lower = 0
  active = false
  progress = 0
  prepare(p: Place, b?: Boat) {
    this.active = p.stage.id === 'falls'
    this.brink = 1e4
    this.progress = 0
    this.lower = 0
    if (!this.active) {
      if (p.next.id === 'falls' && p.stage.length - p.offset < 200) this.lower = -FALLS.height
      return
    }
    this.brink = FALLS.brink - p.offset
    const airborne = b && b.airTime === 2.3 && p.offset < FALLS.rapid - 2
    this.progress = this.brink > 0 ? 0 : airborne ? clamp(1 - b.air / b.airTime) : 1
    this.lower = FALLS.height * (this.progress * this.progress - 1)
  }
  water(z: number) {
    return this.active ? this.lower + FALLS.height * (1 - smooth(-(this.brink + z) / 23)) : 0
  }
  reward(z: number, pace: number) {
    const t = clamp(-(this.brink + z) / (2.3 * pace))
    return this.lower + FALLS.height * (1 - t * t)
  }
}
