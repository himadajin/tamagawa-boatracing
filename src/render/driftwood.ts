import { randomStream } from '../game/math'
import { SHIPS } from '../game/course'
import { Model, TAU, type Vec } from './geometry'

/** Waterlogged timber. Half-beam and length are the actual collision limits
 * on the waterline. A fractured end exposes successively paler sapwood. */
export function driftwood(m: Model, style: number) {
  const r = randomStream(2814 + style * 5673)
  const sign = style === 2 ? -1 : 1
  const bark = [0x615240, 0x584b3c, 0x706150][style],
    wood = 0x998060
  const phase = TAU * r(),
    radius = 0.304 + 0.049 * r()
  const half = SHIPS.log.width
  const slice = (v: number, az: number, s = 1): Vec => {
    const a = az + 0.24 * Math.sin(v * 4.15 + phase)
    const y = 0.152 + 0.068 * Math.sin(7.6 * v + phase) - 0.071 * v
    const z = 0.069 * Math.sin(v * 3.31 + phase)
    const crack =
      0.018 * Math.sin(7 * az + v * 4) + 0.013 * Math.cos(14 * az - v * 3) + 0.023 * Math.cos(3 * az + v * 5)
    const size = radius * s * (1 - v * 0.186 + 0.067 * Math.sin(6 * v) + crack * 2.36)
    const split = 0.065 * Math.sin(5 * a + phase) + 0.104 * Math.sin(3 * a) + 0.045 * Math.sin(17 * a)
    return [
      sign * ((2 * v - 1) * (half - 0.098) + split * (2 * v - 1) ** 4),
      y + size * Math.cos(a),
      z + size * Math.sin(a),
    ]
  }
  m.surface(bark, 28, 18, (u, v) => slice(v, TAU * u))
  for (const end of [0, 1]) {
    m.surface(wood, 28, 5, (u, v) => slice(end, TAU * u, 0.003 + 0.997 * v))
    const root = sign * (2 * end - 1)
    for (let i = 0; i < 14; i++) {
      const angle = i * 2.399 + phase
      const from = slice(end, angle, 0.51 + 0.47 * r())
      const tip: Vec = [
        from[0] + root * r() * 0.17,
        from[1] + 0.036 * Math.cos(angle),
        from[2] + 0.036 * Math.sin(angle),
      ]
      m.branch(i % 3 ? bark : wood, from, tip, 0.047, 0.003, 5)
    }
  }
  // Broken bark plates follow the knots instead of running in parallel.
  for (let j = 0; j < 45; j++) {
    const az = r() * TAU,
      offset = r() * 0.784,
      len = Math.min(0.988 - offset, 0.042 + 0.33 * r())
    const w = 0.026 + r() * 0.142
    m.surface(j % 6 ? (j % 2 ? 0x453d32 : 0x514638) : 0x918167, 1, 5, (u, v) =>
      slice(offset + len * v, az + u * w + 0.093 * Math.sin(6 * v + phase), 1.036),
    )
  }
  for (let j = 0; j < 6; j++) {
    const t = 0.11 + 0.138 * j,
      base = slice(t, (r() - 0.5) * 2, 0.84)
    const reach = 0.13 + r() * 0.27
    const tall = j === 1 + style || j === 5
    const elbow: Vec = [
      base[0] + sign * reach,
      base[1] + (tall ? 0.291 : 0.064),
      base[2] + (r() - 0.5) * 0.32,
    ]
    const tip: Vec = [
      elbow[0] + sign * reach * 0.71,
      elbow[1] + r() * (tall ? 0.544 : 0.109),
      elbow[2] + (r() - 0.5) * 0.31,
    ]
    m.rod(bark, base, elbow, 0.128, 0.074, 9)
    m.rod(bark, elbow, tip, 0.079, 0.046, 8)
    m.rod(wood, tip, [tip[0] + sign * 0.027, tip[1] + 0.044, tip[2] - 0.01], 0.044, 0.018, 7)
    if (tall)
      m.rod(bark, elbow, [elbow[0] - sign * 0.18, elbow[1] + 0.227, elbow[2] + 0.136], 0.065, 0.021, 6)
  }
}
