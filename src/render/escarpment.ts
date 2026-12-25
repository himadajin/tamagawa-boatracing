import * as T from 'three'
import type { Group } from 'three'
import { randomStream, smooth } from '../game/math'
import { Model, PI, surface, type Vec } from './geometry'
import { Grove, mineral, pick, type Rand } from './site'
import { palm, reeds } from './botany'
import { limestone, outcrop } from './rock'
import { Drift } from './drift'
import { waterfall } from './niagara'

const { sin, cos } = Math
// The route has turned away from this plateau before the next basin.
// Ramparts at both ends meet the karst on the two banks.
const shelf = 73.6,
  source = -29.2,
  lip = -757
const channel = (x: number) => smooth((Math.abs(x - source) - 15) / 29)
const ledge = (x: number) =>
  shelf + channel(x) * (7 + 9.6 * sin(x * 0.062) + 2.6 * cos(x * 0.13) + 0.9 * sin(x * 0.914))
const edge = (x: number) =>
  lip - channel(x) * (17.6 + 23.1 * sin(x * 0.091) + 6.28 * cos(x * 0.179) + 2.69 * cos(0.857 * x))
function face(x: number, y: number): Vec {
  const v = 1 - y / shelf
  const seams = sin(x * 0.61 + 0.31 * v) + 0.62 * cos(x * 1.233 - 0.48 * v) + 0.233 * cos(x * 2.07)
  const beds = sin(y * 0.52 + 0.195 * x) * 0.49 + cos(0.19 * y + 0.103 * x)
  const buttress = v * (16.1 + 12.11 * sin(0.124 * x) + 6.61 * sin(0.229 * x))
  const fall = channel(x)
  const z = edge(x) + v * (seams + 1.241 * beds) + (1 - fall) * v * 1.33 + fall * (buttress + seams)
  return [x, y, z]
}

function plunge(parent: Group, spray: Drift, r: Rand, x0: number, width: number, speed: number) {
  // Generate the ballistic curtain in world metres. UVs use the same
  // metre-to-phase conversion as the 57 m cascade at Horseshoe Falls.
  const distance = speed * Math.sqrt((2 * shelf) / 9.81)
  const water = surface(34, 19, (u, v) => {
    const plume = 0.186 * sin(u * 37.4) + 0.21 * cos(u * 9.44) + 0.09 * sin(u * 261.3)
    const spread = 0.938 + v * 0.321 + 0.048 * cos(PI * v * 2 + plume)
    const x = x0 + width * (u - 0.5) * spread + 2.86 * v * v + 0.51 * sin(v * 5) * v
    return [
      x,
      shelf + 0.09 - (shelf + 2.3) * v + 0.167 * plume,
      lip + distance * Math.sqrt(v) * (1 + 0.157 * plume) + plume * 0.57,
    ]
  })
  const uv = water.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, 0.52 + (x0 + width * (uv.getX(i) - 0.5)) / 670, (uv.getY(i) * shelf) / 57)
  }
  parent.add(new T.Mesh(water, waterfall()))
  const apron = lip + distance
  for (let i = 0; i < 13; i++) {
    const x = x0 + (r() - 0.44) * width * 1.84 + 1.11,
      z = apron + 1.2 * r()
    const a = 4.44 + 9.31 * r()
    spray.puff(
      [x, 0.5, z],
      [7.65 + 8 * r(), 8.98 + 21 * r(), 5.8],
      [a * 1.73, a],
      5.3,
      1.97,
      0xd3dcd4,
      0.214,
      2,
    )
    spray.puff([x, 1.29, z], [14.8, 5.1, 14.6], [a * 2.35, a * 0.8], 4.27, 2.21, 0xd2dcd6, 0.123, 2)
  }
}

