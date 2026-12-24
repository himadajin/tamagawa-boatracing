import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import type { Entity } from '../game/course'
import { smooth } from '../game/math'
import { ISO20, deckLoad } from './marine'

interface Load {
  tank: boolean
  color: number
  start: Vector3
  transform: Matrix4
  touched: boolean
}
interface Deck {
  rotation: Quaternion
  height: number
  loads: Load[]
  lastPort: number
  lastStarboard: number
}
export interface Splash {
  x: number
  station: number
  start: number
  energy: number
  radius: number
  speed: number
}
export interface WaterLevel {
  height(x: number, z: number): number
}
const { width, height, length } = ISO20
const orient = new Quaternion(),
  angles = new Euler(),
  point = new Vector3(),
  unit = new Vector3(1, 1, 1)

/** A dry hold rigidly follows its vessel. At release, carry the last
 * attitude into free flight and test each oriented frame against the waves.
 * A WeakMap keeps this purely visual and tied to the entity's lifetime. */
export class Stowage {
  private decks = new WeakMap<Entity, Deck>()
  private deck(e: Entity) {
    let d = this.decks.get(e)
    if (!d) {
      d = { rotation: new Quaternion(), height: 0, loads: [], lastPort: -1, lastStarboard: -1 }
      this.decks.set(e, d)
    }
    return d
  }

  stowed(e: Entity, ship: Matrix4) {
    const d = this.deck(e)
    d.height = ship.elements[13]
    d.rotation.setFromRotationMatrix(ship)
  }

  released(e: Entity) {
    return this.decks.get(e)?.loads
  }

  step(e: Entity, time: number, flow: number, sea: WaterLevel, splashes: Splash[]) {
    const d = this.deck(e)
    if (!d.loads.length) {
      for (const item of deckLoad(e.id, e.kind === 'bullion')) {
        const start = new Vector3(item.x, item.y, item.z).applyQuaternion(d.rotation)
        d.loads.push({ tank: item.tank, color: item.color, start, transform: new Matrix4(), touched: false })
      }
    }
    const f = Math.max(0, e.flight - 0.001)
    for (let j = 0; j < d.loads.length; j++) {
      const parcel = d.loads[j],
        start = parcel.start
      const a = j * 2.4 + e.id
      const side = Math.sign(start.x - (e.strike ?? 0)) || Math.sign(e.vx) || 1
      const x = e.x0 + start.x + side * f * (14.4 + Math.cos(a) * 3.6 + 0.44 * start.y)
      const y =
        d.height + start.y + f * (6.7 + 3.4 * Math.sin(a + 0.49) - 14.7 * f) - 4 * smooth((f - 0.96) / 0.29)
      const z = -e.z + start.z + f * (Math.sin(a) * 7.1 - 1.7)
      angles.set(f * Math.sin(j * 7) * 2.7, f * ((j % 8) - 4) * 0.4, -side * f * (3 + 1.2 * Math.cos(a)))
      orient.setFromEuler(angles).multiply(d.rotation)
      parcel.transform.compose(point.set(x, y, z), orient, unit)
      if (parcel.touched) continue
      const m = parcel.transform.elements
      // The first wetted corner precedes the centre by up to half a
      // container length. Offset the splash toward that contact point.
      const h = (width * Math.abs(m[1]) + height * Math.abs(m[5]) + length * Math.abs(m[9])) * 0.5
      if (y - h > sea.height(x, z)) continue
      parcel.touched = true
      const last = side < 0 ? 'lastPort' : 'lastStarboard'
      if (f - d[last] < 0.137) continue
      d[last] = f
      const dx = -Math.tanh(6 * m[1]) * width * 0.5,
        dy = -Math.tanh(6 * m[5]) * height * 0.5,
        dz = -Math.tanh(6 * m[9]) * length * 0.5
      const px = x + m[0] * dx + m[4] * dy + m[8] * dz
      const pz = z + m[2] * dx + m[6] * dy + m[10] * dz
      splashes.push({
        x: px,
        station: flow - pz,
        start: time,
        energy: parcel.tank ? 1.52 : 1.19,
        radius: 1.08,
        speed: e.flySpeed * 0.48,
      })
    }
  }
}
