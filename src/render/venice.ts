import { promenade as quayWidth } from './shore'
import type { Group } from 'three'
import { RIALTO } from '../game/landmarks'
import { randomStream } from '../game/math'
import { lengthOf } from '../game/stages'
import { Model, PI, TAU, group, type Vec } from './geometry'
import { masonry, pick, type Rand } from './site'
import { gondola } from './marine'
import type { Region } from './region'

const plaster = [
  0xccac8a, 0xc79276, 0xe0c48e, 0xaa6b57, 0xccb6a0, 0xd1a47d, 0xdad4c4, 0xb48261, 0xab8772, 0xd5bc9a,
]
const shutters = [0x384c43, 0x2d423b, 0x464b43, 0x51463b, 0x4b5551, 0x394b49, 0x5a372e]
const roofs = [0x985d45, 0x794533, 0x8c4931, 0xb4704d, 0x704438]
const pietra = 0xd3cabc,
  stone = 0xb2a898,
  dark = 0x272725,
  glass = 0x333a3b,
  wood = 0x674e3a,
  wet = 0x68665a
const sides = [-1, 1]
const { sin, cos } = Math

// The facade lies on the left face of each solid; the bank group mirrors the
// other shore. Window jambs, shutters and balconies are independent solids.
function recess(
  m: Model,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  tint: number,
  arched: boolean,
) {
  const cap = arched ? w * 0.49 : 0
  const top = y + h - cap
  const face = (depth: number, height: number, dz: number): Vec => [x - depth, height, z + dz]
  m.quad(tint, face(0.04, y, -w / 2), face(0.04, y, w / 2), face(0.04, top, w / 2), face(0.04, top, -w / 2))
  if (arched) {
    for (let i = 0; i < 10; i++) {
      const a = (i * PI) / 10,
        b = a + PI / 10
      const arc = (theta: number, r: number, d: number) => face(d, top + r * sin(theta), r * cos(theta))
      m.quad(
        tint,
        arc(a, cap, 0.04),
        arc(b, cap, 0.04),
        face(0.04, top, cap * cos(b)),
        face(0.04, top, cap * cos(a)),
      )
      m.quad(
        pietra,
        arc(a, cap, 0.098),
        arc(b, cap, 0.098),
        arc(b, cap + 0.115, 0.115),
        arc(a, cap + 0.115, 0.115),
      )
    }
  } else m.box(pietra, [x - 0.087, top + 0.067, z], [0.198, 0.132, w + 0.306])
  for (const s of sides)
    m.box(pietra, [x - 0.046, (y + top) * 0.5, z + s * (w + 0.093) * 0.5], [0.142, top - y, 0.096])
  m.box(stone, [x - 0.112, y - 0.046, z], [0.268, 0.132, w + 0.365])
}

function balcony(m: Model, x: number, y: number, z: number, length: number) {
  m.box(stone, [x - 0.563, y - 0.092, z], [1.165, 0.183, length + 0.13])
  const legs = Math.floor(length / 0.276)
  for (let i = 0; i <= legs; i++) {
    const at = z + (i / legs - 0.5) * length
    if (i % 5 === 0) m.box(pietra, [x - 1.04, y + 0.466, at], [0.217, 0.925, 0.157])
    else m.cylinder(stone, [x - 1.04, y + 0.445, at], 0.042, 0.081, 0.794, undefined, 5)
  }
  for (const dy of [0.047, 0.904]) {
    m.box(pietra, [x - 1.04, y + dy, z], [0.226, 0.131, length + 0.105])
    for (const s of sides) m.box(pietra, [x - 0.55, y + dy, z + s * length * 0.5], [1.06, 0.131, 0.166])
  }
  for (const s of sides)
    m.box(stone, [x - 0.357, y - 0.311, z + s * length * 0.39], [0.763, 0.226, 0.23], [0, 0, 0.439])
}

