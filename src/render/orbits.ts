import { equatorial, galacticPole } from './catalog'
import { Vector3, Vector4, MathUtils } from 'three'
import { smooth } from '../game/math'
import type { Place } from '../game/stages'

// Project exact directions from the indicated observing stations. The playable
// route is local, in metres. Planetary intercepts use their own double precision
// kilometre coordinates and never enter the near-field frustum.
export const EARTH = { radius: 6371, atmosphere: 100, altitude: 40_500, cloudHeight: 9 }
export const SATURN = {
  radius: 60_268,
  polarRadius: 54_364,
  distance: 824_000,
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

const earth = sight(-1.45, 9.32),
  earthRange = EARTH.radius + EARTH.altitude
const lunar = sight(9.27, 11.83)
const axial = earthRange * earth.dot(lunar)
const lunarRange = axial + Math.sqrt(MOON.orbit ** 2 - earthRange ** 2 + axial ** 2)
const giant = sight(0.33, 8.59)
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
  air: { value: EARTH.atmosphere / EARTH.radius },
  weatherDeck: { value: EARTH.cloudHeight / EARTH.radius },
  moon: object(lunar, MOON.radius, lunarRange),
  saturn: object(giant, SATURN.radius, SATURN.distance),
  saturnPole: { value: axis(giant, 21.2, -23.6) },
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
