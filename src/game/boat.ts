import { approach, clamp, mix, smooth } from './math'
import { current, type Place } from './stages'
import type { Stats } from './economy'
import { FUEL, JUMP, RACE, SLIP, SURGE, THROTTLE } from './balance'

/** The hull is heavy at first, pulls hardest once it planes, and eases off near its top speed. */
const pull = (u: number) => (0.3 + 0.7 * smooth(u / 0.42)) * clamp((1 - u) / 0.6)
// Time from 0 to 95% for a pull of 1, so that upgrades can be stated in seconds.
let effort = 0
for (let u = 0; u < 0.95; u += 0.0005) effort += 0.0005 / pull(u)

export class Boat {
  x = 0
  previousX = 0
  vx = 0
  steer = 0
  /** Share of the cruising speed. Exceeds 1 while a boost gate is active. */
  throttle = 0
  /** Speed along the course in m/s. The speedometer may show more, see Race.speed. */
  speed = 0
  /** Engine output from 0 (stopped) to 1. Spools down when the throttle closes or the tank is empty. */
  thrust = 1
  /** 0 with the throttle open, 1 when the hull has settled and turns tightly. */
  bite = 0
  boost = 0
  /** Seconds left of the finishing move. */
  surge = 0
  /** Share by which skilful steering currently raises the speed limit. */
  slip = 0
  shield = 0
  air = 0
  airTime = 0
  height = 0
  pitch = 0
  launchHeight = 0
  hitKick = 0

  /** A small push for a near miss or a clean turn. */
  push(amount: number) {
    this.slip = Math.min(SLIP.limit, this.slip + amount * 0.6)
    this.throttle = Math.max(this.throttle, Math.min(this.throttle + amount, 1 + this.slip))
  }

  launch(big = false) {
    const { seconds, height, reach } = big ? JUMP.big : JUMP.small
    // A fast boat must not fly over a whole waterway.
    this.air = this.airTime = Math.min(seconds, reach / Math.max(1, this.speed))
    this.launchHeight = height
  }

  update(dt: number, input: number, place: Place, stats: Stats, time: number, powered: boolean) {
    const wasFlying = this.air > 0
    this.air = Math.max(0, this.air - dt)
    this.boost = Math.max(0, this.boost - dt)
    this.surge = Math.max(0, this.surge - dt)
    this.slip = Math.max(0, this.slip - SLIP.fade * dt)
    this.shield = Math.max(0, this.shield - dt)
    const f = this.airTime ? this.air / this.airTime : 0
    this.height = this.launchHeight * 4 * f * (1 - f)
    this.pitch = this.air > 0 ? (f - 0.5) * 0.66 : approach(this.pitch, 0, 12, dt)
    this.thrust = approach(this.thrust, powered ? 1 : 0, powered ? 5 : 2.6, dt)
    const rush = Math.max(this.boost ? RACE.boostSpeed : 0, this.surge ? SURGE.speed : 0)
    const limit = 1 + this.slip
    if (rush) this.throttle = approach(this.throttle, rush, 3.9 * this.thrust, dt)
    else if (this.throttle > limit)
      this.throttle = Math.max(limit, approach(this.throttle, limit - 0.02, 0.9, dt))
    else if (this.throttle < 1) {
      this.throttle += (effort / stats.spoolUp) * pull(this.throttle) * this.thrust * dt
      if (powered && this.throttle > 0.995) this.throttle = 1
    }
    const drag = (1 - this.thrust) * (FUEL.drag * this.throttle + FUEL.friction)
    this.throttle = Math.max(0, this.throttle - drag * dt)
    this.speed = stats.cruise * this.throttle
    this.previousX = this.x
    this.steer = approach(this.steer, input, 17 + stats.grip * 0.44, dt)
    // The rudder needs water flowing past it. A drifting boat cannot slide sideways.
    const flow = Math.sqrt(clamp(this.speed / 11))
    const force = current(place.stage.id, time) / stats.turn
    this.bite = approach(this.bite, powered ? 0 : 1, THROTTLE.bite, dt)
    const authority = mix(THROTTLE.open, THROTTLE.lifted, this.surge ? 1 : this.bite)
    const sideMax = stats.lateral * Math.min(1.54, 0.89 + this.speed / 92) * flow * authority
    this.vx = approach(this.vx, this.steer * sideMax + force, stats.grip * (this.air ? 0.54 : 1), dt)
    this.x += dt * (this.vx + this.hitKick)
    this.hitKick = approach(this.hitKick, 0, 6.5, dt)
    const side = Math.sign(this.x)
    if (Math.abs(this.x) > place.width) {
      this.x = place.width * side
      this.vx = Math.min(0, this.vx * side) * side
    }
    return { landed: wasFlying && !this.air }
  }
}
