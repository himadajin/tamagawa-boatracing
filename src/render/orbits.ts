import { equatorial, galacticPole } from './catalog'
import { Vector3, Vector4, MathUtils } from 'three'
import { clamp, smooth } from '../game/math'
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
const place = new Vector3()
function moor(target: Vector4, berth: (typeof berths)['earth'], away: number, short: number) {
  place
    .copy(berth.at)
    .multiplyScalar(1 + 2.6 * short)
    .addScaledVector(berth.past, -away)
  const distance = place.length()
  target.set(place.x / distance, place.y / distance, place.z / distance, 1 / distance)
}
/** Fly over the earth, then on towards Saturn and past it. A planet this large
 * cannot simply dissolve into the stars at the end of its stage. */
export function voyage(p: Place) {
  const left = p.stage.length - p.offset
  const leave = clamp((260 - left) / 205) ** 2
  const is = (id: string) => Number(p.stage.id === id)
  moor(station.earth.value, berths.earth, is('galaxy') * leave, 0)
  const near = is('galaxy') ? clamp((50 - left) / 250) : is('saturn') ? clamp((50 + p.offset) / 250) : 1
  moor(station.saturn.value, berths.saturn, is('saturn') * leave, (1 - near) ** 2)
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
