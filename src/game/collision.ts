import { COLLISION } from './balance'
import {
  GATE_OFFSET,
  isBoat,
  isMajor,
  isObstacle,
  isTanker,
  SHIPS,
  type Entity,
  type Obstacle,
} from './course'
import type { Boat } from './boat'
import type { Stats } from './economy'
import { clamp, mix, smooth } from './math'
import { toughness } from './stages'

// Intersection of a swept point with an expanded box. X and Z must overlap at the SAME time.
export function swept(x1: number, z1: number, x2: number, z2: number, rx: number, rz: number) {
  const dx = x2 - x1,
    dz = z2 - z1
  let enter = 0,
    exit = 1
  if (Math.abs(dx) < 1e-8) {
    if (Math.abs(x1) > rx) return false
  } else {
    const a = (-rx - x1) / dx,
      b = (rx - x1) / dx
    enter = Math.max(enter, Math.min(a, b))
    exit = Math.min(exit, Math.max(a, b))
  }
  if (Math.abs(dz) < 1e-8) {
    if (Math.abs(z1) > rz) return false
  } else {
    const a = (-rz - z1) / dz,
      b = (rz - z1) / dz
    enter = Math.max(enter, Math.min(a, b))
    exit = Math.min(exit, Math.max(a, b))
  }
  return enter <= exit
}

/** Hardness of one obstacle in a given waterway, including earlier damage. */
export const hardness = (e: Entity, area: number) =>
  SHIPS[e.kind as Obstacle].armor * toughness(area) * e.wear

/** What the boat can break at its closing speed. One racer in the first waterway counts as 1. */
export function impactOf(ship: Boat, e: Entity, stats: Stats) {
  const relative = Math.hypot(ship.speed - e.velocity, ship.vx - e.vx)
  return (stats.strength * relative) / COLLISION.reference
}
const SQUARE = 1.05
/** Racers in a row that a boat at full speed breaks before one of them repels it. */
export function breakable(stats: Stats) {
  const { speed, armor } = SHIPS.racer
  let ratio = (stats.strength * (stats.cruise - speed) * SQUARE) / COLLISION.reference / armor
  let count = 0
  while (ratio >= 1 && count < 999) {
    ratio -= COLLISION.cost
    count++
  }
  return count
}

export interface Contact {
  type: 'smash' | 'bump' | 'slide' | 'avoid' | 'near' | 'pass'
  /** Impact divided by hardness. The obstacle breaks from 1. */
  ratio: number
}
/** Impact divided by hardness if the two met at their present speeds and lateral offset. */
export function contactRatio(ship: Boat, obj: Entity, stats: Stats, area: number) {
  // A glancing blow transfers less energy than a square hit.
  const angle = clamp(Math.abs(obj.x - ship.x) / (SHIPS[obj.kind as Obstacle].width + 0.586))
  return (impactOf(ship, obj, stats) * mix(SQUARE, 0.85, angle)) / hardness(obj, area)
}

