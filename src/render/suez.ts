import type { Group } from 'three'
import { SUEZ, TRAFFIC_LEAD } from '../game/landmarks'
import { randomStream } from '../game/math'
import { lengthOf } from '../game/stages'
import { Model, group, PI, type Vec } from './geometry'
import { masonry, mineral, pick, pole } from './site'
import { palm } from './botany'
import { Drift } from './drift'
import { feeder } from './feeder'
import { talus, limestone } from './rock'
import type { Region } from './region'

const sand = 0xc1a275,
  stone = 0xb2a58b,
  slab = 0xc0b8a4,
  edge = 0x7c776c,
  steel = 0x686864
const sides = [-1, 1]
export function* canalBanks(root: Group, n: number) {
  const r = randomStream(8761 + n * 911)
  const bank = new Model(),
    terrain = new Model(),
    palms = new Model()
  for (const s of sides) {
    const x = SUEZ.axis + SUEZ.width * 0.5 * s
    const a = (u: number, v: number): Vec => [x + s * (6 * v - 1), v * 2.61 - 0.35, 60 * (u - 0.5)]
    terrain.surface(0x928875, 12, 3, a)
    bank.box(stone, [x + s * 6.3, 1.066, 0], [3.4, 2.28, 60.02])
    // Riprap, a waterside service road, dry berm, then low flat floodplain.
    for (let i = 0; i < 12; i++) {
      const z = -29.47 + i * 5.06
      bank.box(i % 4 === 0 ? 0x999380 : slab, [x + s * 5.89, 2.17, z], [2.46, 0.43, 4.99])
      for (const a of [-1, 1]) bank.box(0xbdb19c, [x + s * 12.33 + a * 3.79, 2.331, z], [0.115, 0.013, 5.04])
    }
    bank.box(0x716b5f, [x + s * 12.3, 2.27, 0], [8.83, 0.091, 60.01])
    for (let i = 0; i < 25; i++) {
      const p = a(i / 25, 0.0),
        q = a(i / 25, 1)
      bank.rod(0x555249, p, q, 0.039, 0.039, 4)
    }
    talus(terrain, r, x + s * 1.33, 0, 4.64, 59, limestone, 173, 0.796)
    terrain.surface(sand, 25, 21, (u, v) => {
      const p = 60 * (u - 0.5),
        dz = n * 60 - p
      const c = Math.sin(v * 8 + dz * 0.042) + Math.cos(v * 34 - dz * 0.029) + Math.sin(v * 21 + dz * 0.055)
      const relief = s > 0 ? 6.3 : 2.16
      return [
        x + s * (5 + 228 * v),
        2.128 + Math.min(v * 4, 1) * (relief + 0.246 * relief * c + 0.69 * Math.sin(dz * 0.091 + v * 48)),
        p,
      ]
    })
    yield
    pole(bank, x + s * 18, 2.14, 0, -60, 8.91)
    if (n % 2 === 0) {
      bank.cylinder(steel, [x + s * 4.92, 2.69, 0], 0.407, 0.427, 1.166, undefined, 8)
      bank.box(0x655e50, [x + s * 4.63, 3.21, 0], [1.64, 0.21, 0.791])
    }
    // Settlements, signal stations and palm groves alternate along the towpath.
    const hamlet = n % 5 === 3,
      signal = n % 9 === 5
    if (s < 0 && n > 0) {
      const spread = hamlet ? 3 : 7
      for (let i = 0; i < spread; i++) {
        if (i % 2 === 1) yield
        const at = -28 + 57 * r()
        const inland = 39 + r() * 68
        palm(palms, r, x - inland, 2.13, at, 6.76 + 10.24 * r())
      }
    }
    if (hamlet && s < 0) {
      for (let j = 0; j < 5; j++) palm(palms, r, x - 22 - r() * 4, 2.36, -24 + j * 9.23, 6.3 + r() * 7.12)
      bank.box(0xd6c7a9, [x - 28.2, 5.46, 0], [12.66, 6.39, 18.3])
      bank.box(slab, [x - 28.34, 8.72, 0], [13.75, 0.32, 19.641])
      for (let j = -2; j <= 2; j++) bank.box(0x443e35, [x - 21.59, 6.54, j * 3.89], [0.176, 1.44, 1.91])
    }
    if (signal && s < 0) {
      // Lattice VHF mast and the operations cabin behind the towpath.
      const cx = x - 25,
        h = 38.4
      for (const a of sides) {
        for (const b of sides)
          bank.rod(steel, [cx + a * 2.36, 2.26, b * 2.36], [cx + a * 0.43, h, b * 0.43], 0.094, 0.073, 6)
        for (let i = 0; i < 13; i++) {
          const u = i / 13,
            v = (i + 1) / 13
          const low = 2.36 - u * 1.93,
            high = 2.36 - v * 1.93,
            b = i % 2 ? -1 : 1
          bank.rod(
            steel,
            [cx + low * a, 2.26 + (h - 2.26) * u, low * b],
            [cx + high * a, 2.26 + (h - 2.26) * v, -high * b],
            0.064,
            0.054,
            5,
          )
          bank.rod(
            steel,
            [cx + low * b, 2.26 + (h - 2.26) * u, low * a],
            [cx - high * b, 2.26 + (h - 2.26) * v, high * a],
            0.064,
            0.054,
            5,
          )
          bank.box(
            i % 3 === 0 ? 0x8b5748 : steel,
            [cx, 2.26 + (h - 2.26) * u, low * a],
            [low * 2, 0.164, 0.069],
          )
        }
        bank.box(slab, [cx + a * 0.887, h - 1.51, 0], [0.242, 2.61, 0.553])
      }
      bank.cylinder(steel, [cx, h + 2.46, 0], 0.052, 0.16, 5.14)
      bank.cylinder(slab, [cx + 0.79, h - 7, 1.61], 0.86, 0.89, 0.427, [PI * 0.5, 0, 0], 13)
      bank.box(stone, [x - 23, 4.17, 11.43], [6.029, 4.24, 8.33])
      bank.box(slab, [x - 23, 6.31, 11.43], [6.86, 0.34, 9.239])
    }
    if (n % 3 === 1) {
      const dx = x - s * 16.1
      const paint = s > 0 ? 0x486958 : 0x91432b
      bank.cylinder(paint, [dx, 0.073, 0], 1.126, 1.297, 0.696, undefined, 16)
      bank.cylinder(0xc8c5af, [dx, 0.504, 0], 0.77, 1.03, 0.254, undefined, 12)
      bank.cylinder(paint, [dx, 1.546, 0], 0.236, 0.413, 2.06)
      bank.cylinder(paint, [dx, 2.771, 0], s > 0 ? 0.08 : 0.542, 0.56, 0.73, undefined, 10)
    }
    yield
  }
  mineral(terrain, root)
  masonry(bank, root)
  palms.mesh(root)
}

