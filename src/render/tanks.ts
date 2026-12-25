import * as T from 'three'
import { mix } from '../game/math'
import { finishModel } from './materials'
import { Model, PI, TAU } from './geometry'

const steel = 0x9aa1a3,
  dark = 0x1f2529
interface Look {
  radius: number
  length: number
  body: number
  band: number
  bands: number
  /** Radiant seams of the exotic fuels. */
  glow?: number
}
// The boat starts with its internal tank. Every evolution adds a larger pair along the hull.
const looks: (Look | null)[] = [
  null,
  { radius: 0.058, length: 0.56, body: 0xa32a22, band: dark, bands: 2 },
  { radius: 0.068, length: 0.66, body: 0x8b9496, band: 0x3a4246, bands: 5 },
  { radius: 0.078, length: 0.72, body: 0xe9ebe8, band: 0x2c5f94, bands: 2 },
  { radius: 0.084, length: 0.78, body: 0xdfe8ea, band: 0xb07a45, bands: 6 },
  { radius: 0.088, length: 0.8, body: 0x343b3f, band: 0xd9a628, bands: 3, glow: 0x52e6c4 },
  { radius: 0.092, length: 0.84, body: 0x23262e, band: 0x9aa1b5, bands: 7, glow: 0xa46bff },
  { radius: 0.096, length: 0.88, body: 0x14161c, band: 0xb39257, bands: 4, glow: 0x5ab8ff },
]

/** Saddle tanks low on both sides, clear of the number plates, the brand and the fitted equipment. */
export function saddleTanks(root: T.Group, tier: number) {
  const look = looks[Math.min(tier, looks.length - 1)]
  if (!look) return
  const { radius, length, body, band, bands, glow } = look
  const shell = new Model(),
    metal = new Model(),
    light = new Model()
  const front = 0.17,
    back = front + length
  for (const side of [-1, 1]) {
    const x = side * (0.675 + radius),
      y = 0.128
    // A cylinder closed by two domes.
    shell.surface(body, 28, 28, (u, v) => {
      const a = u * TAU,
        z = mix(front, back, v)
      const cap = Math.min(1, Math.min(v, 1 - v) * (length / radius) * 0.8)
      const r = radius * Math.sqrt(1 - (1 - cap) ** 2)
      return [x + r * Math.cos(a), y + r * Math.sin(a), z]
    })
    for (let i = 0; i < bands; i++) {
      const z = mix(front + radius * 1.4, back - radius * 1.4, bands > 1 ? i / (bands - 1) : 0.5)
      metal.torus(band, [x, y, z], radius + 0.001, 0.0075, undefined, TAU, 28)
    }
    for (const z of [front + length * 0.24, back - length * 0.24]) {
      metal.rod(dark, [side * 0.6, 0.2, z], [x, y + radius * 0.9, z], 0.013, 0.011, 8)
      metal.rod(dark, [side * 0.6, 0.09, z], [x, y - radius * 0.7, z], 0.011, 0.009, 8)
    }
    // Filler cap, and the feed line over the gunwale to the motor.
    const cap = front + length * 0.34
    metal.cylinder(steel, [x, y + radius + 0.011, cap], 0.021, 0.024, 0.026, undefined, 14)
    metal.hose(
      glow ? steel : 0x8c5a33,
      [
        [x, y, back - 0.01],
        [x - side * 0.02, y + 0.01, back + 0.05],
        [side * 0.6, 0.2, Math.max(back + 0.06, 1.06)],
        [side * 0.42, 0.3, 1.13],
      ],
      0.011,
      20,
    )
    if (glow) {
      for (const a of [PI * 0.3, PI * 0.7, -PI * 0.5]) {
        const c = (radius + 0.0015) * Math.cos(a),
          s = (radius + 0.0015) * Math.sin(a)
        light.rod(
          glow,
          [x + c, y + s, front + radius * 1.5],
          [x + c, y + s, back - radius * 1.5],
          0.0045,
          0.0045,
          6,
        )
      }
      light.torus(glow, [x, y, back - radius * 0.42], radius * 0.78, 0.005, undefined, TAU, 26)
    }
  }
  finishModel(shell, root, 'enamel')
  finishModel(metal, root, 'alloy')
  if (glow) light.mesh(root, 'flat')
}
