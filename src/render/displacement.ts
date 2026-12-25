import { Vector4 } from 'three'
import { clamp, mix } from '../game/math'
import type { Race } from '../game/race'
import { SHIPS, isTanker } from '../game/course'
import { Stowage, type Splash, type WaterLevel } from './stowage'

// Sample in metres along the course, irrespective of the display refresh
// rate and race clock. Preserve station values in double precision over laps.
const samples = 48
export class Passage {
  private trail = new Float32Array(samples)
  private distance = new Float64Array(samples)
  private cursor = 0
  private held = -Infinity
  private x = 0
  private station = 0
  record(station: number, x: number, spacing: number, reset = false) {
    this.x = x
    this.station = station
    if (reset || station < this.held || station - this.held > 9) {
      this.trail.fill(x)
      this.distance.fill(station)
      this.held = station
      this.cursor = 0
    } else if (station - this.held >= spacing) {
      this.held = station
      this.cursor = (this.cursor + 1) % samples
      this.trail[this.cursor] = x
      this.distance[this.cursor] = station
    }
  }
  // Walk the buffer once for all four stations. If we just encountered a
  // new boat, continue the last recorded track straight into the distance.
  offsets(out: Vector4, spacing: readonly number[], origin = this.x) {
    let i = this.cursor
    let x = this.x,
      z = this.station
    for (let j = 0; j < 4; j++) {
      const at = this.station - spacing[j]
      while (this.distance[i] > at) {
        z = this.distance[i]
        x = this.trail[i]
        i = (i + samples - 1) % samples
        if (i === this.cursor || this.distance[i] === z) break
      }
      const span = z - this.distance[i]
      const f = span > 0 ? clamp((z - at) / span) : 0
      out.setComponent(j, mix(x, this.trail[i], f) - origin)
    }
  }
}

const closeStations = [0, 1.42, 2.84, 4.26]
export class SternTrack {
  readonly offsets = new Vector4()
  private track = new Passage()
  private last: Race | null = null
  update(run: Race | null, travel: number) {
    if (!run) {
      this.last = null
      this.offsets.setScalar(0)
      return
    }
    const x = run.boat.x
    const stern = x - 0.436 * clamp(run.boat.vx / 13, -1, 1)
    this.track.record(travel, stern, 0.142, run !== this.last)
    this.track.offsets(this.offsets, closeStations, x)
    this.last = run
  }
}

const limit = 5
/** Each short pressure wave and the droplets torn from its leading edge
 * use the same release point. Keep absolute stations on the CPU. */
export class Impacts {
  readonly rings = Array.from({ length: limit }, () => new Vector4())
  readonly jets = Array.from({ length: limit }, () => new Vector4())
  readonly origins = Array.from({ length: limit }, () => new Vector4())
  readonly cargo = new Stowage()
  private entries: Splash[] = []
  private contacts: Splash[] = []
  private last: Race | null = null
  private time = -1
  count = 0
  update(r: Race | null, low: boolean, sea?: WaterLevel) {
    if (!r || this.last !== r || this.time > r.elapsed) {
      this.last = r
      this.entries.length = this.count = 0
      this.time = -1
    }
    if (!r) return
    if (r.elapsed > this.time) {
      this.time = r.elapsed
      if (sea) {
        this.contacts.length = 0
        for (const e of r.course.entities)
          if (e.flight && isTanker(e.kind)) this.cargo.step(e, r.elapsed, r.flow, sea, this.contacts)
        if (this.contacts.length) {
          this.contacts.sort((a, b) => Math.abs(a.x - r.boat.x) - Math.abs(b.x - r.boat.x))
          this.entries.unshift(...this.contacts.slice(0, low ? 1 : 2))
        }
      }
      for (const e of r.events) {
        if (e.type !== 'burst') continue
        const hit = e.effect === 'impact' || e.effect === 'explosion' || e.effect === 'blast'
        if (!hit && (e.effect !== 'foam' || e.count < 22)) continue
        const ship = e.source && SHIPS[e.source]
        const width = ship ? ship.width : 0.668
        const energy = hit ? Math.min(1.94, 0.86 + 0.24 * width) : e.count >= 46 ? 1.14 : 0.71
        // A freighter's bow can be thirty metres ahead of the collision.
        // Displace water beside the visible transom, not its centre of mass.
        const near = ship ? Math.max(0.0, ship.length - width * 0.74) : 0
        this.entries.unshift({
          x: e.x,
          station: r.flow + e.z - near,
          start: r.elapsed,
          energy,
          radius: width * 0.76,
          speed: r.boat.speed,
        })
      }
    }
    this.count = 0
    // Prefer fresh impacts if an entire convoy capsizes.
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const event = this.entries[i]
      const age = r.elapsed - event.start
      if (age > 1.23 || i >= (low ? 2 : limit)) this.entries.splice(i, 1)
    }
    for (const e of this.entries) {
      const t = r.elapsed - e.start
      const z = r.flow - e.station
      const reach = (0.66 * e.speed * (1 - Math.exp(-2.9 * t))) / 2.9
      if (z - reach > 8.1 || z < -99) continue
      const i = this.count++
      const radius = e.radius + t * (2.6 + e.energy * 1.53)
      const power = e.energy * Math.exp(-t * 2.76)
      this.rings[i].set(e.x, z, radius, power)
      this.jets[i].set(e.x, z - reach, t, e.energy)
      this.origins[i].set(e.radius, reach, 0, 0)
    }
  }
}

export const trailShader = `
uniform vec4 transom;
float followPath(float aft){
 float t=max(.0,aft)/1.42;
 return mix(.0,transom.x,clamp(t,.0,1.))
       +(transom.y-transom.x)*clamp(t-1.,.0,1.)
       +(transom.z-transom.y)*clamp(t-2.,.0,1.)
       +(transom.w-transom.z)*clamp(t-3.,.0,1.);
}`
