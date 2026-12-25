import { randomStream } from '../game/math'
import { SHIPS } from '../game/course'
import { Model, PI, TAU } from './geometry'
import { containerPaint, freightBox, shipHull } from './marine'
import { utilityHull } from './moorings'

const steel = 0x868984,
  iron = 0x414647,
  rubber = 0x1f2325,
  orange = 0xb65732,
  white = 0xe5e2d2,
  rust = 0x764630
const sides = [-1, 1]

/** Channel marker in green, yellow or red. Soft plastic over a ballasted ring. */
export function markerBuoy(m: Model, style: number) {
  const skin = [0x2f6b4a, 0xd0a126, 0xb8372c][style]
  m.torus(rubber, [0, 0.03, 0], 0.37, 0.09, [PI / 2, 0, 0], TAU, 20)
  m.cylinder(skin, [0, 0.4, 0], 0.27, 0.4, 0.76, undefined, 20)
  m.cylinder(white, [0, 0.55, 0], 0.262, 0.3, 0.2, undefined, 20)
  m.orb(skin, [0, 0.78, 0], [0.27, 0.16, 0.27], undefined, 16)
  m.rod(iron, [0, 0.88, 0], [0, 1.16, 0], 0.018)
  m.torus(steel, [0, 1.19, 0], 0.045, 0.011, undefined, TAU, 12)
}

/** The measured 19 ft utility skiff, fitted out for a day's work. */
export function workSkiff(style: number) {
  const m = utilityHull()
  for (const z of [1.62, -0.84]) {
    m.box(0xb4b7b0, [0, 0.243, z], [1.16, 0.348, 0.44])
    m.box([0x89583f, 0x3d5a63, 0x6b6a4a][style], [0, 0.45, z], [1.18, 0.07, 0.46])
  }
  m.round(rubber, [0, 0.72, 2.9], [0.33, 0.46, 0.52], 0.08)
  m.rod(iron, [0, 0.5, 2.98], [0, -0.18, 2.98], 0.05)
  m.rod(steel, [0, 0.78, 2.66], [0.1, 0.82, 2.12], 0.018)
  // Helmsman in a life jacket, steering from the aft thwart.
  const jacket = [0xc4592a, 0xb8a02c, 0x2d5f78][style]
  m.round(jacket, [0.18, 0.79, 1.6], [0.46, 0.58, 0.3], 0.1)
  m.orb(0xb98d6d, [0.18, 1.24, 1.58], [0.115, 0.14, 0.125])
  m.cylinder(0x34434a, [0.18, 1.33, 1.58], 0.12, 0.15, 0.09, undefined, 14)
  m.rod(jacket, [0.02, 0.96, 1.64], [0.09, 0.8, 2.1], 0.06, 0.045)
  for (let i = 0; i < 3; i++)
    m.round(
      [0x3f6a80, 0xa9a79a, 0x7c4b32][i],
      [-0.35 + i * 0.34, 0.33, -1.7 + (i % 2) * 0.3],
      [0.3, 0.3, 0.42],
      0.04,
    )
  return m.geometry()
}

/** A 20 ft box adrift, with about two thirds of its height submerged. */
export function adriftContainer(m: Model, style: number) {
  freightBox(m, [0, -0.35, 0], containerPaint[[0, 3, 5][style]])
}

/** Dumb barge with two cylindrical fuel tanks and red hazard bands. */
export function fuelBarge(m: Model, style: number) {
  const { width, length } = SHIPS.barge
  const paint = [0x3b4d55, 0x5a3a30, 0x434a3c][style]
  shipHull(m, length * 2, width * 2, 0.82, paint, rust, 0.5)
  for (const s of sides) {
    const x = s * 1.12
    m.cylinder(0xd8d6ca, [x, 1.86, 0.5], 0.98, 0.98, 10.4, [PI / 2, 0, 0], 26)
    for (const end of sides) m.orb(0xcbc9bd, [x, 1.86, 0.5 + end * 5.2], [0.98, 0.98, 0.42], undefined, 20)
    for (const z of [-3.6, 0.5, 4.6]) {
      m.cylinder(0xae2f22, [x, 1.86, z], 0.992, 0.992, 0.55, [PI / 2, 0, 0], 26)
      m.box(iron, [x, 0.98, z + 0.6], [1.5, 0.3, 0.2])
    }
    m.cylinder(steel, [x, 2.9, 0.5], 0.27, 0.3, 0.2, undefined, 16)
    m.torus(orange, [x, 3.06, 0.5], 0.16, 0.02, [PI / 2, 0, 0], TAU, 16)
    for (let i = 0; i < 6; i++) {
      const z = -6 + i * 2.4
      m.rod(steel, [s * 2.3, 0.85, z], [s * 2.3, 1.75, z], 0.026, 0.026, 6)
    }
    m.rod(steel, [s * 2.3, 1.75, -6], [s * 2.3, 1.75, 6], 0.022, 0.022, 6)
    m.torus(rubber, [s * 1.5, 0.62, length + 0.04], 0.36, 0.12, undefined, TAU, 20)
  }
  m.box(0xae2f22, [0, 1.55, 7.2], [3.3, 0.7, 0.06])
  m.box(white, [0, 1.55, 7.235], [3.05, 0.14, 0.02])
  m.rod(steel, [0, 0.9, 6.9], [0, 3.7, 6.9], 0.045)
  m.cylinder(0xc2321f, [0, 3.78, 6.9], 0.11, 0.11, 0.2, undefined, 12)
  const rand = randomStream(311 + style)
  for (let i = 0; i < 4; i++)
    m.cylinder(0xa3301f, [(rand() - 0.5) * 3, 1.3, -6.3 + i * 0.35], 0.28, 0.28, 0.86, undefined, 16)
}
