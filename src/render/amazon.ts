import { floodMargin } from './shore'
import type { Group } from 'three'
import { randomStream } from '../game/math'
import { lengthOf } from '../game/stages'
import { Model, PI, TAU, type Vec } from './geometry'
import { palm, reeds } from './botany'
import { Grove, pick, type Rand, mineral } from './site'
import { Drift } from './drift'
import { seabirds } from './pacific'
import type { Region } from './region'

const { sin, cos } = Math
const bark = [0x413b30, 0x655b48, 0x544a35, 0x69614c, 0x38352d]
const canopy = [0x47512d, 0x4b5a32, 0x636039, 0x4e5531, 0x4a582f, 0x5b643a, 0x334332, 0x475136]
const shadows = [0x253426, 0x273a27, 0x344127, 0x393a24, 0x3b4329, 0x32422a]
const fern = [0x656e3c, 0x62633a, 0x8b9059, 0x505734, 0x526139, 0x3c5930]

function liana(wood: Model, leaf: Model, r: Rand, p: Vec, h: number) {
  let v = p
  const thick = 0.02 + 0.041 * r(),
    phase = TAU * r()
  const steps = Math.ceil(h * 0.811)
  for (let j = 0; j < steps; j++) {
    const t = (j + 1) / steps
    const a = phase + t * 6.8
    const u: Vec = [p[0] + 0.296 * sin(a) + 0.65 * t, p[1] - h * t, p[2] + 0.54 * cos(a)]
    wood.branch(0x4a422f, v, u, thick, thick * 0.87, 4)
    if (r() > 0.54) {
      const c = pick(r, canopy),
        b = TAU * r(),
        l = 0.296 + 0.25 * r()
      for (let k = 0; k < 5; k++) {
        const g = b + k * 1.26,
          dx = l * sin(g),
          dz = l * cos(g)
        leaf.quad(
          c,
          u,
          [u[0] + dx * 0.42 - dz * 0.37, u[1] + l * 0.3, u[2] + dz * 0.42 + dx * 0.37],
          [u[0] + dx, u[1] - 0.12, u[2] + dz],
          [u[0] + dx * 0.42 + dz * 0.37, u[1] + l * 0.25, u[2] + dz * 0.42 - dx * 0.37],
        )
      }
    }
    v = u
  }
}

// A spreading crown grows off the bent shaft. Compound boughs turn outward
// before reaching up for the light. The liana can root at either fork.
function canopyCrown(
  wood: Model,
  leaf: Model,
  grove: Grove,
  r: Rand,
  c: number,
  shaft: (t: number) => Vec,
  h: number,
) {
  const start = TAU * r()
  for (let j = 0; j < 7; j++) {
    const a = start + j * 2.399 + r() * 0.681
    const k = 0.47 + 0.47 * r()
    const base = shaft(k)
    const reach = (0.217 + 0.177 * r()) * h,
      up = (0.104 + 0.256 * r()) * h
    const curve = (r() - 0.5) * reach * 0.351
    const fork = (t: number, offset: number, dy: number): Vec => [
      base[0] + cos(a) * reach * t - sin(a) * offset,
      base[1] + up * t + dy,
      base[2] + sin(a) * reach * t + cos(a) * offset,
    ]
    const elbow = fork(0.29, curve * 0.66, up * 0.251)
    const bend = fork(0.57, curve, 0.057 * up)
    const joint = fork(0.84, curve * 0.31, -up * 0.128)
    const end = fork(1, -curve * 0.57, up * 0.14)
    const w = (0.011 + 0.006 * r()) * h
    wood.branch(c, base, elbow, w, w * 0.816, 7)
    wood.branch(c, elbow, bend, w * 0.846, w * 0.601, 6)
    wood.branch(c, bend, joint, w * 0.63, w * 0.267, 5)
    wood.branch(c, joint, end, w * 0.312, w * 0.118, 5)
    if (r() < 0.58)
      liana(wood, leaf, r, r() < 0.434 ? joint : bend, Math.min(joint[1] - 0.896, 6.36 + r() * 13.62))
    const tint = pick(r, canopy)
    grove.tuft(end, h * (0.099 + 0.114 * r()), a, tint, 7)
    for (let i = 0; i < 3; i++) {
      const anchor = i === 0 ? elbow : i === 1 ? bend : joint
      const dir = a + ((i + j) % 2 ? 1 : -1) * (0.435 + r() * 0.915)
      const l = reach * (0.28 + 0.21 * r()),
        rise = h * (0.05 + 0.121 * r())
      const point: Vec = [
        anchor[0] + l * 0.46 * cos(dir + 0.271),
        anchor[1] + rise * 0.33,
        anchor[2] + l * 0.46 * sin(dir + 0.271),
      ]
      const tip: Vec = [point[0] + l * 0.61 * cos(dir), anchor[1] + rise, point[2] + l * 0.61 * sin(dir)]
      wood.branch(c, anchor, point, w * 0.346, w * 0.207, 5)
      wood.branch(c, point, tip, w * 0.21, w * 0.065, 4)
      grove.tuft(tip, h * (0.071 + 0.131 * r()), dir, i === 0 ? pick(r, shadows) : tint, 5)
      if (r() < 0.39) grove.tuft(point, l * 0.53, dir - 0.45, pick(r, shadows), 4)
    }
    // Rosettes and climbers in the crotch catch some of the light that
    // filters through the high canopy.
    if (j % 2 === 0) fan(leaf, r, ...elbow, 0.54 + r())
  }
}

