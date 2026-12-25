import { flank, PODS, sounding } from './sounding'
import { Group } from 'three'
import { randomStream, smooth, mix } from '../game/math'
import { Model, PI, TAU, group, type Vec } from './geometry'
import { Drift } from './drift'
import { basalt, outcrop, sprayLine, talus } from './rock'
import { mineral, pick } from './site'
import { finishModel } from './materials'
import type { Region } from './region'

const { sin, cos } = Math
// Stations from the jaw to the fluke stock. Lengths and lever arms are metres.
const sections = [
  [-6.71, 0.15, 0.13, -0.12],
  [-6.04, 0.67, 0.41, -0.11],
  [-5.19, 1.015, 0.755, -0.118],
  [-3.62, 1.242, 1.137, -0.104],
  [-2.78, 1.335, 1.373, -0.017],
  [-1.46, 1.339, 1.412, 0.047],
  [0, 1.261, 1.288, 0.101],
  [1.87, 0.966, 1.179, 0.075],
  [3.43, 0.724, 0.808, -0.01],
  [4.26, 0.538, 0.656, -0.073],
  [5.41, 0.372, 0.481, -0.202],
  [6.26, 0.271, 0.322, -0.257],
  [6.82, 0.188, 0.129, -0.243],
]
function bodySurface(u: number, angle: number): Vec {
  const index = u * (sections.length - 1),
    i = Math.min(sections.length - 2, Math.floor(index))
  const station = (k: number) => mix(sections[i][k], sections[i + 1][k], index - i)
  const z = station(0),
    r = station(1),
    h = station(2)
  const crest = Math.exp(-((z - 2.61) ** 2) * 2.4) * Math.max(0.0, cos(angle)) ** 7
  return [r * sin(angle), station(3) + h * cos(angle) + 0.172 * crest, z + 0.134 * crest]
}
function humpback() {
  const top = 0x343c42,
    slate = 0x454c50,
    chin = 0x8a9290
  const body = new Group(),
    m = new Model(),
    tail = new Model(),
    rand = randomStream(878)
  const flukes = group(body, [0, -0.233, 6.192])
  m.surface(top, 42, 34, (u, v) => bodySurface(u, (v - 0.5) * 4.2))
  m.surface(chin, 34, 20, (u, v) => bodySurface(u, 2.1 + v * (TAU - 4.2)))
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 15; i++) {
      const point = bodySurface(0.023 + i * 0.017, sign * (0.24 + 0.14 * rand() + i * 0.07))
      m.orb(slate, point, [0.068, 0.049, 0.058], undefined, 7)
    }
    for (let i = 0; i < 9; i++) {
      const angle = PI + sign * (0.044 + 0.1 * i)
      const points = Array.from({ length: 9 }, (_, i) => bodySurface(0.04 + 0.053 * i, angle))
      m.hose(0x777e7c, points, 0.017, 12)
    }
    const p = bodySurface(0.261, sign * 1.68)
    m.orb(0x17191b, p, [0.071, 0.074, 0.101])
    // Long swept pectoral flippers with scalloped leading edges.
    m.surface(0x929795, 30, 12, (u, v) => {
      const chord = 0.523 * (1 - u ** 1.37) + 0.066 * sin(51 * u) * sin(PI * u)
      return [
        sign * (1.019 + u * 3.36),
        -0.38 - 0.72 * sin(u * 2.51) + 0.153 * (1 - u) * sin(TAU * v),
        -1.84 + u * (1.29 + 0.84 * u) + cos(TAU * v) * chord,
      ]
    })
    // The two lobes have a deep V-shaped notch at their trailing edge.
    const section = (u: number, a: number, margin = 0): Vec => {
      const span = 0.041 + 2.146 * u
      const chord = 0.847 * (1 - u ** 2.84) * (0.59 + 0.43 * smooth(u * 6))
      const serrations = 0.041 * sin(u * 86) * Math.max(0, cos(a)) + 0.011 * sin(146 * u)
      const width = sin(a) * (0.174 * (1 - u) + margin)
      return [
        sign * span,
        width + 0.335 * u * u - 0.11 * sin(PI * u),
        0.459 + u * u * 0.683 + chord * cos(a) + serrations,
      ]
    }
    tail.surface(top, 61, 19, (u, v) => section(u, v * TAU))
    // Mottled ventral patches stop short of the serrated trailing edge.
    tail.surface(sign > 0 ? 0x9da39d : 0xb4b6a8, 45, 7, (u, v) => {
      const x = 0.077 + 0.823 * u
      const span = 0.784 * sin(PI * u) ** 0.73 * (1 + 0.249 * cos(47 * u + sign) + 0.14 * sin(129 * u))
      return section(x, -1.48 + (v * 2 - 1) * span + 0.16 * cos(u * 14), 0.0042)
    })
    for (let j = 0; j < 52; j++) {
      const u = 0.143 + rand() * 0.62
      const d = 0.009 + 0.042 * rand()
      tail.orb(
        j % 2 ? 0x364242 : 0x5d6263,
        section(u, -1.51 + (rand() - 0.5) * 0.989, 0.0046),
        [d, d * 0.606, d * 1.12],
        [0, u, 0],
        5,
      )
    }
  }
  m.surface(top, 15, 16, (u, v) => [
    0.19 * (1 - v) * sin(u * TAU),
    1.037 + 0.565 * v,
    2.74 + 0.54 * v + (0.78 - 0.68 * v) * cos(TAU * u),
  ])
  finishModel(m, body, 'hull')?.layers.enable(4)
  finishModel(tail, flukes, 'hull')?.layers.enable(4)
  return { mammal: body, flukes }
}

