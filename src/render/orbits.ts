import { equatorial, galacticPole } from './catalog'
import { Vector3, Vector4, MathUtils } from 'three'
import { clamp, mix, smooth } from '../game/math'
import type { Place } from '../game/stages'

// Project exact directions from the indicated observing stations. The playable
// route is local, in metres. Planetary intercepts use their own double precision
// kilometre coordinates and never enter the near-field frustum.
export const EARTH = { radius: 6371, atmosphere: 100, altitude: 12_000, cloudHeight: 9 }
export const SATURN = {
  radius: 60_268,
  polarRadius: 54_364,
  distance: 132_600,
  inner: 74_658,
  outer: 136_775,
  fringes: 140_180,
}
export const MOON = { radius: 1737.4, orbit: 384_400 }
export const M31 = { distance: 2_500_000, diameter: 260_000, inclination: 77 } // light-years
export const angularRadius = (radius: number, distance: number) => Math.asin(radius / distance)

function sight(azimuth: number, elevation: number) {
  const a = MathUtils.degToRad(azimuth)
  const h = MathUtils.degToRad(elevation)
  return new Vector3(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h))
}
function axis(center: Vector3, latitude: number, roll: number) {
  const east = new Vector3(-center.z, 0, center.x).normalize()
  const north = new Vector3().crossVectors(east, center)
  const a = MathUtils.degToRad(latitude)
  return north
    .applyAxisAngle(center, MathUtils.degToRad(roll))
    .multiplyScalar(Math.cos(a))
    .addScaledVector(center, -Math.sin(a))
}
function object(center: Vector3, radius: number, distance: number) {
  return { value: new Vector4(center.x, center.y, center.z, radius / distance) }
}

// Low enough for the planet to fill the view below the course. Its limb runs just under the horizon.
const earth = sight(-5, -23.2),
  earthRange = EARTH.radius + EARTH.altitude
const lunar = sight(9.27, 11.83)
const axial = earthRange * earth.dot(lunar)
const lunarRange = axial + Math.sqrt(MOON.orbit ** 2 - earthRange ** 2 + axial ** 2)
// Skim the A ring three degrees above its plane, which coincides with the plane of the course.
const giant = sight(21, -3)
const black = sight(0.141, 8.3)
const m31 = sight(-2.64, 9.33)
export const deneb = sight(7.32, 17.81)
export const station = {
  // Fixed backgrounds at distant observing stations. A few kilometres of
  // surface travel cannot visibly shift a source several parsecs away.
  equator: { value: equatorial(deneb, 310.3579, 45.2803, -90) },
  localGroup: { value: equatorial(m31, 10.684583, 41.269444, -16.4) },
  galaxyPole: { value: galacticPole },
  earth: object(earth, EARTH.radius, earthRange),
  northPole: { value: axis(earth, 18, -19) },
  meridian: { value: earth.clone() },
  air: { value: EARTH.atmosphere / EARTH.radius },
  weatherDeck: { value: EARTH.cloudHeight / EARTH.radius },
  moon: object(lunar, MOON.radius, lunarRange),
  saturn: object(giant, SATURN.radius, SATURN.distance),
  saturnPole: { value: axis(giant, 3, 0) },
  polarRatio: { value: SATURN.polarRadius / SATURN.radius },
  galactic: { value: m31 },
  spiral: {
    value: new Vector4(
      (M31.diameter * 0.5) / M31.distance,
      Math.cos(MathUtils.degToRad(M31.inclination)),
      0.81,
      0.58643,
    ),
  },
  abyss: { value: black },
  discPole: { value: axis(black, 13.8, -9.7) },
  /** Sunlight on the earth. The boat outruns its rotation and flies from day into night. */
  daybreak: { value: new Vector3(0, 1, 0) },
  /** Apparent size of the black hole, relative to the distance its light paths were solved for. */
  closeness: { value: 1 },
  /** Centre of our own galaxy as seen from its edge, in units of its radius. */
  homeward: { value: new Vector3(-0.13, -0.226, -1.17) },
}