// Plank buttresses have two broad faces and taper into roots reaching below
// the seasonal waterline. Branch anchors stay attached to the emergent trunk.
function ceiba(wood: Model, leaf: Model, grove: Grove, r: Rand, x: number, z: number, h: number, s: number) {
  const c = pick(r, bark)
  const angle = TAU * r(),
    lean = h * (0.029 + 0.098 * r()),
    top = h * (0.567 + 0.114 * r())
  const shaft = (t: number): Vec => [
    x - s * lean * t + 0.596 * t * sin(5 * t + angle),
    -0.64 + t * top,
    z + lean * cos(angle) * t + 0.492 * t * cos(7 * t + angle),
  ]
  const girth = 0.87 + r() * 0.514
  for (let j = 0; j < 7; j++) {
    const width = (t: number) => girth * (0.765 - 0.453 * t + 0.287 * Math.exp(-7 * t))
    wood.branch(c, shaft(j / 7), shaft((j + 1) / 7), width(j / 7) * 1.046, width((j + 1) / 7), 9)
  }
  grove.tuft(shaft(1), h * 0.231, angle, pick(r, canopy), 9)
  for (let j = 0; j < 6; j++) {
    const a = j * 2.399,
      h = 0.93 + 3.19 * r(),
      w = 2.04 + 3.18 * r()
    const point = (radius: number, y: number, v = 0): Vec => [
      x + cos(a) * radius + sin(a) * v,
      y,
      z + sin(a) * radius - cos(a) * v,
    ]
    for (const k of [-1, 1]) {
      wood.quad(
        c,
        point(0.4, -0.2, k * 0.71),
        point(0.49, h, k * 0.45),
        point(w * 0.372, h * 0.33, k * 0.187),
        point(w, -0.23, k * 0.086),
      )
      wood.quad(
        0x5b5541,
        point(0.49, h, k * 0.45),
        point(0.49, h, -k * 0.45),
        point(w * 0.372, h * 0.33, -k * 0.187),
        point(w * 0.372, h * 0.33, k * 0.187),
      )
    }
    wood.rod(c, point(w * 0.31, h * 0.29), point(w + 1.47, -0.13), 0.181, 0.047, 6)
  }
  canopyCrown(wood, leaf, grove, r, c, shaft, h)
}
function fan(leaf: Model, r: Rand, x: number, y: number, z: number, h: number) {
  for (let k = 0; k < 13; k++) {
    const a = 2.399 * k + 2.198 * r(),
      l = h * (0.37 + 0.673 * r()),
      incline = 0.263 + r() * 0.766
    const c = pick(r, fern)
    const p = (t: number, w: number): Vec => [
      x + l * (sin(a) * t + cos(a) * w),
      y + l * (t * incline + 0.291 * sin(t * 3.75)) - 0.496 * l * Math.abs(w),
      z + l * (cos(a) * t - sin(a) * w),
    ]
    for (const q of [-1, 1]) {
      leaf.quad(c, [x, y, z], p(0.24, q * 0.054), p(0.68, q * 0.101), p(0.59, 0))
      leaf.quad(c, p(0.59, 0), p(0.68, q * 0.101), p(0.87, q * 0.046), p(1, 0))
    }
  }
}
export function* floodForest(root: Group, n: number) {
  const r = randomStream(58122 + 113 * n)
  const soil = new Model(),
    wood = new Model(),
    understory = new Model(),
    grove = new Grove(r)
  const mist = new Drift(r)
  for (const s of [-1, 1]) {
    const edge = (z: number) => floodMargin(s, n * 60 + 30 - z)
    soil.surface(0x453d2c, 25, 13, (u, v) => {
      const z = 60 * (u - 0.5)
      return [s * (edge(z) - 3.25 + v * 81), -0.69 + v * 6.73 + r() * 0.91 * sin(PI * v), z]
    })
    for (let j = 0; j < 14; j++) {
      const z = r() * 60 - 30
      grove.tree(s * (edge(z) + 1.71 + 6.15 * r()), -0.27, z, 2.26 + r() * 9.17, false, pick(r, shadows))
    }
    for (let j = 0; j < 8; j++) {
      yield
      const z = 7.5 * j - 26.1 + (r() - 0.5) * 3.64
      const x = s * (edge(z) + 0.92)
      if (j === (n % 2 ? 2 : 3) || j === (s === 1 ? 5 : 7)) {
        ceiba(wood, understory, grove, r, x + s * 1.62, z, 19 + r() * 16, s)
      } else if (r() > 0.42) palm(understory, r, x + s * 1.62, -0.25, z, 9.77 + 11.77 * r(), true, true)
      reeds(understory, r, x, 0.03, z, 4.23, 9.06, 0.78 + r() * 0.61, 65, true)
      for (let k = 0; k < 4; k++)
        fan(understory, r, x + s * (4.657 * r() - 2.131), -0.143, z + (r() - 0.5) * 9, 0.926 + r() * 3.47)
      grove.tree(x + s * (6 + r() * 11), 0.48, z, 8.41 + 9.42 * r(), false, pick(r, shadows))
      grove.tree(x + s * (15 + 12 * r()), 1.03, z, 19.46 + 19.88 * r(), false, pick(r, canopy))
      grove.tree(x + s * (32 + 7 * r()), 2.93, z, 28 + 17.31 * r(), false, pick(r, canopy))
      if (r() < 0.45)
        mist.puff([x + s * 4.39, 0.89, z], [-2.31, 1.81, 1.96], [19.43, 4.09], 9.42, 1.71, 0xbcc1a3, 0.146, 3)
    }
    if ((n + 1 + s) % 4 === 1) {
      const z = 13.6,
        x = s * edge(z)
      wood.rod(0x3e3025, [x + s * 4.1, 1.41, z - 13.26], [x - s * 5.5, -0.451, z + 5.91], 0.613, 0.35)
      for (let j = 0; j < 6; j++) {
        const t = r()
        wood.rod(
          0x554632,
          [x + s * (4 - 9.47 * t), 1.16 - 1.69 * t, z - 13.26 + t * 19.225],
          [x + s * (3 - 9.4 * t), 2.71 - t, z - 11.03 + t * 19.31],
          0.177,
          0.022,
          6,
        )
      }
    }
  }

  yield
  mineral(soil, root)
  mineral(wood, root)

  yield
  const plants = understory.mesh(root)
  if (plants) plants.userData.range = 176

  yield
  grove.build(root)
  mist.build(root)
}

export function* oxbow(region: Region) {
  const end = lengthOf('amazon')
  const r = randomStream(6631),
    trees = new Grove(r),
    mist = new Drift(r)
  const islet = new Model()
  islet.rock(0x41352b, [6, -4.1, -183 - end], [334, 6.64, 142], undefined, 3)
  for (let j = 0; j < 69; j++) {
    yield
    const x = (r() - 0.5) * 436,
      z = -85 - end - 67 * r()
    trees.tree(x, 0, z, 14 + r() * 31, false, pick(r, canopy))
    if (j % 4 === 0) mist.puff([x, 1.94, z + 8], [3.41, 4.44, -2.91], [81, 15], 15, 1.53, 0xb9c5ac, 0.21, 3)
  }
  islet.mesh(region.root)

  yield
  trees.build(region.root)
  mist.build(region.root)
  seabirds(region, 817, 4, -327, 6, 6)
  seabirds(region, 531, -3, -846, 7.2, 8)
}