function palazzo(m: Model, details: Model, r: Rand, x: number, z: number, w: number) {
  const color = pick(r, plaster),
    joinery = pick(r, shutters),
    tile = pick(r, roofs)
  const n = Math.floor(2.87 + r() * 2.37),
    floor = 3.09 + r() * 0.774,
    ground = 4.076 + r() * 0.411
  const h = ground + (n - 1) * floor + 0.23,
    depth = 10.5 + 5.2 * r()
  const ornate = r() > 0.48,
    cols = Math.max(3, Math.floor(w / (ornate ? 2.353 : 2.693)))
  const pitch = w / (cols + 0.34),
    bay = pitch * (ornate ? 0.578 : 0.458)
  m.box(color, [x + depth / 2, h / 2, z], [depth, h, w - 0.025])
  m.box(stone, [x + depth / 2, 0.23, z], [depth + 0.298, 1.22, w - 0.017])
  m.box(wet, [x - 0.201, 0.154, z], [0.202, 0.53, w - 0.036])
  m.box(pietra, [x + depth / 2, ground, z], [depth + 0.39, 0.219, w + 0.011])
  // Hip roof with eaves, masonry chimneys and terracotta pots.
  const front = x - 0.427,
    back = x + depth + 0.38,
    dz = w * 0.5 + 0.36,
    mid = x + depth * 0.5
  const ridge = h + 1.93
  for (const s of sides) {
    const end = z + dz * s,
      a = z + dz * 0.56 * s
    m.quad(tile, [front, h, end], [back, h, end], [mid + 0.147, ridge, a], [mid - 0.147, ridge, a])
    const edge = mid + s * (depth * 0.5 + 0.397)
    m.quad(
      tile,
      [edge, h, z - dz],
      [edge, h, z + dz],
      [mid, ridge, z + dz * 0.56],
      [mid, ridge, z - dz * 0.56],
    )
    m.box(0x6a5343, [edge, h - 0.08, z], [0.116, 0.143, w + 0.52])
    m.box(pietra, [mid, h - 0.221, z], [depth + 0.514, 0.23, w + 0.19])
    m.box(stone, [x - 0.013, h * 0.5, z + s * (w * 0.5 - 0.159)], [0.177, h, 0.331])
    details.cylinder(
      0x64594b,
      [x - 0.196, h * 0.51, z + s * (w * 0.5 - 0.291)],
      0.054,
      0.052,
      h * 0.96,
      undefined,
      6,
    )
    for (let f = 0; f < n; f++)
      for (let j = 0; j < 3; j++) {
        const px = x + 2.53 + j * 2.88,
          y = 1.862 + f * floor
        m.box(glass, [px, y, end - s * 0.321], [1.181, 1.684, 0.105])
        m.box(joinery, [px - 0.697, y, end - s * 0.318], [0.304, 1.723, 0.129])
        m.box(stone, [px, y - 0.911, end - s * 0.28], [1.53, 0.122, 0.189])
      }
  }
  for (let j = 0; j < 1 + Math.floor(r() * 3); j++) {
    const px = x + 2 + r() * 5.88,
      pz = z + (r() - 0.5) * w * 0.73
    m.box(0xa87b62, [px, h + 1.09, pz], [0.745, 2.411, 0.69])
    m.cylinder(tile, [px, h + 2.645, pz], 0.365, 0.256, 0.853, undefined, 8)
    m.cylinder(stone, [px, h + 3.097, pz], 0.402, 0.388, 0.101, undefined, 8)
  }
  const doors = ornate && w > 12 ? 3 : 1
  for (let i = 0; i < cols; i++) {
    const k = i - (cols - 1) * 0.5,
      at = z + pitch * k
    const portal = Math.abs(k) < Math.max(0.515, doors * 0.5)
    if (portal) {
      const width = pitch * 0.806
      recess(m, x, 0.016, at, width, 3.467, 0x28231f, true)
      m.box(0x47382b, [x - 0.064, 1.346, at], [0.074, 2.476, width * 0.906])
      for (const s of sides) {
        m.box(0x5e4833, [x - 0.116, 1.489, at + s * width * 0.232], [0.093, 2.024, width * 0.384])
        m.box(0x463124, [x - 0.163, 1.522, at + s * width * 0.232], [0.021, 1.842, width * 0.324])
      }
      if (r() > 0.6) m.box(stone, [x - 0.461, 0.227, at], [0.907, 0.285, width + 0.217])
    } else {
      recess(m, x, 1.296, at, bay, 1.79, 0x2f3531, false)
      for (let j = -2; j <= 2; j++)
        details.box(0x6c685a, [x - 0.089, 2.167, at + j * bay * 0.18], [0.057, 1.83, 0.047])
    }
  }
  const variant = r()
  for (let f = 1; f < n; f++) {
    const y = ground + (f - 1) * floor
    const loggia = ornate && (f === 1 || r() > 0.53)
    if (f > 1 && r() > 0.51) m.box(stone, [x - 0.067, y, z], [0.245, 0.131, w])
    for (let i = 0; i < cols; i++) {
      const k = i - (cols - 1) / 2,
        at = z + pitch * k
      const opening = loggia && Math.abs(k) < 1.94
      const width = opening ? pitch * 0.749 : bay
      const bottom = y + (opening ? 0.16 : 0.643)
      const height = floor - (opening ? 0.643 : 1.291)
      recess(m, x, bottom, at, width, height, opening ? dark : glass, opening || variant > 0.81)
      if (!opening) {
        const gap = r() > 0.116 ? width * 0.769 : width * 0.213
        for (const s of sides) {
          const pos = at + s * gap
          m.box(
            joinery,
            [x - 0.16, bottom + height * 0.5, pos],
            [0.136, height, width * 0.431],
            [0, s * (r() * 0.36 - 0.055), 0],
          )
          if (r() > 0.21)
            for (let j = 0; j < 3; j++)
              details.box(
                0x272f2a,
                [x - 0.232, bottom + height * (0.068 + j * 0.409), pos],
                [0.012, 0.041, width * 0.43],
              )
        }
      }
      details.box(0x878174, [x - 0.09, bottom + height * 0.432, at], [0.069, height * 0.861, 0.037])
      details.box(0x878174, [x - 0.078, bottom + height * 0.694, at], [0.069, 0.044, width])
    }
    if (loggia || (variant > 0.76 && f === 1))
      balcony(details, x, y + 0.073, z, Math.min(w * 0.83, pitch * 3.8))
  }
}