export function collision(ship: Boat, obj: Entity, stats: Stats, area: number): Contact | undefined {
  const kind = obj.kind as Obstacle
  const { width, length } = SHIPS[kind]
  if (obj.passed || obj.flight || (obj.z > length + 4 && obj.prevZ > length + 4)) return
  const x = obj.x - ship.x,
    oldX = obj.prevX - ship.previousX
  const rx = width + 0.586,
    rz = length + 1.29
  const hit = swept(oldX, obj.prevZ, x, obj.z, rx, rz)
  const wash = stats.wake > 0 && swept(oldX, obj.prevZ, x, obj.z, rx + stats.wake, rz * 0.58)
  const ratio = contactRatio(ship, obj, stats, area)
  if (ship.height < SHIPS[kind].height) {
    if ((hit || wash) && ratio >= 1) return { type: 'smash', ratio: hit ? ratio : Infinity }
    if (hit && !ship.shield) return { type: 'bump', ratio }
    if (hit && isMajor(kind)) return { type: 'slide', ratio }
  }
  if (obj.z < 0 && !hit) {
    if (!isBoat(kind)) return { type: 'avoid', ratio }
    return { type: Math.abs(x) < rx + 1.17 && ship.height < 1.5 ? 'near' : 'pass', ratio }
  }
}
export function updateEntity(e: Entity, dt: number, travel: number, width: number) {
  e.prevX = e.x
  e.prevZ = e.z
  e.age += dt
  e.z -= travel
  if (e.flight) {
    e.flight += dt
    const big = isTanker(e.kind)
    if (big) {
      // Initial sideways impulse is strongly damped by broadside drag.
      // Integrate analytically so cargo, chain hits and the visible hull agree.
      const air = e.flight - 0.001
      const slide = SHIPS.tanker.width * 1.34 * (1 - Math.exp(-6.75 * air))
      e.x = e.x0 + e.vx * air + Math.sign(e.vx) * slide
    } else e.x += e.vx * dt
    e.z += e.flySpeed * dt
    e.y = Math.max(0, e.flight * (12.3 - e.flight * 9.8)) * (big ? 1.44 : e.lift)
    return
  }
  e.z += e.velocity * dt
  if (!isObstacle(e.kind)) return
  if (e.shoveX || e.shoveZ) {
    e.x0 += e.shoveX * dt
    e.x += e.shoveX * dt
    e.z += e.shoveZ * dt
    const decay = Math.exp(-3.4 * dt)
    e.shoveX = Math.abs(e.shoveX) < 0.05 ? 0 : e.shoveX * decay
    e.shoveZ = Math.abs(e.shoveZ) < 0.05 ? 0 : e.shoveZ * decay
  }
  if (e.velocity > 0) {
    const limit = width - SHIPS[e.kind].width
    e.x0 = clamp(e.x0, -limit, limit)
    // Ease into the weave. A jump at the start would count as sideways speed.
    const amplitude = (isTanker(e.kind) ? 0.44 : 0.6) * clamp(e.age)
    e.x = clamp(e.x0 + amplitude * Math.sin(e.age * 0.79 + e.id * 3.48), -limit, limit)
    e.vx = (e.x - e.prevX) / dt
  }
}

/** Faster traffic steers around slower obstacles instead of passing through them. */
export function yieldWay(e: Entity, others: Entity[], dt: number) {
  const a = SHIPS[e.kind as Obstacle]
  for (const o of others) {
    if (o === e || o.flight || !isObstacle(o.kind) || o.velocity > e.velocity - 0.4) continue
    const b = SHIPS[o.kind]
    const ahead = o.z - e.z
    if (ahead < -b.length || ahead > a.length + b.length + 11) continue
    const offset = e.x - o.x
    if (Math.abs(offset) > a.width + b.width + 0.7) continue
    e.x0 += (Math.sign(offset) || (e.id % 2 ? 1 : -1)) * dt * 4.2
    return
  }
}

/** A wreck without enough energy only pushes the other hull aside and sets it rocking. */
export function jostle(from: Entity, other: Entity) {
  if (other.age - other.jolt < 0.6) return false
  const a = SHIPS[from.kind as Obstacle],
    b = SHIPS[other.kind as Obstacle]
  const share = clamp(a.armor / b.armor, 0, 1.4)
  other.jolt = other.age
  other.shoveX += clamp((other.x - from.x) / (a.width + b.width), -1, 1) * 6 * share
  other.shoveZ += 5 * share
  from.energy *= 0.5
  return share > 0.2
}

export function chainContact(from: Entity, other: Entity) {
  if (
    from === other ||
    from.flight < 0.06 ||
    from.y > 1.9 ||
    other.flight ||
    other.removed ||
    !isObstacle(other.kind) ||
    other.kind === 'pier' ||
    other.passed
  )
    return false
  const a = SHIPS[from.kind as Obstacle],
    b = SHIPS[other.kind]
  if (Math.abs(from.z - other.z) > a.length + b.length + 2) return false
  return swept(
    from.prevX - other.prevX,
    from.prevZ - other.prevZ,
    from.x - other.x,
    from.z - other.z,
    a.width + b.width + 0.42,
    a.length + b.length + 0.32,
  )
}

// A flexible post yields independently of the pickup radius. It remains
// bowed in the wake for the short interval it is between the lens and hull.
export function deflectMarker(e: Entity, boat: Boat) {
  if (e.z > 2.72 || e.z < -4.7 || boat.height > 2.47) return
  const offset = boat.x - e.x
  const side = Math.sign(offset)
  const edge = Math.abs(Math.abs(offset) - GATE_OFFSET)
  if (edge >= 1.16) return
  const flex = (1 - smooth((edge - 0.68) / 0.48)) * smooth((2.72 - e.z) / 1.97)
  if (flex > Math.abs(e.gateFlex ?? 0)) e.gateFlex = flex * side
}
