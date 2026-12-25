import { Impacts, Passage, SternTrack } from './displacement'
import { WaveSpectrum } from './spectrum'
import { SurfaceRing } from './sounding'
import { Drop } from './drop'
import { Vector2, Vector4 } from 'three'
import { clamp, mix, smooth } from '../game/math'
import { type Entity, isBoat, isObstacle, isTanker, SHIPS } from '../game/course'
import { crestDistance, dryPassage, swellHeight, type Place } from '../game/stages'
import type { Race } from '../game/race'
import { WEATHER } from './weather'

// Heading and the origin of the two diverging crests are shared by the
// floating hull, the water mesh, the CPU draft sampler and airborne spray.
export const driftAngle = (e: Entity) => clamp(e.vx * (isTanker(e.kind) ? 0.009 : 0.029), -0.23, 0.23)
export const wakeOrigin = (halfLength: number) => Math.max(0, 0.93 * halfLength - 1.46)

// At the transom the water inherits the heading of the keel. Farther
// astern the previously emitted wake stays fixed in world coordinates
// even if the vessel cuts across another racing line.
const stations = [3, 7, 13, 23]
export function crossing(keel: Vector2, curve: Vector4, z: number) {
  const t = Math.max(0, z - keel.x)
  return (
    -Math.min(z, keel.x) * keel.y +
    curve.x * clamp(t / 3) +
    (curve.y - curve.x) * clamp((t - 3) / 4) +
    (curve.z - curve.y) * clamp((t - 7) / 6) +
    (curve.w - curve.z) * clamp((t - 13) / 10)
  )
}
export const crossingShader = `
uniform vec4 path[8];
float crossing(vec2 keel, vec4 curve, float z){
 float t=max(.0,z-keel.x);
 vec4 delta=curve-vec4(.0,curve.xyz);
 vec4 u=clamp((t-vec4(.0,3.,7.,13.))/vec4(3.,4.,6.,10.),.0,1.);
 return -min(z,keel.x)*keel.y+dot(delta,u);
}
`
// All sample coordinates here use render-space z (negative ahead of the player).
// The same coefficients drive the tessellated water in water.vert. A hull
// averages the pressure over its waterline; spray originates at the surface.
export class WakeField {
  // World-space longitudinal datum and aft direction. This vessel is
  // outside the lane and can still send a crest through the racing line.
  readonly transit = new Vector4(0, 0, 0, 0)
  readonly drop = new Drop()
  readonly dive = new SurfaceRing()
  readonly track = new SternTrack()
  readonly impacts = new Impacts()
  readonly keels = Array.from({ length: 8 }, () => new Vector2())
  readonly hulls = Array.from({ length: 8 }, () => new Vector4())
  readonly path = Array.from({ length: 8 }, () => new Vector4(0, 0, 0, 0))
  private history = new WeakMap<Entity, Passage>()
  private sources: (Entity | undefined)[] = []
  count = 1
  wind = 0
  /** Distances ahead between which there is no water. */
  readonly gap = new Vector2(1e4, 1e4)
  crest = 1e4
  readonly spectrum = new WaveSpectrum()
  prepare(place: Place, time: number, travel: number, run: Race | null, low: boolean) {
    const { from, to } = dryPassage(travel)
    this.gap.set(from, to)
    this.transit.set(0, 0, 0, 0)
    this.track.update(run, travel)
    this.crest = crestDistance(place)
    this.drop.prepare(place, run?.boat)
    this.dive.update(place, run?.elapsed ?? time)
    this.wind = mix(WEATHER[place.stage.id].wind, WEATHER[place.next.id].wind, place.blend)
    this.spectrum.advance(time, travel, this.wind)
    this.impacts.update(run, low, this)
    const b = run?.boat
    this.keels[0].set(1.45, 0)
    this.hulls[0].set(b?.x ?? 0, 0, 0.668, b ? clamp(b.throttle) * (1 - smooth(b.height * 1.4)) : 0)
    this.count = 1
    this.sources.length = 1
    if (!run) return
    for (const e of run.course.entities) {
      if (e.z < -6 || e.z > 112 || e.removed || e.flight || !isObstacle(e.kind) || !isBoat(e.kind)) continue
      const { length, width } = SHIPS[e.kind]
      const angle = driftAngle(e)
      let track = this.history.get(e)
      if (!track) {
        track = new Passage()
        this.history.set(e, track)
      }
      track.record(travel + e.z, e.x - length * angle, 0.57)
      if (e.z > 62 || this.count >= (low ? 4 : 8)) continue
      const i = this.count++
      this.sources[i] = e
      track.offsets(this.path[i], stations)
      this.keels[i].set(length, angle)
      this.hulls[i].set(e.x, -e.z, width, clamp(e.velocity / 8, 0.28, 1))
    }
  }