function dive(region: Region, side: number, at: number) {
  const pod = group(region.root, [side * 15.74, 0, -at], [0, -side * 0.269, 0])
  const { mammal, flukes } = humpback()
  pod.add(mammal)
  const r = randomStream(at),
    breath = new Drift(r),
    splash = new Drift(r)
  for (let i = 0; i < 32; i++) {
    const size = 0.61 + r() * 0.5
    breath.puff(
      [0.12 * r(), 1.18, -2.63],
      [0.72 + (r() - 0.5) * 1.2, 3.68 + r() * 1.69, (r() - 0.5) * 1.51],
      [size, size * 1.62],
      1.42 + r() * 0.6,
      2.86,
      0xdce1de,
      0.148,
    )
  }
  const fog = breath.build(mammal)!
  sprayLine(splash, r, 0, 2.1, 9, 1.13, 9)
  const spray = splash.build(pod)!
  region.motion.push((t, advance) => {
    const distance = at - advance
    pod.visible = distance < 418 && distance > -23
    if (!pod.visible) return
    const { x, z, pitch, depth, breath } = sounding(distance)
    pod.position.x = side * x
    mammal.position.y = -0.91 + 0.14 * sin(t * 1.23) - 0.23 * pitch - 6.84 * depth
    mammal.rotation.x = 0.022 - 1.104 * pitch + 0.034 * sin(t * 0.86)
    mammal.rotation.z = side * 0.129 + 0.066 * cos(t * 0.45)
    mammal.position.z = z
    flukes.rotation.x = -0.246 * pitch + 0.259 * sin(1.83 * t + 1.26)
    flukes.rotation.z = 0.144 * cos(1.04 * t)
    flukes.rotation.y = 0.127 * sin(0.752 * t + 2.39)
    spray.position.z = mammal.position.z + 1.83 * pitch
    spray.visible = depth < 0.89
    spray.scale.y = 1 + 1.2 * pitch
    fog.visible = breath > 0.01
    fog.scale.setScalar(Math.max(0.02, breath))
  })
}

/** Gliding shearwaters. Wing tips rotate around the shoulder, never the body. */
export function seabirds(region: Region, seed: number, x: number, z: number, h: number, count: number) {
  const r = randomStream(seed)
  const m = new Model(),
    wing = new Model(),
    plumage = 0x4b4b45
  m.orb(0xa8a69a, [0, 0, 0], [0.057, 0.058, 0.188], undefined, 8)
  m.orb(plumage, [0, 0.012, -0.14], [0.046, 0.046, 0.071], undefined, 7)
  m.rod(0x4e4030, [0, 0.014, -0.198], [0, 0.016, -0.251], 0.018, 0.004, 5)
  wing.quad(plumage, [0, 0, -0.056], [0.29, 0.055, -0.082], [0.29, 0.043, 0.061], [0, 0, 0.095])
  wing.quad(0x343331, [0.29, 0.055, -0.082], [0.594, 0.003, 0.16], [0.53, 0.008, 0.18], [0.29, 0.043, 0.061])
  const flock = group(region.root, [x, h, z])
  for (let i = 0; i < count; i++) {
    const body = group(flock, [(r() - 0.5) * 30, r() * 12, (r() - 0.5) * 20])
    const l = group(body),
      q = group(body)
    l.rotation.y = PI
    l.scale.z = -1
    m.mesh(body)
    wing.mesh(l)
    wing.mesh(q)
    const phase = TAU * r(),
      start = body.position.clone()
    region.motion.push((t) => {
      const turn = 0.115 * t + phase
      body.position.set(
        start.x + sin(turn) * 39,
        start.y + 1.887 * sin(t * 0.49 + phase),
        start.z + cos(turn) * 48,
      )
      body.rotation.y = turn - PI / 2
      body.rotation.z = 0.19 + 0.126 * sin(turn * 3)
      l.rotation.z = q.rotation.z = 0.061 + 0.387 * cos(t * 9.54 + phase) * smooth(2 * sin(t * 1.32 + phase))
    })
  }
}

