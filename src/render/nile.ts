import { riverbank } from './shore'
import type { Group } from 'three'
import { randomStream } from '../game/math'
import { lengthOf } from '../game/stages'
import { Model, PI, group, type Vec } from './geometry'
import { mineral, masonry, pick, Grove, type Rand } from './site'
import { palm, reeds } from './botany'
import { shipHull } from './marine'
import { limestone, outcrop, talus } from './rock'
import { seabirds } from './pacific'
import type { Region } from './region'

const { sin, cos } = Math
const ochre = 0xbb9263,
  soot = 0x554532,
  reedsGreen = 0x53563a,
  bark = 0x61523c,
  canvas = 0xe7dabe
const sides = [-1, 1]
function village(m: Model, r: Rand, x: number, y: number, z: number) {
  const adobe = pick(r, [0xc59a72, 0xcfbb97, 0xcbb18b, 0xad845c, 0xb5845c])
  const h = r() > 0.73 ? 6.81 : 3.94
  const w = 7.54 + 4.22 * r(),
    d = 9.49
  m.box(adobe, [x, y + h * 0.5, z], [w, h, d])
  m.box(soot, [x, y + h + 0.129, z], [w - 0.34, 0.18, d - 0.31])
  for (const side of sides) {
    m.box(adobe, [x + side * (w / 2 - 0.166), y + h + 0.24, z], [0.36, 0.891, d])
    m.box(adobe, [x, y + h + 0.24, z + side * (d / 2 - 0.137)], [w, 0.891, 0.32])
    for (const j of [-1, 0, 1]) {
      m.box(0x51402e, [x + (side * w) / 2, y + 1.67, z + j * 2.751], [0.058, 0.998, 1.094])
      m.box(0x51402e, [x + j * w * 0.301, y + 1.85, z + (side * d) / 2], [1.112, 1.238, 0.05])
      if (h > 4) m.box(0x51402e, [x + j * w * 0.301, y + 4.89, z + (side * d) / 2], [1.073, 1.63, 0.059])
    }
  }
  for (let i = -4; i <= 4; i++) m.box(soot, [x + (i * w) / 10, y + h - 0.29, z], [0.198, 0.171, d + 0.743])
}

export function* nileTile(root: Group, n: number) {
  const r = randomStream(3582 + n * 579)
  const alluvium = new Model(),
    stone = new Model(),
    trees = new Grove(r),
    plants = new Model()
  for (const side of sides) {
    const bank = (z: number) => side * riverbank(side, n * 60 + 30 - z)
    alluvium.surface(0x907452, 28, 10, (u, v) => {
      const z = 60 * (u - 0.5)
      return [bank(z) + side * (19 * v - 2.8), -0.77 + v * 5.074 + sin(v * PI) * r() * 0.523, z]
    })
    alluvium.surface(ochre, 18, 20, (u, v) => {
      const z = 60 * (u - 0.5),
        s = n * 60 + 30 - z
      return [
        bank(z) + side * (14.8 + 119 * v),
        3.87 + v * 8.7 + sin(v * 5) * v * (1 + 1.66 * cos(0.196 * s)) + 0.93 * r(),
        z,
      ]
    })

    yield
    for (let j = 0; j < 13; j++) {
      const z = ((j + 0.56) * 60) / 13 - 30
      const x = bank(z)
      reeds(plants, r, x + side * 0.93, 0.042, z, 3.063, 5.66, 0.947 + r(), 71, j % 3 === 1)
      if (r() > 0.45) trees.tree(x + side * 4.72, 1, z, 3.4 + 5.77 * r(), false, reedsGreen)
      if (r() > 0.81) talus(alluvium, r, x, z, 2.31, 5.56, limestone, 8, 1.35)
    }

    yield
    for (let i = 0; i < 16; i++) {
      const z = r() * 59 - 29.5
      const offset = 3.7 + 22 * r() ** 1.53
      palm(plants, r, bank(z) + side * offset, Math.min(4.11, 0.259 * offset), z, 7.22 + r() * 11.41, i < 3)
    }

    yield
    for (let j = 0; j < 5; j++) {
      const z = j * 12 - 24
      if ((n + side + 3) % 4 === 0) village(stone, r, bank(z) + side * (30.21 + 3.938 * r()), 4.813, z)
      else
        trees.tree(
          bank(z) + side * (21 + r() * 31),
          4.19,
          z,
          8.6 + 14 * r(),
          false,
          pick(r, [0x4d5031, 0x515635, 0x757349]),
        )
    }
  }

  yield
  plants.mesh(root)

  yield
  trees.build(root)
  mineral(alluvium, root)
  masonry(stone, root, 'plaster')
}