  private attitude = { level: 0, pitch: 0, roll: 0 }
  /** Fit a water plane to four draft stations and the centre of flotation.
   * Short racers follow the chop, long barges average it over the keel. */
  support(x: number, z: number, center: number, halfBeam: number, halfLength: number, source?: Entity) {
    const interacts = !!source && z > -65 && this.count > 1
    const aft = 0.82 * halfLength,
      side = 0.86 * halfBeam
    const fore = this.height(x, z - aft, interacts, source),
      stern = this.height(x, z + aft, interacts, source)
    const port = this.height(x - side, z, interacts, source),
      starboard = this.height(x + side, z, interacts, source)
    const plane = this.attitude
    plane.level = center * 0.38 + (fore + stern) * 0.195 + (port + starboard) * 0.115
    plane.pitch = clamp(Math.atan2(fore - stern, 2 * aft), -0.72, 0.42)
    plane.roll = clamp(Math.atan2(starboard - port, 2 * side), -0.38, 0.38)
    return plane
  }

  /** Share of the liquid that is lava. It does not cool down before it ends in space. */
  molten({ stage, next, offset, blend }: Place) {
    if (stage.id === 'lava' || (stage.id === 'galaxy' && offset < 20)) return 1
    return next.id === 'lava' ? blend : 0
  }
  /** 1 where there is water at the given distance ahead, 0 in space. */
  afloat(ahead: number) {
    return Math.max(1 - smooth((ahead - this.gap.x + 4) / 4), smooth((ahead - this.gap.y) / 4))
  }

  height(x: number, z: number, withWakes = false, ignore?: Entity) {
    const wet = this.afloat(-z)
    if (!wet) return 0
    const windSea = this.spectrum.height(x, z)
    let h = this.drop.water(z) + swellHeight(this.crest, -z, x) + windSea
    const ship = this.transit
    if (ship.w !== 0) {
      const along = (x - ship.x) * ship.z + (z - ship.y) * ship.w - 74
      const lateral = Math.abs((x - ship.x) * ship.w - (z - ship.y) * ship.z)
      h += transitWave(along, lateral)
    }
    if (withWakes)
      for (let i = 1; i < this.count; i++) {
        if (ignore && this.sources[i] === ignore) continue
        const hull = this.hulls[i],
          along = z - hull.y,
          aft = along - wakeOrigin(this.keels[i].x)
        if (aft < 0 || aft > 42) continue
        const d =
          Math.abs(x - hull.x - crossing(this.keels[i], this.path[i], along)) - hull.z * 0.88 - aft * 0.214
        h +=
          0.146 *
          hull.w *
          smooth(aft / 2.4) *
          Math.exp(-aft * 0.076 - 1.58 * (Math.sqrt(d * d + 0.015625) - 0.125)) *
          Math.cos(4.6 * d)
      }
    return h * wet
  }
}

// Kelvin envelope sin(theta) = 1/3. Match the free wake in water.vert.
// Scale amplitude to a displacement vessel making ~7.2 kt in a restricted channel.
export function transitWave(aft: number, lateral: number) {
  if (aft <= 0 || aft > 285) return 0
  const d = lateral - 9.65 - aft / Math.sqrt(8)
  if (Math.abs(d) > 42) return 0
  return (
    0.238 *
    smooth(aft / 9) *
    Math.exp(-aft * 0.0101 - 0.197 * Math.abs(d)) *
    Math.cos(1.24 * d) *
    (1 - smooth((aft - 197) / 88))
  )
}
