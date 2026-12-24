import * as T from 'three'
import { Model, PI, type Vec } from './geometry'
import { rivalGeometry } from './boat'
import type { Obstacle } from '../game/course'
import { randomStream } from '../game/math'

const white = 0xf3f9ff,
  metal = 0x9bafbd,
  navy = 0x123351,
  gold = 0xffaf00
const colors = [0xe04531, 0xc03627, 0x2075ad, 0x5377be, 0x04a694, 0xe79c1e, 0xf0ce73, 0x7c553b]
function hull(m: Model, nose: number, stern: number, w: number, h: number, color: number, side: number) {
  const deck = (u: number) =>
    w * (1 - 0.86 * Math.max(0, 1 - u * 3.71) ** 2 - 0.21 * Math.max(0, (u - 0.89) / 0.11) ** 2)
  const raised = (u: number) => h * (1 + 0.17 * Math.max(0, 1 - u * 4.45) ** 2)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      m.surface([side, color, white][i], 16, 1, (u, v) => {
        const f = [0, 0.31, 0.935, 1][i + v]
        return [
          deck(u) * s * (0.791 + 0.209 * Math.sqrt(f)),
          raised(u) * f - 0.164,
          nose + u * (stern - nose),
        ]
      })
    }
  }
  for (const u of [0, 1])
    m.surface(color, 1, 3, (t, v) => [
      deck(u) * (2 * t - 1) * (0.791 + 0.209 * Math.sqrt(v)),
      raised(u) * v - 0.164,
      u ? stern : nose,
    ])
  m.surface(metal, 16, 1, (u, v) => [deck(u) * (2 * v - 1), raised(u) - 0.164, nose + u * (stern - nose)])
}

// The same layout is reused by the intact ship and by its airborne containers.
function manifest(rare: boolean) {
  const rand = randomStream(15742)
  const result: { x: number; y: number; z: number; color: number }[] = []
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      const count = 1 + Math.floor(rand() * 2.2)
      for (let k = 0; k < count; k++)
        result.push({
          x: (j - 1) * 1.826,
          y: 3.531 + 1.692 * k,
          z: -5.27 + i * 3.685,
          color: rare ? 0xffcd31 : colors[Math.floor(rand() * colors.length)],
        })
    }
  return result
}
export const loads = { tanker: manifest(false), bullion: manifest(true) }
export function container() {
  const m = new Model()
  m.box(0xffffff, [0, 0, 0], [1.736, 1.632, 3.53])
  for (let l = 0; l < 6; l++) m.box(0xc2c9d8, [0, 0, -1.62 + l * 0.643], [1.814, 1.41, 0.071])
  m.box(0xf2f2ff, [0, 0.807, 0], [1.782, 0.075, 3.61])
  return m.geometry()
}
function cargo(m: Model, rare: boolean, empty: boolean) {
  const body = rare ? gold : 0x162e4d
  hull(m, -10.64, 10.24, 3.06, 2.83, body, rare ? 0xffca03 : 0xc93428)
  m.box(white, [0, 3.56, 6.73], [4.34, 2.21, 3.52])
  m.box(white, [0, 5.51, 6.18], [5.45, 1.66, 2.93])
  m.box(navy, [0, 5.73, 6.18], [5.57, 0.53, 3.05])
  for (let i = 0; i < 11; i++) m.box(white, [i * 0.48 - 2.4, 5.758, 7.728], [0.058, 0.59, 0.051])
  m.box(white, [0, 6.414, 6.18], [5.91, 0.185, 3.28])
  m.box(0xdc4434, [0, 5.269, 8.22], [1.5, 3.16, 1.15])
  m.box(navy, [0, 6.86, 8.22], [1.59, 0.626, 1.28])
  m.cylinder(metal, [0, 7.05, 5.96], 0.073, 0.129, 2.36)
  m.box(white, [0, 7.839, 5.96], [2.74, 0.11, 0.174])
  if (!empty)
    for (const { x, y, z, color: c } of rare ? loads.bullion : loads.tanker) {
      m.box(c, [x, y, z], [1.736, 1.632, 3.53])
      for (let l = 0; l < 7; l++) m.box(c, [x, y, z - 1.62 + l * 0.533], [1.814, 1.41, 0.065])
      m.box(rare ? 0xffde60 : metal, [x, y + 0.807, z], [1.782, 0.075, 3.61])
    }
  for (const s of [-1, 1]) {
    m.box(white, [s * 2.897, 3.272, 1.551], [0.042, 0.047, 14.793])
    for (let i = 0; i < 10; i++) m.box(white, [s * 2.897, 2.974, -5.629 + i * 1.614], [0.049, 0.7, 0.049])
    m.orb(0xefa22d, [s * 2.28, 4.23, 7.219], [0.62, 0.45, 1.26], undefined, 9)
  }
}