// The exposed core consists of individual courses, with the lower beds
// generally thicker. The exceptional Khufu courses follow the Petrie survey.
// Model the two changes of slope per row to catch the sun on the ledges,
// and share corners all the way round so backlight cannot leak through them.
function* pyramid(
  m: Model,
  r: Rand,
  x: number,
  y: number,
  z: number,
  base: number,
  height: number,
  remaining: number,
  capped = false,
) {
  const khufu = base > 225
  const count = khufu ? 203 : Math.ceil(remaining / 0.695)
  const angle = 0.627,
    ca = cos(angle),
    sa = sin(angle)
  const thickness = Array.from({ length: count }, (_, i) => {
    if (khufu) {
      if (i < 2 || i === 34) return i === 0 ? 1.48 : 1.314
      if (i < 7 || i === 35 || i === 43 || i === 97) return 1.04 + r() * 0.125
    }
    return 0.5 + 0.217 * r() + 0.147 * (1 - i / count) ** 1.62 + 0.083 * Math.exp(-0.28 * (i % 21))
  })
  const scale = remaining / thickness.reduce((a, b) => a + b, 0)
  const light = [0xc09d76, 0xbca078, 0xbe986a, 0xaf906c, 0xc3a67e]
  const dim = [0x87694b, 0x927352, 0x8b7054, 0x936f50, 0x917758]
  const interval = base > 150 ? 4 : base > 100 ? 2 : 1
  const total = 4 * interval
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ]
  const nodes = Array.from({ length: total }, (_, k) => {
    const f = Math.floor(k / interval),
      t = k / interval - f
    const u = corners[f][0] * (1 - t) + corners[f + 1][0] * t
    const v = corners[f][1] * (1 - t) + corners[f + 1][1] * t
    return { a: u * ca - v * sa, b: u * sa + v * ca, t, f }
  })
  function ring(h: number, rise: number, casing: boolean) {
    const width = (1 - h / height) * base * 0.5
    const breadth = width / (base * 0.5)
    return nodes.map(({ a, b, t, f }, k): Vec => {
      const wear = casing ? 0.045 : t === 0 ? 0.42 : 0.17
      const loss = (r() ** 2 + 0.4 * cos(2.8 * f + h * 0.67)) * wear
      const erosion = t === 0 ? 0.28 + 0.44 * cos(0.188 * h + k * 2.73) : 0
      const indent = breadth * 0.86 * sin(PI * t) ** 2 + 0.19 * sin(h * 0.074 + k) + erosion
      const length = width - loss - indent
      return [x + a * length, y + h + rise + (r() - 0.5) * wear * 0.34, z + b * length]
    })
  }
  let h = 0,
    last = ring(h, 0, false)
  for (let i = 0; i < count; i++) {
    if (i % 32 === 0) yield
    const dh = scale * thickness[i]
    const casing = capped && h > remaining * 0.761
    const edge = casing ? last : ring(h + 0.177 * dh, 0.685 * dh, false)
    h += dh
    const upper = ring(h, 0, casing)
    for (let k = 0; k < total; k++) {
      const j = (k + 1) % total
      const { t, f } = nodes[k]
      const exposed = (f & 1) === 0
      // The edge of the remnant outer facing of Khafre is broken and
      // undercut, especially at the corners. Weather the courses below it.
      const face = capped && h > remaining * (0.758 + 0.021 * Math.cos(t * 13 + f * 1.3) + 0.008 * r())
      const stripped = capped && h > remaining * 0.705 && !face
      const shade = face
        ? exposed
          ? 0xe8d4af
          : 0xb09c7b
        : stripped
          ? exposed
            ? 0x93744d
            : 0x73543d
          : pick(r, exposed ? light : dim)
      if (!casing) m.quad(shade, last[k], last[j], edge[j], edge[k])
      m.quad(casing ? shade : exposed ? 0xc9a778 : 0xa18060, edge[k], edge[j], upper[j], upper[k])
    }
    last = upper
  }
  for (let j = 0; j < total; j++) {
    const centre: Vec = [x, y + remaining - 0.094, z]
    m.quad(0xb49165, last[j], last[(j + 1) % total], centre, centre)
  }
}
function felucca(root: Group, s: number) {
  const mast = new Model(),
    sail = new Model()
  shipHull(mast, 10.36, 3.195, 0.869, 0x624433, 0x354440, 0.61, true)
  mast.cylinder(bark, [0, 5.143, -0.717], 0.046, 0.122, 9.437, [0.097, 0, 0], 8)
  for (const q of sides) {
    mast.rod(soot, [q * 1.329, 0.86, 0.894], [0, 9.387, -0.34], 0.018)
    mast.rod(0x405559, [q * 1.26, 0.911, -2.59], [q * 1.253, 0.915, 3.14], 0.113, 0.107)
  }
  const p: Vec = [s * 1.043, 2.01, -4.45],
    q: Vec = [-s * 1.31, 13.47, 1.87],
    a: Vec = [-s * 3.61, 2.86, 4.514]
  mast.rod(bark, p, q, 0.113, 0.058)
  mast.rod(bark, a, p, 0.066)
  mast.rod(soot, [0, 0.94, 4.27], a, 0.019)
  sail.surface(canvas, 24, 22, (u, v) => {
    const b = u * (1 - v),
      f = 1 - b - v
    const wind = 0.945 * sin(f * PI) * sin(u * PI) * (1 - v) + 0.035 * sin(35 * u)
    return [
      p[0] * f + q[0] * v + a[0] * b + s * wind,
      p[1] * f + q[1] * v + a[1] * b,
      p[2] * f + q[2] * v + a[2] * b,
    ]
  })
  for (let j = 0; j < 6; j++) mast.box(bark, [0, 0.994, -2.51 + j * 0.842], [2.45, 0.082, 0.254])
  mast.mesh(root)
  sail.mesh(root)
}