// In units of each planet's radius: where it stands during its stage, and how
// far the boat travels past it on the way out.
const berths = {
  earth: { at: earth.clone().multiplyScalar(earthRange / EARTH.radius), past: new Vector3(0.2, 1.5, -2.9) },
  saturn: {
    at: giant.clone().multiplyScalar(SATURN.distance / SATURN.radius),
    past: new Vector3(-1.3, 1.2, -1.9),
  },
}
const noon = earth.clone().negate()
const evening = new Vector3(1, 0, 0).addScaledVector(noon, -noon.x).normalize()
const place = new Vector3()
function moor(target: Vector4, berth: (typeof berths)['earth'], away: number, reach: number) {
  place.copy(berth.at).multiplyScalar(reach).addScaledVector(berth.past, -away)
  const distance = place.length()
  target.set(place.x / distance, place.y / distance, place.z / distance, 1 / distance)
}
/** How dark the earth below is, from 0 to 1. */
export function nightfall(p: Place) {
  if (p.stage.id !== 'galaxy') return 0
  const progress = p.offset / p.stage.length
  return smooth((progress - 0.34) / 0.24) * (1 - p.blend)
}
/** Fly over the earth into its night, then on towards Saturn, across its rings and past it.
 * Every station keeps changing on the way. A planet this large cannot simply dissolve
 * into the stars at the end of its stage. */
export function voyage(p: Place) {
  const left = p.stage.length - p.offset
  const leave = clamp((260 - left) / 205) ** 2
  const is = (id: string) => Number(p.stage.id === id)
  const progress = (id: string) =>
    is(id) ? p.offset / p.stage.length : Number(p.index > 0 && p.next.id !== id)
  moor(station.earth.value, berths.earth, is('galaxy') * leave, 1)
  // The terminator sweeps across the visible face and leaves a crescent on the side of the sun.
  const hour = MathUtils.degToRad(mix(16, 121, smooth((progress('galaxy') - 0.04) / 0.72)))
  station.daybreak.value.copy(noon).multiplyScalar(Math.cos(hour)).addScaledVector(evening, Math.sin(hour))
  // Come in over the edge of the rings, cross the Cassini Division and descend towards the B ring.
  const orbit = progress('saturn')
  const near = is('galaxy') ? 0 : clamp(orbit / 0.43)
  const reach = 1 + 2.4 * (1 - near) ** 2 - 0.25 * smooth((orbit - 0.4) / 0.5)
  moor(station.saturn.value, berths.saturn, is('saturn') * leave, reach)
  station.closeness.value = mix(0.56, 1.5, progress('hole') ** 1.4)
  const exile = smooth(progress('edge'))
  station.homeward.value.set(mix(-0.05, -0.2, exile), mix(-0.1, -0.52, exile), mix(-0.82, -1.36, exile))
  station.spiral.value.x = ((M31.diameter * 0.5) / M31.distance) * mix(0.8, 1.9, exile)
}

export function visibility(p: Place, id: string) {
  return p.stage.id === id ? 1 - p.blend : p.next.id === id ? p.blend : 0
}
export function orbitalLeg(p: Place) {
  return (p.index >= 16 ? 1 - p.blend : 0) + (p.index >= 15 && p.index < 19 ? p.blend : 0)
}

// A brief unobstructed stellar field separates physically distant observing
// stations. Keep the source direction stable while either globe is visible.
export function stationOpacity(p: Place, id: string) {
  if (p.index < 16 || p.index >= 19) return visibility(p, id)
  if (p.stage.id === id) return 1 - smooth(p.blend / 0.455)
  if (p.next.id === id) return smooth((p.blend - 0.545) / 0.455)
  return 0
}
export function solarChange(p: Place) {
  return p.index >= 16 && p.index < 19 ? smooth((p.blend - 0.316) / 0.368) : p.blend
}
