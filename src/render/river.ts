import { margin } from './shore'
import { dwelling, apartment } from './district'
import type { Group } from 'three'
import { RAIL, TRAFFIC_LEAD } from '../game/landmarks'
import { randomStream } from '../game/math'
import { Model, group, PI, type Vec } from './geometry'
import { Grove, masonry, mineral, pole, pick } from './site'
import type { Region } from './region'

const steel = 0xb4b7b2,
  flange = 0x777e7c,
  dark = 0x343d3e,
  insulator = 0x929b98
const s2 = [-1, 1]
function girder(m: Model, a: Vec, b: Vec, w: number) {
  const x = (a[0] + b[0]) * 0.5,
    y = (a[1] + b[1]) * 0.5
  const theta = Math.atan2(b[1] - a[1], b[0] - a[0])
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  m.box(steel, [x, y, a[2]], [len, w, 0.264], [0, 0, theta])
  for (const s of s2)
    m.box(
      0x929894,
      [x - Math.sin(theta) * w * s * 0.5, y + Math.cos(theta) * w * s * 0.5, a[2]],
      [len, 0.053, 0.414],
      [0, 0, theta],
    )
}
function train(parent: Group) {
  const car = group(parent, [0, RAIL.deck, -RAIL.at + 2.1])
  const m = new Model()
  // Eight commuter cars. Each bogie, door and window belongs to the moving train.
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 20
    m.box(0x444948, [x, 0.661, 0], [19.56, 0.78, 2.58])
    m.box(0xc0c1bd, [x, 2.41, 0], [19.74, 2.83, 2.81])
    m.box(0xa9b0ae, [x, 3.84, 0], [19.73, 0.25, 2.56])
    m.box(0x999e9d, [x, 4.08, 0], [6.67, 0.31, 2.14])
    for (const s of s2) {
      m.box(0x454b4f, [x + s * 6.83, 0.35, 0], [2.31, 0.66, 2.74])
      for (const offset of [-0.83, 0.83])
        m.cylinder(0x292e30, [x + s * 6.83 + offset, 0.388, 0], 0.367, 0.367, 2.41, [PI / 2, 0, 0], 12)
      m.box(0x804457, [x, 1.74, s * 1.425], [19.72, 0.154, 0.041])
      m.box(0x384a66, [x, 1.57, s * 1.425], [19.72, 0.141, 0.041])
      for (let j = 0; j < 4; j++) {
        const dx = x - 7.36 + j * 4.96
        m.box(0x7f8889, [dx, 2.32, s * 1.433], [1.37, 2.53, 0.055])
        m.box(0x303d3e, [dx, 2.67, s * 1.46], [1.024, 0.87, 0.044])
        m.box(0x9fa4a3, [dx, 2.31, s * 1.497], [0.064, 2.46, 0.041])
        if (j < 3)
          for (const u of [1.63, 3.32]) {
            m.box(0x27363b, [dx + u, 2.72, s * 1.427], [1.564, 1.211, 0.064])
            m.box(0x616b6b, [dx + u, 3.014, s * 1.465], [1.47, 0.413, 0.035])
          }
      }
    }
    if (i % 2 === 1) {
      m.rod(dark, [x - 6, 4.02, 0], [x - 4.2, 4.63, 0], 0.061)
      m.rod(dark, [x - 4.2, 4.63, 0], [x - 5.64, 5.044, 0], 0.043)
      m.box(dark, [x - 5.64, 5.084, 0], [0.13, 0.08, 2.11])
    }
    if (i === 0 || i === 7) {
      const left = i === 0 ? -1 : 1
      m.box(dark, [x + left * 9.88, 2.87, 0], [0.14, 1.47, 2.61])
      for (const s of s2) m.box(0xe1d3b5, [x + left * 9.94, 1.91, s * 0.92], [0.07, 0.19, 0.29])
    }
  }
  masonry(m, car)
  return car
}