export function* giza(region: Region) {
  const end = lengthOf('nile')
  // The plateau stands beyond the last bend. Its parts keep their mutual distances.
  const on = end - 540
  const r = randomStream(8911),
    g = new Model(),
    beds = new Model(),
    back = new Model()
  // A fictional race along the former Nile branch, looking toward the plateau.
  yield* pyramid(g, r, 117, 28.7, -1115 - on, 230.34, 146.5, 138.5)
  yield* pyramid(g, r, -136, 39.1, -1435 - on, 215, 143.5, 136.4, true)
  yield* pyramid(g, r, -333, 40.83, -1705 - on, 103.4, 65, 61)
  for (let i = 0; i < 3; i++)
    yield* pyramid(g, r, 268 + i * 53, 28.72, -1042 - on - i * 36, 41.92, 26.21, 17.9 + r() * 5)

  yield
  // The river turns behind a sediment bar. Continue both banks all the
  // way to the escarpment, even where the higher-detail bank tiles end.
  beds.terrain(0xaf8b67, 148, 56, 2, (u, v) => {
    const x = (u - 0.5) * 1824,
      d = 752 + 1032 * v
    const rock = sin(0.035 * x + d * 0.019) * 3.88 + cos(0.087 * x + d * 0.083) * 2.83 + sin(0.258 * x) * 0.86
    const mound = Math.max(0, Math.min(1, (d - 749) / 175))
    const slope = mound * mound * (3 - 2 * mound)
    const contour = 2.55 + 25.45 * slope + Math.max(0, Math.min(11.7, (d - 1150) * 0.064))
    return [x, contour + (0.16 + 4 * slope * (1 - slope)) * (rock + 2 * r() - 1), -d - on]
  })
  // Ruined masonry on the dry platform provides a scale cue at the foot.
  for (let j = 0; j < 82; j++) {
    if (j % 16 === 0) yield
    const x = -379 + j * 9.31
    const z = -935 - on - 22 * sin(0.048 * x) - r() * 51
    const w = 4 + r() * 14,
      depth = 6 + r() * 13,
      h = 2.41 + 4.8 * r() ** 2
    const rock = pick(r, [0x9d784e, 0xa58a64, 0xb7976f, 0xc6ab84])
    if (j % 5 !== 0) g.box(rock, [x, 26.22 + h * 0.5, z], [w, h, depth])
    if (r() < 0.67) g.box(rock, [x + 2, 27.89 + h * 0.413, z - 5.34], [w * 0.753, h + 0.843, depth * 0.814])
  }
  // Fractured, shallow terraces of the plateau. Their outline occludes
  // the plane behind individual beds, including in the reflected view.
  for (let j = 0; j < 62; j++) {
    if (j % 6 === 0) yield
    const x = -293 + j * 9.8
    const z = -841 - on - 31 * sin(0.037 * x) + 38 * r()
    const height = 3.63 + 4.2 * r() - (z + on + 800) * 0.187
    const w = 16.94 + 22.48 * r()
    outcrop(
      beds,
      r,
      [x, 2.1, z],
      [w, height, 15.24 + r() * 23],
      pick(r, [0x95734e, 0xac895f, 0xb7a07c, 0x806240]),
      0.29,
      0.12,
    )
  }
  for (const s of sides) {
    yield
    for (let i = 0; i < 17 + on / 48; i++) {
      const z = -89 - i * 48.16,
        x = s * (274 + r() * 65)
      outcrop(beds, r, [x, 2, z], [135, 11 + 31 * r(), 111], pick(r, limestone), 0.61, 0.19)
    }

    yield
    const margin = (d: number) => riverbank(s, d) + 3.7
    beds.terrain(0x917653, 139, 11, 2, (u, v) => {
      const d = 446 + on + 421 * u,
        x = margin(d)
      return [
        s * (x + v * 142),
        -1.41 + 4.76 * (1 - Math.exp(-v * 30)) + 0.53 * sin(d * 0.108) * v + 0.129 * r(),
        -d,
      ]
    })
    yield
    for (let j = 0; j < 42; j++) {
      if (j % 8 === 0) yield
      const d = 517 + on + j * 5.747
      const x = s * (margin(d) + 9.87 + 23.48 * r())
      palm(back, r, x, 1.64, -d, 5.1 + 9.38 * r())
      if (j % 3 === 0) village(back, r, x + s * 22, 2.88, -d)
    }
  }

  yield
  const delta = new Grove(r)
  const sandbar = (x: number) => -715 - on - 27 * sin(x * 0.032) - 12 * cos(x * 0.078)
  beds.terrain(0x766545, 142, 11, 2, (u, v) => {
    const x = -364 + 718 * u
    return [x, -1.44 + 4.18 * (1 - Math.exp(-v * 19)) + 0.216 * r(), sandbar(x) - 146 * v]
  })
  for (let i = 0; i < 126; i++) {
    if (i % 7 === 0) yield
    const x = -343 + i * 5.433,
      z = sandbar(x)
    const offset = 13.41 + r() * 34
    if (i % 3 === 1) village(back, r, x, 2.23, z - offset - 15)
    if (i % 4 === 2 || sin(x * 0.062) > 0.5) palm(back, r, x, 1.42, z - offset, 6 + r() * 12.31)
    if (i % 2 === 0)
      delta.tree(
        x,
        1.41,
        z - offset * 0.432,
        5.45 + 8.33 * r(),
        false,
        pick(r, [0x4f5234, 0x4b4d3a, 0x69613c]),
      )
  }
  yield
  delta.build(region.root)
  yield
  mineral(beds, region.root)

  yield
  masonry(g, region.root, 'limestone')
  back.mesh(region.root)
  for (const [x, z, angle] of [
    [-22, -174, -0.64],
    [26, -309, 0.53],
    [-26, -454, -0.449],
    [34, -469, 0.61],
    [-31, -628, 0.52],
    [27, -741, -0.57],
    [-24, -889, -0.48],
    [33, -1007, 0.55],
  ]) {
    const s = Math.sign(x)

    yield
    const boat = group(region.root, [x, 0, z], [0, angle, 0])
    felucca(boat, s)
    region.motion.push((t) => {
      boat.position.z = z - 8.41 * sin(t * 0.139 + x)
      boat.position.y = 0.071 * sin(t * 1.542 + z)
      boat.rotation.z = -s * 0.097 + 0.032 * sin(t + 0.54 * z)
    })
  }
  seabirds(region, 707, 0, -511, 11.3, 5)
  seabirds(region, 239, 6, -902, 9.7, 6)
}