function small(m: Model, kind: Obstacle) {
  const rare = kind === 'treasure'
  hull(m, -3.53, 3.22, 1.27, 1.118, rare ? gold : 0xf5f4e6, 0x20568c)
  if (kind === 'fishing') {
    m.box(white, [0, 1.439, 0.284], [1.829, 1.036, 2.357])
    m.box(0x257092, [0, 1.876, 0.204], [1.899, 0.61, 2.381])
    m.box(white, [0, 2.225, 0.204], [2.172, 0.171, 2.615])
    m.box(0x1485d6, [0, 2.336, 0.204], [2.194, 0.107, 2.659])
    m.cylinder(metal, [0, 3.01, 0.34], 0.041, 0.064, 1.64)
    m.box(white, [0, 3.687, 0.34], [0.93, 0.139, 0.215])
    m.box(navy, [0, 1.022, 3.329], [0.671, 0.734, 0.386])
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++)
        m.torus(0x232530, [1.26 * s, 0.779, -1.21 + i * 1.74], 0.28, 0.098, [0, PI / 2, 0], undefined, 10)
      m.rod(metal, [s * 0.891, 1.11, 2.314], [s * 1.43, 3.59, 3.39], 0.051)
      m.box(white, [s * 0.741, 1.835, 1.401], [0.068, 0.617, 0.073])
    }
  } else if (rare) {
    m.cylinder(0x8c4927, [0, 3.12, 0], 0.061, 0.094, 5.06)
    for (const s of [-1, 1]) m.rod(gold, [0, 5.27, 0], [s * 1.96, 5.27, 0], 0.061)
    m.surface(0xffe06c, 6, 12, (u, v) => [3.7 * (u - 0.5), 1.56 + 3.67 * v, -0.95 * Math.sin(v * PI)])
    m.cylinder(0xf5321f, [0, 3.421, -0.957], 0.793, 0.793, 0.14, [PI / 2, 0, 0], 20)
    for (let i = 0; i < 11; i++)
      m.orb(
        i % 2 ? 0xf43a14 : gold,
        [Math.sin(i * 4) * 0.87, 1.22, Math.sin(i * 1.3) * 2.3],
        [0.42, 0.49, 0.49],
        undefined,
        8,
      )
  } else {
    m.box(0x9e472a, [0, 1.76, 0], [2.147, 1.554, 5.45])
    m.box(0xffdeb2, [0, 1.93, 0], [2.18, 1.017, 5.493])
    for (const s of [-1, 1]) {
      m.box(navy, [s * 0.601, 2.755, 0], [1.521, 0.103, 6.13], [0, s * 0.017, -s * 0.36])
      for (let j = 0; j < 7; j++) {
        m.box(0x87351c, [s * 1.097, 1.94, j * 0.815 - 2.46], [0.087, 1.136, 0.075])
        m.orb(0xff3a1b, [s * 1.261, 2.27, j * 0.815 - 2.46], [0.15, 0.224, 0.15], undefined, 8)
      }
    }
  }
}