/**
 * Sumisu-jima. A 136 m remnant of the ridge on the south lip of the
 * caldera. Shape the long axis in longitudinal sections: a sheer upper
 * wall, offset ridgeline, two saddles and a wave-cut toe. The silhouette
 * below is an interpretation of the JMA/JCG view, not a surveyed mesh.
 */
export function stackPoint(u: number, v: number): Vec {
  const a = TAU * u
  const t = sin(a),
    s = cos(a)
  const cap = Math.max(0, (v - 0.915) / 0.085)
  const ridge = 1 - 0.18 * smooth((v - 0.34) / 0.46) - 0.82 * cap * cap
  const toe = 0.58 * (1 - smooth(v * 5))
  const joint = sin(a * 17 + v * 1.93) * 3.2 + sin(a * 31 - v * 2.11) * 1.68 + sin(a * 47 + v * 4.62) * 0.74
  const slab = sin(a * 5 + v * 0.83) * 7.62 + sin(a * 9 - v * 0.79) * 2.91
  const shelf = cos(v * 39 + t * 2.4) * 0.69 + sin(v * 69 + a * 2) * 0.48
  const width = 33.1 + 6.81 * sin(3.16 * t) + slab + joint + shelf
  const radius = ridge * (1 + 0.48 * toe - 0.13 * smooth(v / 0.22))
  const x = width * s * radius - v * 10.7 - 2.4 * ridge * sin(t * 6.82) + 1.36 * sin(v * 51.4) * ridge
  const z = (96 + slab + 1.13 * joint) * radius * t - 14 * v
  const horn =
    1 -
    0.21 * smooth((t + 0.88) / 1.82) -
    0.126 * smooth((t - 0.24) * 3.5) -
    0.123 * smooth((s - 0.54) * 3.59)
  const saddle = 0.14 * Math.exp(-((t - 0.335) ** 2) * 108) + 0.121 * Math.exp(-((t + 0.249) ** 2) * 83)
  const brow = 0.021 * cos(a * 21 + v) + 0.035 * sin(8 * a) - 0.05 * Math.abs(sin(a * 4 + v * 3.17))
  const top = Math.min(1, horn - saddle + brow + 0.053)
  const high = 1 - (1 - top) * (1 - cap)
  const summit = 136 * high - (1 - cap) * (1.36 * cos(17 * a - 1.64 * v) + 1.15 * sin(a * 37))
  const height = Math.min(136, v * summit - 4.8 * (1 - v))
  return [x, height, z]
}

/** A steep, wave-eroded 136 m volcanic remnant based on Sumisu-jima. */
function* remnant(region: Region, x: number, z: number, seed: number) {
  const r = randomStream(seed),
    m = new Model(),
    spume = new Drift(r)
  m.surface(0x53483f, 127, 53, (u, v) => {
    const [a, y, c] = stackPoint(u, v)
    return [x + a, y, z + c]
  })
  yield
  // The oblique east face is less regular than the summit. Broken dykes
  // extend into the surf as a chain of teeth at the foot of the stack.
  for (let i = 0; i < 19; i++) {
    if (i === 9) yield
    const at = (i - 9) * 10.98
    const foot = 1 - Math.abs(at / 137)
    const h = (0.24 + r() * 0.58) * foot * 126
    const px = (17 + 24 * r()) * Math.sqrt(foot)
    outcrop(
      m,
      r,
      [x + px, -1.6, z + at],
      [8 + r() * 9, h, 15 + r() * 11],
      pick(r, basalt),
      0.176 + r() * 0.486,
      0.174,
    )
  }
  yield
  talus(m, r, x + 54, z, 19, 224, basalt, 186, 7.2)
  sprayLine(spume, r, x + 61, z, 229, 11.63, 31)
  mineral(m, region.root)
  spume.build(region.root)
}
export function* openPacific(region: Region) {
  yield* remnant(region, -103, -734, 82713)
  yield
  // The next survivor of the same ridge stands beyond the end of the waterway.
  yield* remnant(region, 137, -1652, 4177)
  for (const [i, at] of PODS.entries()) {
    yield
    dive(region, flank(i), at)
  }
  yield
  seabirds(region, 321, -15, -344, 5.19, 7)
  seabirds(region, 977, 12, -1130, 6.4, 6)
}
