import { feeder } from './feeder'
import type { Group } from 'three'
import { randomStream } from '../game/math'
import { Model, group, PI } from './geometry'
import { cityHorizon, stack } from './city'
import { masonry, pick, quay } from './site'
import { containerPaint, freightBox } from './marine'
import type { Region } from './region'

const sides = [-1, 1],
  ivory = 0xc1c3be,
  red = 0x9d493e,
  silver = 0x8b908f,
  charcoal = 0x3f4646

// 60 m outreach, 30 m rail span and a 25 m backreach, 46 m above rail.
// The bogies and cable stays are in the same reference frame as the trolley.
function crane(m: Model, x: number, z: number, s: number, slide: number, drop: number) {
  const X = (d: number) => x + d * s
  for (const side of sides) {
    const a = z + side * 8.47
    for (const p of [0, 30]) {
      const sideX = X(p)
      m.box(charcoal, [sideX, 4.05, a], [2.471, 2.14, 9.66])
      m.box(red, [sideX, 6.76, a], [2.041, 3.562, 4.39])
      for (let i = 0; i < 7; i++)
        m.cylinder(0x323638, [sideX, 3.16, a - 3.91 + i * 1.3], 0.52, 0.52, 2.65, [0, 0, PI / 2], 9)
      m.box(red, [sideX, 19.4, a], [1.46, 24.74, 1.813])
      m.box(ivory, [sideX, 36.11, a], [1.49, 9.38, 1.783])
      m.box(red, [sideX, 46.11, a], [1.46, 10.7, 1.817])
      m.rod(red, [sideX, 9.42, a], [X(15), 29.77, a], 0.7, 0.68, 5)
      m.box(ivory, [sideX, 29.73, z], [1.728, 2.413, 18.76])
    }
    m.box(red, [X(15), 29.24, a], [30, 2.05, 1.78])
    m.box(red, [X(-2.5), 52.4, a], [115, 2.419, 2.05])
    for (let i = 0; i < 19; i++) {
      const dx = -59.5 + i * 6
      m.box(i % 2 ? red : ivory, [X(dx), 52.59, a + side * 1.16], [6, 1.27, 0.48])
      m.box(silver, [X(dx), 54.12, a], [0.081, 1.62, 0.08])
    }
    for (const h of [54.33, 54.91]) m.box(silver, [X(-2.5), h, a], [115, 0.067, 0.069])
    m.rod(ivory, [X(1), 53.62, a], [X(8), 78.22, a], 1.15, 1.008, 5)
    m.rod(red, [X(29), 53.6, a], [X(8), 78.2, a], 1.13, 1.05, 5)
    for (const end of [-59.3, -43, -29.6, 39, 54.6])
      m.rod(0x454749, [X(8), 78.19, a], [X(end), 53.31, a], 0.135, 0.135, 6)
    m.box(red, [X(8), 78.71, a], [3.7, 1.331, 2.33])
    for (let i = 0; i < 11; i++) {
      const y = 6.6 + i * 4.047
      m.box(silver, [X(27), y, a], [5.81, 0.23, 3.2])
      m.box(silver, [X(27), y + 2, a], [5.96, 0.26, 1.47], [0, 0, i % 2 ? 0.721 : -0.721])
    }
  }
  m.box(red, [X(8), 78.22, z], [2.36, 1.8, 17.98])
  m.box(ivory, [X(36), 57.125, z], [15.48, 7.88, 15.91])
  m.box(0x585c5b, [X(36), 61.18, z], [16.15, 0.65, 16.08])
  m.box(0x364144, [X(36), 58.84, z], [15.67, 1.36, 16.05])
  for (let j = 0; j < 8; j++) m.box(ivory, [X(30 + 1.661 * j), 58.828, z], [0.132, 1.75, 16.182])
  m.box(charcoal, [X(slide), 50.63, z], [6.57, 1.23, 17.34])
  m.box(ivory, [X(slide - 2.7), 48.748, z], [3.22, 3.443, 3.88])
  m.box(0x3e4848, [X(slide - 2.7), 49.31, z], [3.349, 1.219, 3.903])
  for (const side of sides)
    for (const k of sides) {
      m.rod(
        charcoal,
        [X(slide + 2.45 * k), 50, z + side * 2.51],
        [X(slide + 1.23 * k), 50 - drop, z + side * 2.51],
        0.067,
      )
    }
  m.box(0x9a703c, [X(slide), 50 - drop, z], [2.78, 0.82, 6.73])
  if (drop > 15) freightBox(m, [X(slide), 48.27 - drop, z], 0x864b40)
}