export function vessel(kind: Obstacle, lane: number, empty = false): T.BufferGeometry {
  const m = new Model()
  switch (kind) {
    case 'racer':
      return rivalGeometry(lane)
    case 'gold':
      return rivalGeometry(6)
    case 'tanker':
    case 'bullion':
      cargo(m, kind === 'bullion', empty)
      break
    case 'treasure':
    case 'lantern':
    case 'fishing':
      small(m, kind)
      break
    case 'gondola': {
      hull(m, -3.48, 3.48, 0.713, 0.755, 0x212030, gold)
      for (const s of [-1, 1]) {
        m.rod(gold, [0, 0.3, 3 * s], [0, 1.22, 3.62 * s], 0.09, 0.041)
        m.box(0xa82031, [0, 0.68, s * 0.931], [1.307, 0.32, 0.432])
      }
      m.rod(0xb87430, [-1.75, 0.11, 3.44], [0.72, 1.344, 0.63], 0.059)
      break
    }
    case 'pier':
      m.box(0x8394a4, [0, 3, 0], [1.7, 6.5, 2.58])
      for (let j = 0; j < 4; j++) m.box(j % 2 ? 0xffb223 : navy, [0, 0.43 + j * 0.358, 0], [1.8, 0.36, 2.65])
      m.box(0xdce3dc, [0, 5.533, 0], [2.521, 1, 3.55])
      break
    case 'log':
      m.rod(0x643d28, [-2.42, 0.286, -0.095], [2.42, 0.332, 0.13], 0.42, 0.36, 10)
      m.rod(0xd58639, [-2.442, 0.284, -0.097], [2.442, 0.336, 0.135], 0.347, 0.302, 10)
      m.rod(0x774226, [0.521, 0.386, 0], [1.22, 1.23, -0.41], 0.224, 0.105)
      break
    case 'iceberg':
      m.rock(0x46b8e6, [0, 0.511, 0], [2.38, 2, 2.19], [0, 1.36, 0], 1)
      m.rock(0xd5ffff, [-0.28, 1.54, 0.133], [2.05, 2.217, 1.932], [0, 0.258, 0.268], 1)
      m.rock(0x9dcff9, [0.98, 0.61, 0.331], [1.504, 1.861, 1.841])
      break
    case 'meteor':
      m.rock(0x493963, [0, 0.546, 0], [1.784, 1.661, 1.679], [0, 0.443, 0.779], 1)
      m.rock(0xff6f33, [0, 0.464, 0.119], [1.67, 1.54, 1.683], [0, 0.25, 0.777])
      break
  }
  return m.geometry()
}

export function whale(m: Model, p: Vec) {
  const [x, y, z] = p
  m.orb(0x184773, [x, y, z], [2.29, 2.25, 6.837])
  m.orb(0xe2ecfa, [x, y - 0.94, z - 0.83], [2.004, 1.741, 5.918])
  m.rod(0x174669, [x, y, z + 5.92], [x, y + 2.89, z + 8.13], 1.082, 0.626)
  for (const s of [-1, 1]) {
    m.orb(0x12385b, [x + s * 1.35, y + 3.23, z + 8.37], [2.21, 0.29, 1.386], [0, s * 0.38, s * 0.32])
    m.orb(0x102842, [x + s * 1.572, y + 0.35, z - 4.82], [0.22, 0.172, 0.18])
  }
  m.rod(0xd8ffff, [x, y + 1.6, z - 1], [x, y + 6.8, z - 1], 0.143, 0.389)
  for (let i = 0; i < 8; i++)
    m.orb(
      0xf1ffff,
      [x + Math.sin(i * 2) * 0.71, y + 6.37 + Math.sin(i * 3.8), z + Math.cos(i * 2) * 0.68 - 1],
      [0.297, 0.456, 0.282],
    )
}
