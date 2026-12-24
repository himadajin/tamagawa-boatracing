import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat } from 'three'

// Observer at rest in a Schwarzschild exterior. Distances in units GM/c².
// Snell's law for a local static tetrad: b = R sin(alpha) / sqrt(1-2/R).
export const STATION_RADIUS = 78
export const CAPTURE = 3 * Math.sqrt(3)
export const impactScale = STATION_RADIUS / Math.sqrt(1 - 2 / STATION_RADIUS)
export const shadowHalfAngle = Math.asin(CAPTURE / impactScale)
export const intervals = 128
const columns = 1024,
  rows = 3 * intervals + 3
const split = 0.293

// Integrate the null orbit equation u'' = 3u² - u. The camera, centre and
// initial ray fix one plane, so the same lookup covers every polar angle.
// Store u = 1/r at equal azimuth steps and the outgoing asymptote in the
// final row. Resolution is quadratic around the unstable photon orbit.
export function followPhoton(impact: number, put?: (index: number, u: number) => void) {
  const delta = Math.PI / intervals
  let u = 1 / STATION_RADIUS
  let v = Math.sqrt(Math.max(0, 1 / (impact * impact) - u * u * (1 - 2 * u)))
  let escape = 0
  const acc = (x: number) => x * (3 * x - 1)
  for (let i = 0; i <= 6 * intervals; i++) {
    if (i <= 3 * intervals) put?.(i, u)
    const a = acc(u)
    const mid = u + delta * 0.5 * v
    const b = acc(mid)
    const c = acc(mid + 0.25 * delta * delta * a)
    const d = acc(u + delta * v + 0.5 * delta * delta * b)
    const old = u
    u += delta * v + (delta * delta * (a + b + c)) / 6
    v += (delta * (a + 2 * b + 2 * c + d)) / 6
    if (u >= 0.5 || u <= 0) {
      // A positive sentinel past the horizon prevents bilinear interpolation
      // between a captured photon and empty space from inventing a false orbit.
      if (u >= 0.5 && put) for (let k = i + 1; k <= 3 * intervals; k++) put(k, 0.5)
      if (u <= 0) escape = delta * (i + old / (old - u))
      break
    }
  }
  return escape
}
const offset = (s: number) =>
  s < split
    ? -CAPTURE * ((s - split) / split) ** 2
    : (impactScale - CAPTURE) * ((s - split) / (1 - split)) ** 2
// Invert a row at the two edges of the emitting annulus. For the second
// and third crossings (phi >= pi), u decreases monotonically past the
// capture threshold. Store b - b_crit to retain subpixel precision.
function crossing(data: Uint16Array, row: number, inverseRadius: number) {
  const sample = (x: number) => DataUtils.fromHalfFloat(data[row * columns + x])
  let lo = Math.floor(split * (columns - 1)),
    hi = columns - 1
  while (hi - lo > 1) {
    const k = (lo + hi) >> 1
    if (sample(k) > inverseRadius) lo = k
    else hi = k
  }
  const a = sample(lo),
    b = sample(hi)
  return offset((lo + (a - inverseRadius) / (a - b)) / (columns - 1))
}
// Integrate 1/16 of the angular domain at a time on the approach to
// orbit. A sampled photon is never split across frames. Only expose the
// texture once its edge rows and the full set of orbits are ready.
export function* orbitAtlas(batch = 64) {
  const table = new Uint16Array(columns * rows)
  const half = DataUtils.toHalfFloat
  for (let x = 0; x < columns; x++) {
    if (x > 0 && x % batch === 0) yield
    const b = CAPTURE + offset(x / (columns - 1))
    const escape = followPhoton(Math.max(0.0001, b), (i, u) => {
      table[i * columns + x] = half(u)
    })
    table[(rows - 1) * columns + x] = half(escape)
  }
  const edge = (rows - 2) * columns
  for (let i = 0; i <= 2 * intervals; i++) {
    table[edge + i] = half(crossing(table, i + intervals, 1 / 5.86))
    table[edge + 2 * intervals + 1 + i] = half(crossing(table, i + intervals, 1 / 25.8))
  }
  const tex = new DataTexture(table, columns, rows, RedFormat, HalfFloatType)
  tex.minFilter = tex.magFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}
export const geodesicGrid = {
  geodesicSize: { value: [columns, rows, intervals, split] },
  lensRadius: { value: [CAPTURE, impactScale, STATION_RADIUS] },
}