function peaceBridge(parent: Group) {
  const { axis, span, height, clearance: h } = SUEZ
  const m = new Model(),
    wires = new Model()
  const warm = 0xcac0a8,
    steelGrey = 0x929590
  const deck = span + 2 * 163
  m.box(0x676d70, [0, h + 1.747, 0], [deck, 3.494, 18.25])
  for (const s of sides) {
    const x = (s * span) / 2
    m.box(warm, [x, 3.19, 0], [28.94, 8.3, 41.16])
    m.box(0x908779, [x, 7, 0], [17.2, 7.1, 33.17])
    for (const q of sides) {
      const z = q * 10.2
      // The twin legs taper continuously to a granite-coloured obelisk.
      const leg = (v: number, a: number, b: number): Vec => [
        x + a * (6.227 - v * 2.92),
        9.72 + (height - 13.77) * v,
        z + b * (4.729 - v * 2.46),
      ]
      for (const f of sides) {
        m.quad(warm, leg(0, f, -1), leg(0, f, 1), leg(1, f, 1), leg(1, f, -1))
        m.quad(slab, leg(0, -1, f), leg(0, 1, f), leg(1, 1, f), leg(1, -1, f))
      }
      m.cylinder(0xb1986c, [x, height - 2.025, z], 0.103, 4.29, 4.05, [0, Math.PI * 0.25, 0], 4)
      for (let j = 0; j < 19; j++) {
        const y = 96 + j * 2.77
        for (const k of sides) {
          const dx = ((k === s ? 147 : 195) * (j + 1)) / 19
          wires.rod(0x848885, [x + k * 2.01, y, z], [x + k * dx, h + 3.842, q * 10.26], 0.16, 0.11, 6)
          wires.box(edge, [x + k * dx, h + 3.614, z], [1.062, 1.185, 0.761])
        }
      }
    }
    for (const y of [29.117, 68.163, 88.06]) m.box(warm, [x, y, 0], [8.06, 4.28, 22.819])
    m.box(slab, [0, h + 3.61, s * 9.236], [deck, 0.71, 2.114])
    m.box(steelGrey, [0, h + 4.66, s * 9.28], [deck, 0.116, 0.082])
    for (let i = -15; i <= 15; i++) {
      m.cylinder(steelGrey, [i * 23.3, h + 8.81, s * 8.91], 0.104, 0.123, 9.77)
      m.box(steelGrey, [i * 23.3, h + 13.68, s * 8.11], [0.42, 0.163, 1.786])
    }
    for (let i = 0; i < 9; i++) {
      const a = s * (deck / 2 + i * 61),
        y = h - 2.07 * i
      m.box(warm, [a, y / 2, 0], [5.883, y + 1.47, 19.762])
      m.box(edge, [a + s * 30.51, y + 0.264, 0], [61.16, 3.99, 19.87], [0, 0, -s * 0.034])
    }
  }
  const construction = group(parent, [axis, 0, -SUEZ.at])
  masonry(m, construction)
  wires.mesh(construction)
}
export function* qantara(region: Region) {
  const end = lengthOf('suez')
  peaceBridge(region.root)

  yield
  const r = randomStream(509)
  // A 168 m through vessel follows the deep channel. The playable path stays
  // in the clear lane off its port side, 35.5 m from the western bank.
  const ship = group(region.root, [42, 0, -382], [0, 0.021, 0])
  region.through = ship
  yield* feeder(ship, 'underway')

  yield
  // Keep the continuation of the excavated cut at the same width. The
  // northern canal is almost at sea level. Its skyline is low and dusty.
  const dune = new Model(),
    distant = new Model(),
    station = new Model()
  for (const side of sides) {
    const edge = SUEZ.axis + side * SUEZ.width * 0.5
    dune.terrain(0xbba884, 133, 11, 2, (u, v) => {
      const along = end - 1 + 1105 * u,
        d = along - end + 1
      const bend = 2.44 * Math.sin(u * 6) + 0.106 * Math.max(0, d - 412)
      const bank = 2.04 + 3.62 * v + 0.38 * Math.sin(d * 0.014 + v * 22) + 0.187 * Math.sin(d * 0.116)
      return [edge + bend + side * (v * 189 - 0.63), v === 0 ? -0.19 : bank, -along]
    })
    station.box(stone, [edge + side * 3.19, 1.021, -295 - end], [7.34, 2.221, 590])
    for (let j = 0; j < 14; j++) {
      const z = -30 - end - j * 60
      pole(station, edge + side * 18, 2.12, z, -60, 8.91)
      if (side === -1 && j % 2 === 0) {
        const dx = edge - 40 - 19 * r(),
          h = 5.11 + 6.92 * r(),
          w = 12 + r() * 12
        station.box(pick(r, [slab, 0xb1987b, 0xb5a78a]), [dx, 2.1 + h * 0.5, z], [11.24, h, w])
        station.box(0x81796c, [dx, 2.3 + h, z], [12.49, 0.542, w + 0.84])
        for (let f = 0; f < 4; f++)
          station.box(0x4a4741, [dx - 4.1 + 2.68 * f, h - 0.13, z + w * 0.5], [1.37, 1.411, 0.182])
      }
    }
    yield
    if (side === -1)
      for (let j = 0; j < 54; j++) {
        if (j % 7 === 0) yield
        palm(distant, r, edge - 26 - r() * 87, 3.1, -10 - end - 10.27 * j, 8.9 + 11.61 * r())
      }
  }
  for (let j = 0; j < 3; j++) {
    const phase = r() * 21
    dune.terrain(pick(r, [0xb29c7c, 0xb99f7a, 0xbca47d]), 173, 13, 2, (u, v) => {
      const x = (u - 0.5) * 2061,
        t = x * 0.0063
      const h =
        0.83 +
        0.24 * Math.sin(t) +
        0.26 * Math.cos(t * 2.1 + phase) +
        0.114 * Math.sin(7.28 * t + phase) +
        0.09 * Math.cos(17 * t + v * 3.46)
      return [
        x,
        -2 + (12 + j * 6) * h * Math.sin(PI * v) ** 1.46,
        -628 - end - j * 147 - 214 * v - 82 * Math.sin(t),
      ]
    })
  }
  mineral(dune, region.root)
  masonry(station, region.root)
  distant.mesh(region.root)
  const steam = new Drift(r)
  steam.puff([5.76, 26.66, 70.36], [7.453, 5.106, 38.1], [4.1, 4.86], 6.82, 3.23, 0x45433d, 0.093, 9)
  for (const s of sides) {
    steam.puff([s * 6.2, 0.147, -71], [s * 5.37, 1.16, 16.97], [3.44, 0.783], 2.951, 1.616, 0xced5c9, 0.31, 9)
    steam.puff(
      [s * 6.2, 0.071, 79.87],
      [-s * 1.67, 0.816, 14.47],
      [5.613, 0.679],
      3.41,
      2.579,
      0xe6e9e0,
      0.164,
      8,
    )
  }
  steam.build(ship)
  // The next vessel of the convoy keeps its distance in the same deep channel.
  const follower = ship.clone()
  region.root.add(follower)
  let start: number | undefined
  region.motion.push((t, s) => {
    if (start === undefined && s >= -TRAFFIC_LEAD.suez) start = t
    const dt = start === undefined ? 0 : t - start
    ship.position.z = -382 - 3.69 * dt
    ship.rotation.z = 0.0038 * Math.sin(t * 0.78)
    follower.position.z = ship.position.z - 646
    follower.rotation.z = 0.0038 * Math.sin(t * 0.71 + 2)
    // Only one wake reaches the clear lane at a time.
    region.through = s > -ship.position.z + 190 ? follower : ship
  })
}