export function* docklands(region: Region) {
  const root = region.root
  const cranes = new Model(),
    industrial = new Model()
  for (const [s, z, trolley, hoist] of [
    [1, -239, -28, 12],
    [1, -322, -41, 26],
    [1, -474, -32, 22],
    [-1, -371, -11, 16],
    [-1, -497, -38, 27],
  ]) {
    yield
    crane(cranes, s === 1 ? 94 : -118, z, s, trolley, hoist)
  }
  masonry(cranes, root)
  const berth = group(root, [71.73, 0, -319], [0, Math.PI, 0])

  yield
  yield* feeder(berth, 'port')

  yield
  stack(industrial, -132, -502, 106)
  stack(industrial, -152, -483, 78)
  stack(industrial, 214, -495, 121)
  for (let i = 0; i < 6; i++) {
    const x = -166 - (i % 3) * 53,
      z = -183 - Math.floor(i / 3) * 50
    industrial.cylinder(ivory, [x, 11.34, z], 20.4, 20.45, 18.44, undefined, 32)
    industrial.cylinder(silver, [x, 20.83, z], 19.911, 20.51, 0.84, undefined, 32)
    for (let j = 0; j < 5; j++)
      industrial.cylinder(0x757978, [x, 4.6 + j * 3.16, z], 20.51, 20.51, 0.136, undefined, 32)
  }
  masonry(industrial, root)

  yield
  cityHorizon(root, 1024, 700)
}

export function portTile(root: Group, n: number) {
  const m = new Model(),
    r = randomStream(433 * n + 881),
    deck = new Model()
  for (const s of sides) {
    if ((s < 0 && n < 2) || (s > 0 && n > 8)) continue
    const edge = s > 0 ? 87 : -111
    quay(m, edge, 2.814, 0, 60, s, false)
    m.box(0x858480, [edge + s * 106, 1.248, 0], [212, 3.05, 60.001])
    for (let i = 0; i < 9; i++) {
      const z = -27 + i * 6.69
      m.box(0x393d3e, [edge - s * 0.41, 1.54, z], [0.996, 2.31, 0.822])
      if (i % 2 === 0) m.box(0xb89955, [edge - s * 0.22, 2.83, z], [0.39, 0.241, 2.41])
    }
    for (const offset of [7, 37]) m.box(charcoal, [edge + s * offset, 2.973, 0], [0.39, 0.43, 60])
    if (n % 3 !== 0) {
      for (let j = 0; j < 8; j++) {
        for (let k = 0; k < 4; k++) {
          const count = 1 + Math.floor(r() * 3)
          for (let i = 0; i < count; i++)
            freightBox(
              deck,
              [edge + s * (42 + 2.54 * k), 4.151 + i * 2.603, j * 6.21 - 22],
              pick(r, containerPaint),
              false,
            )
        }
      }
    } else {
      const x = edge + s * 65
      m.box(0x838884, [x, 11.74, 0], [40, 18.031, 55])
      m.box(0xb0b3ad, [x, 20.97, 0], [41, 0.52, 56])
      for (let j = 0; j < 9; j++) {
        const z = -23 + j * 5.7
        m.box(0x3b4649, [x - s * 20.02, 9.64, z], [0.58, 9.37, 4.63])
        m.box(0x9b9f98, [x - s * 20.33, 11.65, z], [0.18, 4.7, 4.4])
      }
    }
  }
  masonry(m, root)
  masonry(deck, root)
}