function bricola(m: Model, x: number, z: number, h: number, paint = 0) {
  const timber = paint || 0x615042
  m.cylinder(timber, [x, h * 0.42, z], 0.137, 0.17, h * 1.19, undefined, 9)
  m.cylinder(0x47453b, [x, 0.093, z], 0.172, 0.175, 0.407, undefined, 9)
  for (const y of [0.74, h - 0.19]) m.cylinder(dark, [x, y, z], 0.162, 0.163, 0.052, undefined, 9)
  if (!paint) return
  m.cylinder(0xe2d6b4, [x, h + 0.089, z], 0.023, 0.163, 0.203, undefined, 8)
  m.surface(0xddd6c5, 10, 45, (u, v) => {
    const a = TAU * (u * 0.414 + v * 3.85),
      radius = 0.17 - 0.026 * v
    return [x + radius * sin(a), 0.854 + v * (h - 0.995), z + radius * cos(a)]
  })
}

export function* grandCanal(root: Group, n: number) {
  const bridge = Math.floor(RIALTO.at / 60)
  const r = randomStream(84791 + 61 * n)
  for (const s of sides) {
    const face = group(root)
    face.scale.x = s
    const block = new Model(),
      ornament = new Model()
    const edge = quayWidth(n, s)
    const promenade = Math.abs(n - bridge) < 2 ? 4.1 : r() > 0.61 ? 2.18 : 0.147
    block.box(0x988c7d, [edge + 31, 0.076, 0], [62, 1.11, 60])
    block.box(0x5b6351, [edge - 0.018, 0.112, 0], [0.09, 0.287, 60])
    block.box(stone, [edge, 0.597, 0], [0.27, 0.144, 60])
    const count = r() > 0.5 ? 4 : 5
    let start = -30
    for (let i = 0; i < count; i++) {
      const end = i === count - 1 ? 30 : -30 + (60 * (i + 1)) / count + (r() - 0.5) * 4.5
      const width = end - start
      const tz = (end + start) * 0.5
      if (n !== bridge || Math.abs(tz - 14) > 9) {
        palazzo(block, ornament, r, edge + promenade + 0.06 + 2.13 * r() ** 3, tz, width - 0.046)
        if (i % 2 === 0) {
          const berth = r() > 0.62 ? 0 : pick(r, [0x386268, 0x994536, 0x4a525a])
          const x = edge - 1.31 - r() * 2.02
          for (const k of sides) bricola(block, x, tz + k * 2.699, berth ? 3.736 : 1.956, berth)
          if (!berth) {
            block.box(wood, [x + 1.24, 0.568, tz], [2.66, 0.31, 5.343])
            for (let j = 0; j < 16; j++)
              ornament.box(0x927359, [x + 1.24, 0.743, tz - 2.61 + j * 0.334], [2.66, 0.052, 0.311])
          }
        }
      }

      yield
      start = end
    }
    masonry(block, face, 'plaster')

    yield
    const trim = masonry(ornament, face)
    if (trim) trim.userData.range = 116
  }
}