/** The plateau at the end of the basin, 757 m from the origin of its parent. */
export function* escarpment(parent: Group) {
  const r = randomStream(84121)
  const rocks = new Model(),
    cover = new Model(),
    spray = new Drift(r),
    grove = new Grove(r)
  const axis = (t: number) => -146 + t * 305
  rocks.terrain(0x6e6959, 259, 34, 3, (u, v) => {
    const x = axis(u)
    return face(x, (ledge(x) + 1.8) * v - 1.9)
  })
  yield
  rocks.terrain(0x495137, 244, 10, 2, (u, v) => {
    const x = axis(u)
    return [x, ledge(x) - 0.126 + 3.11 * v * v + v * sin(x * 0.31), edge(x) - v * 114]
  })
  yield
  for (const x of [-128, -111, -86, -59, -46, -16, -9, 7, 34, 53, 69, 105, 132]) {
    const w = x < -4 && x > -52 ? 3.16 : 10 + 15 * r()
    const h = ledge(x) * (0.87 + 0.32 * r())
    outcrop(rocks, r, [x, -3.1, edge(x) - 0.549 * w], [w, h, 1.18 * w], pick(r, limestone), 0.25, 0.097)
    if (Math.abs(x - source) > 24) {
      for (let i = 0; i < 17; i++) {
        const px = x + (r() - 0.5) * w
        const y = h * (0.33 + 0.29 * r())
        const z = face(px, y)[2]
        rocks.rock(pick(r, limestone), [px, y, z], [3.67, 9.61 * r() + 0.58, 5.57], [0, PI * r(), 0.083], 1)
      }
    }
  }
  yield
  // Dark wet bedding behind the narrow channel at the lip.
  for (let j = 0; j < 31; j++) {
    const x = source + (r() - 0.5) * 23
    const len = 0.24 + r() * 21
    const w = 0.18 + 0.64 * r()
    rocks.surface(0x43453d, 1, 6, (u, v) => {
      const p = face(x + u * w, shelf - 0.167 - v * len)
      p[2] += 0.183
      return p
    })
  }
  mineral(rocks, parent)
  for (let i = 0; i < 129; i++) {
    if (i % 35 === 0) yield
    const x = axis(r())
    if (Math.abs(x - source) < 12.5) continue
    const position: Vec = [x, ledge(x) - 2.4, edge(x) - 1.8 - 23 * r()]
    const height = 7 + r() ** 2.1 * 28
    if (i % 9 === 0) grove.tree(...position, height * 0.773, false, 0x455938)
    else grove.conifer(...position, height, r() < 0.16)
  }
  for (const s of [-1, 1]) {
    const bank = new Model(),
      trees = new Grove(r)
    for (let j = 0; j < 14; j++) {
      const pz = -680 + j * 18.3
      const px = s * (35 + 6.9 * sin(pz * 0.039) + r() * 4.2)
      const h = 2.68 + r() * 6.24
      outcrop(bank, r, [px, -1.42, pz], [9.73, h + 1.42, 16.61], 0x575744, 0.46, 0.13)
      for (let k = 0; k < 6; k++) {
        const center = px + s * (1 + r() * 21)
        const z = pz + (r() - 0.5) * 17.23
        const height = 5 + r() * 11
        const y = k % 2 ? -0.71 : 0
        trees.conifer(center, y, z, 10.7 + r() ** 1.53 * 30.1, k % 3 === 0)
        trees.tree(px + (r() - 0.5) * 8, y, z, height, false, pick(r, [0x3b4b30, 0x344632, 0x434c2c]))
      }
      for (let q = 0; q < 3; q++) {
        const x = px - s * (4.3 + r() * 3),
          z = pz + (r() - 0.5) * 10
        bank.rock(pick(r, limestone), [x, 0.483, z], [3.3, 2.43, 4.33], [r(), PI * r(), 0.13], 1)
        palm(cover, r, x, 1.43, z, 3.47 + r() * 5.32, false, true)
        reeds(cover, r, x - s * 2, 0.14, z, 2.11, 6, 1.84, 31, true)
      }
      yield
    }
    mineral(bank, parent)
    trees.build(parent)
    yield
  }
  yield
  cover.mesh(parent)
  grove.build(parent)
  plunge(parent, spray, r, source - 2.81, 10.44, 3.87)
  plunge(parent, spray, r, source + 4.12, 2.58, 3.27)
  plunge(parent, spray, r, source + 8.91, 1.12, 2.26)
  spray.build(parent)
}