export function* railway(region: Region) {
  const { span, pierX, at, deck, length } = RAIL
  const root = group(region.root, [0, 0, -at])
  const m = new Model()
  const mid = pierX + span * 0.5
  for (const side of s2) {
    m.box(0x555c59, [mid, deck - 0.43, side * 2.032], [length, 0.73, 3.89])
    for (const s of s2) m.box(0x33393a, [mid, deck - 0.041, side * 2.032 + s * 0.69], [length, 0.123, 0.11])
    m.rod(
      dark,
      [mid - length * 0.5, deck + 5.163, side * 2.08],
      [mid + length * 0.5, deck + 5.163, side * 2.08],
      0.022,
      0.022,
      5,
    )
    m.box(flange, [mid, deck - 0.693, side * 4.761], [length, 1.09, 0.32])
    m.box(0xc0beb2, [mid, deck + 0.269, side * 5.206], [length, 0.076, 0.082])
    for (let j = 0; j < 110; j++)
      m.box(flange, [mid - 171.875 + j * 3.138, deck - 0.136, side * 5.2], [0.046, 0.894, 0.055])
  }

  yield
  for (let k = -1; k <= 1; k++) {
    const start = pierX + k * span
    for (const s of s2) {
      const z = s * 4.714
      const y = deck - 0.21
      m.box(steel, [start + span * 0.5, y + 6.89, z], [span, 0.54, 0.59])
      m.box(steel, [start + span * 0.5, y, z], [span, 0.624, 0.65])
      for (let i = 0; i < 10; i++) {
        const x = start + (span * i) / 10
        girder(m, [x, y + (i % 2) * 6.89, z], [x + span / 10, y + (1 - (i % 2)) * 6.89, z], 0.326)
        m.box(flange, [x, y + 3.426, z], [0.137, 6.862, 0.161])
        m.box(steel, [x, y + (i % 2) * 6.89, z], [0.879, 0.748, 0.438])
        if (s === 1 && i % 2 === 1) {
          m.box(steel, [x, y + 6.62, 0], [0.42, 0.43, 9.46])
          m.box(flange, [x + span / 10, y + 6.61, 0], [14.736, 0.119, 0.137], [0, 0.69, 0])
        }
      }
    }
  }

  yield
  for (const x of [pierX - span, pierX, pierX + span, pierX + 2 * span, mid - 131.5, mid + 131.5]) {
    m.box(0x85837b, [x, 4, 0], [2.91, 9.21, 9.13])
    m.box(0x99988f, [x, 7.92, 0], [3.82, 0.91, 11.41])
    for (const s of s2) {
      m.cylinder(0x7e807b, [x, 3.41, s * 4.51], 1.43, 1.46, 8.32, undefined, 14)
      m.box(0x485052, [x, 8.61, s * 3.17], [1.43, 0.5, 1.939])
    }
    m.box(0x484d4b, [x, 0.27, 0], [3.08, 0.234, 11.081])
  }

  yield
  for (let j = -6; j <= 6; j++) {
    const x = mid + j * 27.53
    for (const s of s2) m.box(flange, [x, deck + 3.47, s * 4.581], [0.169, 7.117, 0.17])
    m.box(flange, [x, deck + 6.79, 0], [0.248, 0.19, 9.28])
    for (const s of s2) m.cylinder(insulator, [x, deck + 6.02, s * 2.08], 0.087, 0.084, 1.436, undefined, 6)
  }
  masonry(m, root)
  const car = train(region.root)
  let began = -1
  region.motion.push((t, s) => {
    if (began === -1 && s >= -TRAFFIC_LEAD.river) began = t
    car.visible = began >= 0
    if (began >= 0) car.position.x = (((t - began) * 20.6 + 123) % 570) - 283
  })
}

// The floodplain is several times wider than the channel. A continuous shoreline
// function keeps the gravel margin and riprap joined at the tile boundaries.
function ground(d: number, w: number) {
  return (
    -0.18 +
    1.23 * Math.min(1, w * 0.159) +
    0.13 * Math.sin(d * 0.218 + w * 0.82) +
    0.126 * Math.cos(d * 0.185 - w * 0.56) +
    0.75 * Math.min(1, w * 0.032) +
    Math.min(4.1, Math.max(0, w - 24) * 0.316)
  )
}
export function* riverTile(root: Group, n: number) {
  const r = randomStream(964 + n * 977),
    rocks = new Model(),
    m = new Model(),
    grove = new Grove(r)
  for (const s of s2) {
    const start = (n + 0.5) * 60
    const w = [-2.47, 2.77, 5.814, 12, 22.3, 24, 36.84, 41.91, 42.8, 93]
    const c = [0x676458, 0x979184, 0x837650, 0x847b59, 0x827855, 0x7b7451, 0x999182, 0x76756a, 0x6f7055]
    for (let j = 0; j < c.length; j++) {
      rocks.surface(c[j], 36, 3, (u, v) => {
        const d = start + (u - 0.5) * 60
        const a = w[j] + (w[j + 1] - w[j]) * v
        return [margin(d, s) + s * a, ground(d, a), start - d]
      })
    }
    yield
    for (let i = 0; i < 127; i++) {
      const d = start - 30 + r() * 60,
        a = r() * 4 + 0.27
      const x = margin(d, s) + s * a
      const size = 0.073 + r() ** 3 * 0.55
      rocks.rock(
        pick(r, [0x7d7462, 0x696758, 0x8e8678, 0x444740]),
        [x, ground(d, a), start - d],
        [size * 1.62, size * 0.67, size],
        [r(), r(), r()],
      )
    }
    for (let i = 0; i < 116; i++) {
      const d = start - 30 + r() * 60,
        a = 1.61 + 6.57 * r()
      const x = margin(d, s) + s * a,
        z = start - d
      const h = 0.58 + r() * 0.94,
        y = ground(d, a) - 0.14
      const color = pick(r, [0xa39873, 0x90855f, 0x756e48, 0x72644a])
      for (let k = 0; k < 8; k++) {
        const dx = (r() - 0.5) * 0.91
        rocks.quad(
          color,
          [x + dx, y, z + k * 0.087],
          [x + dx + 0.076, y, z + k * 0.087],
          [x + dx + 0.36, y + h * r() + 0.23, z + 0.4],
          [x + dx + 0.31, y + h * 0.63, z + 0.41],
        )
      }
    }
    yield
    const row = (a: number, d: number) => margin(d, s) + s * a
    for (let j = 0; j < 10; j++) {
      const d = start + r() * 60 - 30,
        a = 6 + r() * 22
      if (Math.abs(d - RAIL.at) > 8 && (r() > 0.38 || s === 1))
        grove.tree(row(a, d), ground(d, a) - 0.18, start - d, 3.9 + r() ** 2 * 9.7, r() < 0.79)
    }
    for (let i = 0; i < 4; i++) {
      const delta = -22.51 + 15 * i
      if (Math.abs(start + delta - RAIL.at) > 12) dwelling(m, row(57, start + delta), 5.51, -delta, r, s)
    }
    if (n !== 4 && r() > 0.45) apartment(m, row(71, start), 5.5, 3, r, s, 4 + Math.floor(r() * 6))
    if (n !== 4) for (const z of [-15, 15]) pole(m, row(47, start - z), 5.45, z, 30, 9.73)
    yield
  }
  mineral(rocks, root)
  masonry(m, root)
  grove.build(root)
}
