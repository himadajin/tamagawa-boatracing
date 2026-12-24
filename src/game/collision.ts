import { GATE_OFFSET, isBoat, isObstacle, isTanker, SHIPS, type Entity, type Obstacle } from './course'
import type { Boat } from './boat'
import type { Stats } from './economy'
import { clamp, mix, smooth } from './math'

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

export function collision(ship: Boat, obj: Entity, stats: Stats, lap: number, fever: boolean) {
  const kind = obj.kind as Obstacle
  const { width, length, armor } = SHIPS[kind]
  if (obj.passed || obj.flight || (obj.z > length + 4 && obj.prevZ > length + 4)) return
  const x = obj.x - ship.x,
    oldX = obj.prevX - ship.previousX
  const heightLimit = kind === 'pier' ? 8 : isTanker(kind) ? 4.8 : kind === 'log' ? 0.65 : 1.49
  const rx = width + 0.586,
    rz = length + 1.29
  const hit = swept(oldX, obj.prevZ, x, obj.z, rx, rz)
  const wash = stats.wake > 0 && swept(oldX, obj.prevZ, x, obj.z, rx + stats.wake, rz * 0.58)
  const relative = Math.hypot(ship.speed - obj.velocity, ship.vx - obj.vx)
  const angle = clamp(Math.abs(x) / rx)
  const strength = stats.strength * (0.6 + clamp(relative / 20, 0, 1.5) * 0.64) * mix(1.11, 0.78, angle)
  const threshold = armor * (1 + lap * 0.38)
  const breakable = kind !== 'pier' && (strength >= threshold || (fever && armor < 10))
  if (ship.height < heightLimit) {
    if ((hit || wash) && breakable) return 'smash'
    if (hit && !ship.shield && !fever) return 'bump'
    if (hit && (isTanker(kind) || kind === 'pier')) return 'slide'
  }
  if (obj.z < 0) {
    if (!isBoat(kind)) return 'avoid'
    return Math.abs(x) < rx + 1.17 && ship.height < 1.5 ? 'near' : 'pass'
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
    e.y = Math.max(0, e.flight * (12.3 - e.flight * 9.8)) * (big ? 1.44 : 1)
  } else if (isObstacle(e.kind)) {
    e.z += e.velocity * dt
    if (e.velocity > 0) {
      const amplitude = isTanker(e.kind) ? 0.44 : 1.17
      const limit = width - SHIPS[e.kind].width
      e.x = clamp(e.x0 + amplitude * Math.sin(e.age * 0.79 + e.id * 3.48), -limit, limit)
      e.vx = (e.x - e.prevX) / dt
    }
  } else e.z += e.velocity * dt
}

export function chainContact(from: Entity, other: Entity) {
  if (
    from === other ||
    from.flight < 0.06 ||
    other.flight ||
    other.removed ||
    !isObstacle(other.kind) ||
    other.kind === 'pier' ||
    other.passed
  )
    return false
  const a = SHIPS[from.kind as Obstacle],
    b = SHIPS[other.kind]
  if (b.armor > a.armor * 1.8) return false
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
