import { approach } from './math'
import { current, type Place } from './stages'
import { scrollSpeed, type Stats } from './economy'
import { RACE } from './balance'

export class Boat {
  x = 0
  previousX = 0
  vx = 0
  steer = 0
  throttle = 0
  speed = 0
  integrity = 100
  boost = 0
  shield = 0
  air = 0
  airTime = 0
  height = 0
  pitch = 0
  launchHeight = 0
  hitKick = 0
  driftTime = 0

  launch(big = false) {
    this.air = this.airTime = big ? 2.3 : 1.36
    this.launchHeight = big ? 7 : 2.85
  }

  update(dt: number, input: number, place: Place, stats: Stats, time: number, fever: boolean) {
    const wasFlying = this.air > 0
    this.air = Math.max(0, this.air - dt)
    this.boost = Math.max(0, this.boost - dt)
    this.shield = Math.max(0, this.shield - dt)
    const f = this.airTime ? this.air / this.airTime : 0
    this.height = this.launchHeight * 4 * f * (1 - f)
    this.pitch = this.air > 0 ? (f - 0.5) * 0.66 : approach(this.pitch, 0, 12, dt)
    const target = (fever ? RACE.feverSpeed : 1) * (this.boost ? RACE.boostSpeed : 1)
    this.throttle = approach(this.throttle, target, this.boost || fever ? 3.9 : stats.acceleration, dt)
    if (Math.abs(this.throttle - target) < 0.001) this.throttle = target
    this.speed = scrollSpeed(stats.log, this.throttle)
    this.previousX = this.x
    this.steer = approach(this.steer, input, 17 + stats.grip * 0.44, dt)
    const force = current(place.stage.id, time) / stats.turn
    const sideMax = stats.lateral * Math.min(1.54, 0.89 + this.speed / 92)
    this.vx = approach(this.vx, this.steer * sideMax + force, stats.grip * (this.air ? 0.54 : 1), dt)
    this.x += dt * (this.vx + this.hitKick)
    this.hitKick = approach(this.hitKick, 0, 6.5, dt)
    const side = Math.sign(this.x)
    const atBank = Math.abs(this.x) > place.width
    if (atBank) {
      this.x = place.width * side
      this.vx = Math.min(0, this.vx * side) * side
    }
    this.driftTime =
      !atBank && !this.air && Math.abs(this.vx) > sideMax * 0.68
        ? this.driftTime + dt
        : Math.max(0, this.driftTime - dt * 0.72)
    return { landed: wasFlying && !this.air, atBank }
  }
}
