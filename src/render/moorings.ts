import type { Group } from 'three'
import { ACCESS } from '../game/landmarks'
import { Model, PI, TAU, group, sign, type Vec } from './geometry'
import { finishModel } from './materials'

const steel = 0x868984,
  trim = 0xc7c9c1,
  black = 0x2b2e2d,
  rust = 0x764630,
  orange = 0xb65732
const sides = [-1, 1]

// Waterway maintenance launch. The hull, before fitting the outboard,
// follows a 19 ft Japanese utility skiff, 5.61 m long by 1.68 m wide.
export const SKIFF = { beam: 1.68, length: 5.61 }
export function utilityHull() {
  const m = new Model()
  function side(u: number, v: number, s: number, inside = false): Vec {
    const rise = Math.max(0, 1 - u / 0.446) ** 2
    const beam = SKIFF.beam * 0.5 * (1 - rise * 0.976 - 0.129 * Math.max(0, 2 * u - 1) ** 2)
    const h = 0.562 + 0.274 * rise + 0.034 * Math.sin(PI * u)
    const k = inside ? 0.104 : -0.263
    return [
      s * beam * (1 - (1 - v) ** 1.7 * (inside ? 0.23 : 0.526)),
      k + (h - k) * v,
      (u - 0.5) * SKIFF.length,
    ]
  }
  const white = 0xd0d3ca,
    deck = 0x889594,
    keel = 0x28404b
  for (const s of sides) {
    m.surface(keel, 24, 4, (u, v) => side(u, v * 0.453, s))
    m.surface(white, 24, 3, (u, v) => side(u, 0.453 + 0.547 * v, s))
    m.surface(deck, 24, 2, (u, v) => side(u, v, s * 0.936, true))
    m.surface(black, 24, 1, (u, v) => side(u, 0.925 + 0.062 * v, s * 1.001))
    m.surface(white, 24, 1, (u, v) => side(u, 1, s * (1 - 0.077 * v), true))
    m.surface(orange, 24, 1, (u, v) => side(u, 0.581 + 0.127 * v, s * 1.003))
  }
  m.surface(deck, 24, 1, (u, v) => side(u, 0, (2 * v - 1) * 0.936, true))
  for (const u of [0, 1]) m.surface(white, 1, 6, (t, v) => side(u, v, 2 * t - 1))
  return m
}
function patrol(parent: Group) {
  const boat = group(parent, [21.89, 0, -262.8], [0, PI / 2 + 0.012, 0])
  const m = utilityHull()
  const orangeSeat = 0x89583f,
    navy = 0x27373b
  m.box(trim, [0, 0.33, -1.624], [0.861, 0.492, 0.723])
  m.box(steel, [0, 0.593, -1.624], [0.633, 0.033, 0.539])
  for (const z of [1.79, -0.853]) {
    m.box(0xb4b7b0, [0, 0.243, z], [1.16, 0.348, 0.483])
    m.box(orangeSeat, [0, 0.452, z], [1.186, 0.082, 0.511])
  }
  // Low console, windshield lip, beacon, and a rim that takes mooring lines.
  m.box(trim, [0.29, 0.562, 0.332], [0.565, 0.911, 0.573])
  m.box(0x303e45, [0.29, 1.13, 0.132], [0.604, 0.28, 0.072], [0.181, 0, 0])
  m.rod(steel, [0.293, 0.885, 0.526], [0.293, 0.993, 0.728], 0.033)
  m.torus(black, [0.291, 1.01, 0.739], 0.154, 0.017, [-0.46, 0, 0], TAU, 13)
  m.cylinder(steel, [-0.563, 1.19, 0.287], 0.019, 0.026, 1.38, undefined, 7)
  m.cylinder(orange, [-0.563, 1.91, 0.287], 0.072, 0.078, 0.138, undefined, 10)
  m.torus(orange, [-0.51, 0.632, 1.363], 0.284, 0.076, [0, -1.21, 0.32], TAU, 15)
  for (const s of sides) {
    for (let j = 0; j < 4; j++)
      m.rod(steel, [s * 0.795, 0.5, 0.33 - j * 0.51], [s * 0.795, 0.77, 0.33 - j * 0.51], 0.024, 0.016, 6)
    m.rod(steel, [s * 0.795, 0.77, 0.33], [s * 0.795, 0.77, -1.2], 0.021)
    m.rod(steel, [s * 0.795, 0.77, -1.2], [s * 0.446, 0.786, -2.115], 0.021)
  }
  for (const z of [-1.384, 1.491]) {
    m.rod(trim, [0.846, 0.242, z], [0.843, 0.554, z], 0.087, 0.094)
    m.rod(0x847e68, [0.851, 0.556, z], [0.774, 0.781, z], 0.009)
    m.rod(0x79644a, [0.632, 0.581, z], [1.253, 1.136, 1.37 * z], 0.013)
  }
  // Shaft, motor cowling and the lower unit.
  m.round(black, [0, 0.692, 2.926], [0.349, 0.444, 0.683], 0.089)
  m.box(navy, [0, 0.107, 2.946], [0.21, 0.84, 0.358])
  m.box(steel, [0, 0.614, 2.926], [0.356, 0.045, 0.56])
  m.rod(black, [0, -0.219, 2.87], [0, -0.229, 3.268], 0.091, 0.072)
  const hull = finishModel(m, boat, 'hull')!
  hull.layers.enable(4)
  return (t: number) => {
    boat.position.y = 0.013 * Math.sin(t * 2.35)
    boat.rotation.z = 0.026 * Math.cos(0.93 * t)
    boat.rotation.x = 0.012 * Math.cos(1.57 * t)
  }
}