/** Segmental stone vault. A single 28 m opening, two shop galleries, an
 * open central portico and a balustraded footway on both outer edges. */
function rialto(root: Group) {
  const m = new Model(),
    fine = new Model()
  const { rise, span, width } = RIALTO,
    a = span / 2,
    w = width / 2
  const radius = (a * a + rise * rise) / (2 * rise)
  const underside = (x: number) => Math.sqrt(radius * radius - x * x) + rise - radius
  const top = (x: number) => 9.54 - Math.max(0, Math.abs(x) - 2.65) * 0.334
  const count = 52
  for (let i = 0; i < count; i++) {
    const x0 = span * (i / count - 0.5),
      x1 = x0 + span / count
    const below = underside(x0),
      next = underside(x1)
    m.quad(i % 3 ? 0x887e6c : 0x897e6e, [x0, below, -w], [x0, below, w], [x1, next, w], [x1, next, -w])
    m.quad(stone, [x0, top(x0), -w], [x0, top(x0), w], [x1, top(x1), w], [x1, top(x1), -w])
    for (const s of sides) {
      const z = s * w
      m.quad(pietra, [x0, below, z], [x1, next, z], [x1, top(x1), z], [x0, top(x0), z])
      for (const k of [0, 0.836]) {
        const p = (x: number, h: number): Vec => [
          x + (x / radius) * (k + h),
          underside(x) + (k + h) * Math.sqrt(1 - (x / radius) ** 2),
          z + s * 0.152,
        ]
        m.quad(0xe6dfd1, p(x0, 0), p(x1, 0), p(x1, 0.149), p(x0, 0.149))
        if (k === 0) m.quad(0x9d9589, p(x0, 0), p(x0 + 0.045, 0), p(x0 + 0.045, 0.91), p(x0, 0.91))
      }
    }
  }
  for (const s of sides) {
    m.box(stone, [s * 19, 0.461, 0], [10, 2.12, width])
    m.box(wet, [s * 19, 0.091, 0], [10.4, 0.768, width + 0.618])
    m.box(pietra, [s * 19, 0.873, 0], [10.239, 0.45, width + 0.512])
    m.quad(stone, [s * 14, top(14), -w], [s * 14, top(14), w], [s * 24, top(24), w], [s * 24, top(24), -w])
    for (let j = 0; j < 36; j++) {
      const x = 2.76 + j * 0.578
      fine.box(pietra, [s * x, top(x) + 0.057, 0], [0.59, 0.183, width])
    }
    for (const k of sides) {
      const z = k * w
      m.quad(pietra, [s * 14, 0, z], [s * 24, 0, z], [s * 24, top(24), z], [s * 14, top(14), z])
      for (let i = 0; i < 10; i++) {
        const x = (14.14 + i * 1.02) * s
        fine.box(0xcac0ae, [x, top(x) / 2, z + k * 0.053], [0.058, top(x), 0.136])
      }
      for (const y of [0.053, 1.226]) {
        m.box(pietra, [s * 13.3, top(13.3) + y, z], [22.59, 0.195, 0.499], [0, 0, -s * 0.322])
        m.box(stone, [s * 13.3, top(13.3) + y - 0.128, z], [22.57, 0.087, 0.34], [0, 0, -s * 0.322])
      }
      for (let j = 0; j < 55; j++) {
        const x = 2.816 + 0.386 * j,
          y = top(x)
        if (j % 9 === 0) fine.box(pietra, [s * x, y + 0.63, z], [0.472, 1.38, 0.494])
        else {
          fine.cylinder(pietra, [s * x, y + 0.554, z], 0.133, 0.089, 0.88, undefined, 6)
          fine.cylinder(stone, [s * x, y + 0.949, z], 0.067, 0.129, 0.348, undefined, 6)
        }
      }
      // Each uphill shop has a short pitched roof and stone framed aperture.
      for (let j = 0; j < 6; j++) {
        const x = (4.26 + j * 3.32) * s,
          y = top(x),
          face = k * 8.143
        m.box(0xd0c6af, [x, y + 1.89, k * 5.594], [3.378, 5.264, 5.12])
        m.box(stone, [x, y + 2.32, face], [1.709, 2.265, 0.169])
        m.box(0x54483f, [x, y + 2.327, face + k * 0.093], [1.367, 1.927, 0.064])
        m.box(0x8b735b, [x - 0.34, y + 2.336, face + k * 0.14], [0.61, 1.873, 0.08])
        m.box(pietra, [x, y + 3.461, face], [2.021, 0.221, 0.399])
        m.box(pietra, [x, y + 1.194, face], [1.812, 0.191, 0.429])
        for (const l of sides) {
          m.box(stone, [x + l * 1.473, y + 2.09, face], [0.23, 4.683, 0.248])
          m.box(0xa66746, [x, y + 4.928, k * 5.628 + l * 1.416], [3.505, 0.227, 3.192], [-l * 0.351, 0, 0])
        }
      }
    }
  }
  // The arched opening is clear all the way through both elevated pavilions.
  for (const s of sides) {
    const z = s * 5.64
    for (const k of sides) {
      m.box(pietra, [k * 2.452, 12.345, z], [1.31, 5.78, 5.24])
      m.box(stone, [k * 2.453, 14.93, z], [1.553, 0.37, 5.487])
      m.box(pietra, [k * 1.763, 16.182, z], [3.922, 0.39, 5.984], [0, 0, -k * 0.417])
      m.box(0x91563e, [k * 1.813, 16.423, z], [3.911, 0.143, 5.701], [0, 0, -k * 0.417])
      for (const dz of sides) {
        m.cylinder(pietra, [k * 2.492, 12.16, z + dz * 2.694], 0.31, 0.298, 4.936, undefined, 12)
        m.orb(stone, [k * 2.402, 15.64, z + dz * 2.839], [0.379, 0.399, 0.19])
      }
    }
    for (let j = 0; j < 22; j++) {
      const arc = (a: number, dz: number, u: number): Vec => [
        1.851 * cos(a),
        13.44 + 1.787 * sin(a) + u * (2.386 - 1.061 * sin(a)),
        z + dz * 2.6,
      ]
      const a = (j * PI) / 22,
        b = ((j + 1) * PI) / 22
      for (const k of sides) m.quad(pietra, arc(a, k, 0), arc(b, k, 0), arc(b, k, 1), arc(a, k, 1))
      m.quad(0x958c7c, arc(a, -1, 0), arc(b, -1, 0), arc(b, 1, 0), arc(a, 1, 0))
    }
    m.box(pietra, [0, 15.573, z], [6.583, 0.599, 5.29])
    m.box(pietra, [0, 10.727, w * s], [5.63, 0.24, 0.466])
    for (let i = -7; i <= 7; i++)
      fine.cylinder(pietra, [i * 0.361, 10.178, w * s], 0.141, 0.091, 1.188, undefined, 7)
    m.box(stone, [0, 8.671, s * (w + 0.118)], [1.169, 1.534, 0.52])
    m.orb(0xe3d7c4, [0, 8.703, s * (w + 0.439)], [0.419, 0.611, 0.142])
  }
  masonry(m, root, 'ashlar')
  masonry(fine, root)
}
function campanile(m: Model, x: number, z: number) {
  const h = 34.21
  m.box(0xac765d, [x, h / 2, z], [6.79, h, 6.742])
  for (const s of sides) {
    for (const k of sides) m.box(0xc99779, [x + 3.216 * s, h * 0.54, z + 3.212 * k], [0.61, h - 0.42, 0.648])
    for (let i = 1; i <= 8; i++) {
      m.box(0x5b4738, [x + s * 0.89, 3.86 * i, z + 3.398], [0.438, 0.89, 0.098])
    }
  }
  for (const y of [h, h + 6.43, h + 7.26]) m.box(pietra, [x, y, z], [8.036, 0.488, 8.03])
  for (let i = -1; i <= 1; i++) {
    m.box(0x514436, [x + 2.169 * i, h + 2.79, z], [1.872, 5.42, 5.827])
    for (const s of sides)
      m.cylinder(pietra, [x + 2.149 * i, h + 3.063, z + s * 3.24], 0.348, 0.352, 6.336, undefined, 9)
  }
  m.cylinder(0x476f65, [x, h + 12.38, z], 0.096, 5.346, 10.32, [0, PI * 0.25, 0], 4)
  m.cylinder(0x9b7a4e, [x, h + 18.173, z], 0.068, 0.073, 2.758)
  m.orb(0x977042, [x, h + 18.951, z], [0.291, 0.423, 0.29])
}
export function* rialtoQuarter(region: Region) {
  const end = lengthOf('venice')
  rialto(group(region.root, [0, 0, -RIALTO.at], [0, 0.093, 0]))

  yield
  const church = new Model()
  campanile(church, -39, -238)
  campanile(church, 36, -692)
  const r = randomStream(180)
  // A second bend and the campi across the arm of the lagoon. Low-detail
  // return facades close the vanishing point, far beyond the driving line.
  for (let j = 0; j < 26; j++) {
    const x = (j - 12) * 13.97,
      z = -207 - end + Math.sin(j * 0.379) * 61 + 31 * r()
    const floors = 3 + Math.floor(r() * 3),
      h = floors * 3.58
    const w = 12.4 + r() * 2.1
    church.box(pick(r, plaster), [x, h * 0.5, z], [w, h, 14.3])
    church.box(pick(r, roofs), [x, h + 0.61, z], [w + 0.87, 0.19, 15.2], [0.13, 0, 0])
    for (let f = 0; f < floors; f++)
      for (let i = 0; i < 5; i++)
        church.box(glass, [x + (i - 2) * 2.81, f * 3.58 + 1.88, z + 7.26], [1.67, 2.17, 0.18])
    if (j % 4 === 0) church.box(wood, [x - 2, h + 1.35, z], [0.64, 3, 0.72])
  }
  for (const side of sides) {
    church.box(0x756855, [side * 27, 0.67, -64 - end], [11, 1.49, 128])
    for (let j = 0; j < 6; j++) {
      yield
      const g = group(region.root, [0, 0, -10 - end - 19.5 * j])
      g.scale.x = side
      const facade = new Model(),
        trim = new Model()
      palazzo(facade, trim, r, 25.5 + r() * 4, 0, 19)
      masonry(facade, g, 'plaster')
    }
  }
  masonry(church, region.root)
  for (const [x, z] of [
    [-14.32, -122],
    [14.71, -170],
    [14.58, -190],
    [-14.79, -349],
    [13.862, -444],
    [-14.56, -521],
    [14.83, -737],
    [-14.37, -806],
    [-14.71, -823],
    [14.47, -968],
  ]) {
    yield
    const g = group(region.root, [x, 0, z], [0, z % 2 ? 0.18 : -0.093, 0])
    const shell = new Model()
    gondola(shell, true, Math.abs(z) % 3)
    shell.mesh(g, 'paint')
    region.motion.push((t) => {
      g.position.y = 0.036 * sin(t * 1.781 + z)
      g.rotation.z = 0.026 * sin(t + z) + 0.031 * cos(t * 0.617)
    })
  }
}
