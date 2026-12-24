import { Model, PI, TAU, type Vec } from './geometry'
import { pick, type Rand } from './site'
import type { Drift } from './drift'

export const basalt = [0x564f49, 0x4c4b47, 0x473c35, 0x373739, 0x575755, 0x665345]
export const limestone = [0x736c62, 0x8b8272, 0x796b5a, 0x9b907c, 0x615f52]
const sin = Math.sin,
  cos = Math.cos

/** An eroded solid with radial joints and an off-centre, broken crown.
 * Each cross-section shares the same fractures as the beds below it. */
export function outcrop(
  m: Model,
  r: Rand,
  base: Vec,
  size: Vec,
  c: number,
  taper = 0.7,
  tilt = 0.13,
  fine = false,
) {
  const [w, h, d] = size,
    [x, y, z] = base
  const q = r() * 9.5,
    az = r() * TAU
  const steps = fine ? 73 : 18,
    beds = fine ? 31 : 8
  const fault = Array.from({ length: steps }, () => r())
  const layers = Array.from({ length: beds + 1 }, () => r())
  m.terrain(c, steps, beds, fine ? 3 : 2, (u, v) => {
    const a = u * TAU
    const groove = fault[Math.round(u * steps) % steps]
    const buttress = sin(5 * a + 0.65 * v + q) * 0.08 + sin(a * 11 + q) * 0.056 + cos(a * 23 + v * 6) * 0.069
    const b = layers[Math.round(v * beds)]
    const edge = (0.81 + 0.21 * groove + buttress + 0.049 * b) * (1 - v ** 1.21 * taper)
    const apron = 0.168 * Math.exp(-v * 8)
    const crown = v ** (fine ? 24 : 16)
    const radius = (edge + apron) * (1 - crown)
    const bend = tilt * v * (0.57 + 0.49 * v)
    const ledge =
      0.908 + 0.051 * sin(a * 3 + q) + 0.117 * (groove - 0.46) - 0.044 * v * cos(a * 5 + v * 6 + q)
    const summit = v * (1 + (ledge - 1) * (1 - crown))
    return [
      x + w * (radius * cos(a) + bend * cos(az)),
      y + h * (summit - 0.074 * (1 - v)),
      z + d * (radius * sin(a) + bend * sin(az)),
    ]
  })
}
export function talus(
  m: Model,
  r: Rand,
  x: number,
  z: number,
  w: number,
  d: number,
  palette: number[],
  count: number,
  scale: number,
) {
  for (let j = 0; j < count; j++) {
    const h = (0.17 + 0.89 * r() ** 2.5) * scale
    m.rock(
      pick(r, palette),
      [x + w * (r() - 0.5), h * 0.19, z + d * (r() - 0.5)],
      [h * (0.62 + 0.49 * r()), h, h * 0.77],
      [r(), r() * PI, r()],
      r() < 0.21 ? 1 : 0,
    )
  }
}
export function sprayLine(
  plumes: Drift,
  r: Rand,
  x: number,
  z: number,
  length: number,
  rise: number,
  count: number,
) {
  for (let i = 0; i < count; i++) {
    const h = rise * (0.51 + r() * 0.63)
    plumes.puff(
      [x + (r() - 0.5) * h, 0.01, z + (r() - 0.5) * length],
      [h * 0.43, h * 0.62, h * 0.13],
      [h * 1.72, h * 0.82],
      1.14 + h * 0.63,
      1.96,
      0xc7cfcc,
      0.29,
      3,
    )
  }
}