export function moorings(parent: Group, m: Model) {
  const z = -263.98
  for (const [x, y] of [
    [18.08, 1.076],
    [24.87, 1.076],
    [-20.63, 1.071],
    [-34.71, 1.069],
  ]) {
    m.cylinder(black, [x, y + 0.166, z - 0.329], 0.102, 0.133, 0.368, undefined, 8)
    m.box(0x4f5554, [x, y + 0.35, z - 0.329], [0.404, 0.086, 0.179])
    m.torus(black, [x, 0.439, z + 0.122], 0.288, 0.084, undefined, TAU, 14)
    m.rod(0x6c6c5c, [x, 0.752, z + 0.123], [x, 1.151, z - 0.319], 0.014)
  }
  for (const s of sides) {
    const x = s * 17.34
    for (const d of sides) {
      const u = x + 0.242 * d
      m.rod(steel, [u, -0.33, z + 0.231], [u, 1.649, z + 0.231], 0.029)
      m.rod(steel, [u, 1.649, z + 0.231], [u, 1.647, z - 0.373], 0.029)
      m.rod(steel, [u, 1.651, z - 0.373], [u, 1.114, z - 0.373], 0.029)
    }
    for (let i = 0; i < 5; i++) m.box(steel, [x, 0.03 + i * 0.263, z + 0.223], [0.474, 0.037, 0.082])
    for (let i = 0; i < 9; i++) {
      m.box(i % 2 ? 0xb8a578 : 0x4a4c48, [s * (16.31 + i * 0.571), 0.96, z + 0.069], [0.57, 0.16, 0.037])
    }
    for (let j = 0; j < 5; j++) {
      m.box(0x454a45, [s * (18.83 + j * 2.96), 0.581, z + 0.043], [0.212, 0.848, 0.217])
    }
  }
  // A portal hoist on the maintenance side, with pulley and short chain.
  const x = -18.47
  m.cylinder(0x505753, [x, 1.469, -265.94], 0.409, 0.41, 0.749)
  m.cylinder(0xb6a375, [x, 3.691, -265.94], 0.143, 0.215, 4.347)
  m.rod(0xaba481, [x, 5.731, -265.94], [x + 3.817, 6.96, -263.36], 0.151, 0.121)
  m.rod(0x967e4d, [x, 4.441, -265.94], [x + 2.461, 6.537, -264.278], 0.117, 0.089)
  m.box(0x635e4b, [x + 3.77, 6.94, -263.391], [0.344, 0.422, 0.251])
  m.rod(black, [x + 3.77, 6.893, -263.373], [x + 3.77, 4.238, -263.373], 0.018)
  m.box(0x615141, [x + 3.77, 4.329, -263.373], [0.193, 0.251, 0.187])
  m.torus(steel, [x + 3.77, 4.068, -263.373], 0.117, 0.032, undefined, PI * 1.42, 12)
  for (let j = 0; j < 2; j++) {
    const u = -26.71 - j * 2.13
    m.box(steel, [u, 1.849, -266.031], [1.884, 1.496, 0.842])
    m.box(0x666963, [u, 1.894, -265.59], [1.461, 0.731, 0.057])
    for (let i = 0; i < 6; i++) m.box(0x4b504f, [u, 1.646 + i * 0.105, -265.542], [1.382, 0.046, 0.036])
  }
  return patrol(parent)
}

export function bridgeHardware(parent: Group, m: Model) {
  const { height: h, span } = ACCESS
  for (const s of sides) {
    const end = s * span * 0.5
    const wall = end - 0.97 * s
    m.box(0x514c41, [wall, 0.792, 0.592], [0.074, 0.453, 4.36])
    m.cylinder(steel, [wall - s * 0.089, 2.824, -0.682], 0.124, 0.13, 5.637, undefined, 9)
    for (let i = 0; i < 5; i++) {
      m.box(0x525959, [wall - s * 0.072, 1.284 + i * 0.969, -0.684], [0.337, 0.067, 0.457])
      m.box(0x7a7b76, [wall, 1.1 + i * 0.859, -0.587], [0.076, 0.039, 6.65])
    }
    for (let i = -3; i <= 3; i++) {
      m.box(0x898984, [wall, 3.041, i * 0.903 - 0.61], [0.053, 4.16, 0.021])
    }
    m.box(0x645d52, [end, 2.675, 2.793], [0.553, 4.33, 0.126])
    for (let i = 0; i < 21; i++) {
      m.box(
        i % 2 ? 0xc6b57b : 0x3b4241,
        [end, 0.773 + i * 0.204, 2.884],
        [0.491, 0.209, 0.082],
        [0, 0, -s * 0.44],
      )
    }
    for (const a of [-1, 1]) {
      m.box(rust, [end + a * 0.67, 3.241, 2.83], [0.081, 4.177, 0.143])
    }
    m.rod(steel, [end, h - 0.148, 2.676], [end, h + 1.416, 2.676], 0.087)
    m.box(0x353b3c, [end, h + 0.674, 2.783], [0.484, 0.619, 0.367])
    m.rod(s < 0 ? 0x9d4031 : 0x537565, [end, h + 0.66, 2.922], [end, h + 0.657, 3.016], 0.159, 0.135, 10)
  }
  const w = 1.76
  m.box(0xb3b6af, [0, h + 0.521, 2.058], [w, 0.623, 0.081])
  sign(parent, '5.6 m', [0, h + 0.52, 2.115], [1.619, 0.506], [0, 0, 0], '#1d2122', '#d7d6cf')
}
