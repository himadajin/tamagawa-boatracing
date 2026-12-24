import * as T from 'three'
import { clamp, mix } from '../game/math'
import { tier } from '../game/economy'
import type { Levels } from '../game/balance'
import { Model, PI, TAU, group, panel, sign, surface, type Vec } from './geometry'
import { finishModel, applyDecals } from './materials'
import { buildDriver, rivalDriver, SUITS, raceNumber } from './driver'
import { controls } from './controls'
import { engine, clampBracket, rivalDrive } from './engine'
export { SUITS }

const ivory = 0xedece5,
  graphite = 0x242c32,
  black = 0x121719,
  trim = 0x9e8353,
  silver = 0xb9bcb8
const sides = [-1, 1]
const bow = -1.745,
  stern = 1.15
function beam(z: number) {
  const u = clamp((-z - 0.14) / 1.605)
  return 0.668 * (1 - 0.969 * u ** 1.56) * (1 - 0.097 * clamp((z - 0.26) / 0.89))
}
const deck = (z: number) => 0.284 + 0.122 * clamp((-z - 0.33) / 1.415) ** 2 - 0.047 * clamp((z - 0.78) / 0.37)
const keel = (z: number) => -0.078 + 0.399 * clamp((-z - 0.53) / 1.215) ** 2
export const FIN = { height: 0.072, chord: 0.26 }
function planingSurface(body: Model, metal: Model, paint: number, detail: boolean) {
  // Flat planing boards, sealed outer seams and a thin replaceable shoe.
  // These are visible in the garage reflections and on airborne racers.
  const n = detail ? 44 : 13
  const widths = [0, 0.045, 0.563, 0.589, 0.772, 0.813, 0.84]
  const colours = [0x98998b, 0xb9b6a3, 0x666862, 0xacaa98, paint, 0x585c5b]
  for (const side of sides) {
    for (let k = 0; k < colours.length; k++) {
      body.surface(colours[k], n, 1, (u, v) => {
        const z = mix(bow, stern, u),
          f = mix(widths[k], widths[k + 1], v)
        return [side * beam(z) * f, keel(z), z]
      })
    }
    body.surface(0x73766f, n, 3, (u, v) => {
      const z = mix(-1.27, stern, u),
        t = Math.sin(PI * v)
      return [side * (0.571 + v * 0.031) * beam(z), keel(z) - 0.011 * t * Math.min(1, u * 12), z]
    })
    metal.box(0x707572, [0.043 * side, -0.079, -0.232], [0.053, 0.006, 0.311])
    for (let i = 0; i < 4; i++) {
      const z = i * 0.087 - 0.36
      metal.cylinder(silver, [side * 0.043, -0.084, z], 0.008, 0.008, 0.005, undefined, 6)
    }
    if (detail)
      for (let i = 0; i < 18; i++) {
        const z = -1.146 + 0.127 * i
        metal.cylinder(
          silver,
          [side * beam(z) * 0.718, keel(z) - 0.002, z],
          0.005,
          0.005,
          0.004,
          undefined,
          6,
        )
      }
    // Half-moon tracking fin amidships. The chord is parallel to the keel.
    metal.surface(side === 1 ? 0x818885 : 0x9e9e91, detail ? 24 : 9, 2, (u, v) => {
      const a = PI * u
      return [
        side * (0.0037 - 0.0026 * v),
        keel(-0.23) - FIN.height * v * Math.sin(a),
        -0.23 - 0.5 * FIN.chord * Math.cos(a),
      ]
    })
  }
  metal.box(0x888b87, [0, -0.077, -0.23], [0.079, 0.006, 0.312])
  metal.box(0x676b65, [0, -0.077, 1.042], [0.803, 0.008, 0.039])
}

function shell(body: Model, rail: Model, kit: number, paint: number, detail: boolean) {
  planingSurface(body, rail, paint, detail)
  const n = detail ? 48 : 16
  const cuts = [
    [0, 0.84],
    [0.27, 0.93],
    [0.345, 0.98],
    [0.41, 1],
    [0.47, 0.99],
    [0.554, 0.971],
    [0.91, 0.965],
    [1, 0.964],
  ]
  const colors = [graphite, black, trim, ivory, graphite, paint, kit > 1 ? graphite : trim]
  for (const side of sides) {
    for (let i = 0; i < colors.length; i++) {
      body.surface(colors[i], n, 1, (u, v) => {
        const z = mix(bow, stern, u),
          [f, x] = cuts[i + v]
        return [side * beam(z) * x, mix(keel(z), deck(z), f), z]
      })
    }
    // A raised spray rail runs along the chine, tapering into the stem.
    body.surface(kit > 1 ? graphite : ivory, n, 3, (u, v) => {
      const z = mix(bow + 0.05, stern, u)
      return [side * beam(z) * (0.964 + 0.036 * Math.sin(PI * v)), mix(keel(z), deck(z), 0.29 + 0.124 * v), z]
    })
    for (let j = 0; j < 4; j++) {
      const edges = [0, 0.687, 0.741, 0.906, 0.964]
      body.surface([paint, graphite, paint, trim][j], n, 2, (u, v) => {
        const z = mix(bow, stern, u),
          x = mix(edges[j], edges[j + 1], v)
        return [side * x * beam(z), deck(z) + (1 - x * x) * 0.037, z]
      })
    }
    // Coaming has a raised lip, a painted fascia and a dark inner lining.
    for (let j = 0; j < 3; j++)
      body.surface([paint, kit > 1 ? graphite : trim, graphite][j], 21, 1, (u, v) => {
        const z = mix(-0.762, 1.073, u),
          k = j + v
        const h = (0.137 + 0.066 * Math.sin(u * PI)) * Math.min(1, u * 4.6, 0.18 + (1 - u) * 4.2)
        return [side * beam(z) * [0.79, 0.734, 0.663, 0.64][k], deck(z) + 0.01 + h * [0, 1, 1, 0][k], z]
      })
    if (detail) {
      for (let i = 0; i < 15; i++) {
        const z = -1.34 + i * 0.173
        rail.orb(silver, [side * beam(z) * 0.884, deck(z) + 0.01, z], [0.007, 0.004, 0.007], undefined, 7)
      }
      rail.round(0x686d6b, [side * 0.25, 0.117, 1.154], [0.137, 0.135, 0.017], 0.008)
      rail.round(0x2d3335, [side * 0.25, 0.117, 1.164], [0.107, 0.088, 0.013], 0.006)
      rail.rod(black, [side * 0.25, 0.117, 1.164], [side * 0.25, 0.117, 1.183], 0.034, 0.032, 16)
      rail.torus(silver, [side * 0.25, 0.117, 1.185], 0.029, 0.0045, undefined, TAU, 20)
      for (let j = 0; j < 6; j++) {
        const x = side * (0.298 + j * 0.048)
        rail.rod(silver, [x, 0.19, 1.146], [x, 0.19, 1.156], 0.005, 0.005, 6)
      }
      body.round(graphite, [side * 0.505, 0.45, 0.144], [0.046, 0.289, 0.446], 0.011, [0, 0, side * 0.088])
      body.round(paint, [side * 0.528, 0.45, 0.144], [0.016, 0.272, 0.422], 0.008, [0, 0, side * 0.088])
    }
  }
  for (const z of [bow, stern])
    body.surface(paint, 1, 7, (u, v) => {
      const [f, w] = cuts[Math.round(v * 7)]
      return [(u * 2 - 1) * beam(z) * w, mix(keel(z), deck(z), f), z]
    })
  body.round(black, [0, 0.309, 0.289], [0.854, 0.044, 1.573], 0.02)
  body.round(0x31383b, [0, 0.327, 0.465], [0.728, 0.029, 1.1], 0.01)
  body.round(graphite, [0, 0.373, 0.993], [0.781, 0.09, 0.119], 0.018)
  body.surface(paint, 24, 12, (u, v) => {
    const z = -1.17 + 0.74 * u,
      x = v * 2 - 1
    return [x * (0.215 + u * 0.223), deck(z) + 0.04 + (1 - x * x) * 0.205 * u, z]
  })
  body.surface(0x22323a, 16, 12, (u, v) => {
    const z = -0.787 + u * 0.38,
      x = v * 2 - 1
    return [x * 0.33, deck(z) + 0.088 + (1 - x * x) * (0.077 + 0.137 * u), z]
  })
  body.orb(black, [0, 0.434, -0.394], [0.362, 0.119, 0.089], undefined, detail ? 20 : 9)
  if (!detail) {
    rail.rod(silver, [0, 0.48, -0.475], [0, 0.587, -0.189], 0.024)
    rail.torus(black, [0, 0.587, -0.189], 0.152, 0.017, [-0.72, 0, 0], TAU, 12)
    rail.rod(silver, [-0.137, 0.58, -0.189], [0.137, 0.58, -0.189], 0.009)
  }
  rail.rod(silver, [0, 0.366, -1.477], [0, 0.612, -1.477], 0.005)
  body.surface(whiteFlag(paint), 10, 3, (u, v) => [
    0.025 * u * Math.sin(7 * u),
    0.604 - 0.117 * v - 0.035 * u,
    -1.477 + 0.244 * u,
  ])
}
const whiteFlag = (color: number) => (color === ivory ? 0xf2f2ef : color)

// Keep the functional chine inside the 1.336 m beam. Upper packages
// replace the service panels and reinforce the rails, not the hull scale.
export const SPEC = { length: stern - bow, beam: 2 * beam(0) }

function sternFittings(body: Model, rail: Model, side: number) {
  // Backing plate, lifting eye, countersunk screws and a rubber edge seal.
  const x = side * 0.548
  body.round(graphite, [x, 0.157, 1.151], [0.049, 0.162, 0.011], 0.005)
  rail.round(silver, [x, 0.162, 1.161], [0.035, 0.138, 0.013], 0.006)
  rail.torus(0x9f9f96, [x, 0.131, 1.182], 0.021, 0.005, [0, PI / 2, 0], TAU, 14)
  for (const y of [0.11, 0.201]) rail.rod(0x55595a, [x, y, 1.164], [x, y, 1.173], 0.006, 0.006, 6)
  for (const y of [0.052, 0.237])
    rail.rod(0x919799, [side * 0.327, y, 1.144], [side * 0.327, y, 1.156], 0.006, 0.006, 8)
  const pad = side * 0.437
  body.round(0x333638, [pad, 0.275, 1.028], [0.099, 0.014, 0.178], 0.006, [0.128, 0, 0])
  for (let j = 0; j < 7; j++)
    rail.box(0x747974, [pad, 0.29 - j * 0.0027, 0.966 + 0.021 * j], [0.077, 0.006, 0.007], [0.126, 0, 0])
  // Small fastenings and a handhold across the rear of the kneeling pad.
  for (const pz of [0.494, 0.973]) {
    rail.cylinder(0x9d9e97, [side * 0.335, 0.345, pz], 0.009, 0.009, 0.008, undefined, 6)
    rail.cylinder(0x3d4044, [side * 0.335, 0.35, pz], 0.003, 0.003, 0.002, undefined, 6)
  }
  rail.hose(
    0x767b79,
    [
      [side * 0.344, 0.35, 0.993],
      [side * 0.357, 0.418, 0.973],
      [side * 0.36, 0.423, 0.884],
      [side * 0.36, 0.364, 0.858],
    ],
    0.009,
    10,
  )
}

function cassette(body: Model, metal: Model, skin: Model, side: number, hull: number, paint: number) {
  // Six ruled panels wrap around the rail and narrow aft. Rear face is
  // recessed to receive the cooling duct, with a small return on each vane.
  const shield = hull >= 5
  const h = shield ? 0.222 : 0.172
  const at = (x: number, y: number, t: number): Vec => {
    const z = 0.367 + t * 0.682
    const taper = 1 - 0.09 * t
    return [side * (0.494 + 0.107 * x) * taper, deck(z) + h * y, z]
  }
  const cross = [
    [-0.78, 0],
    [-0.75, 0.891],
    [-0.504, 1.045],
    [0.529, 1.045],
    [0.834, 0.81],
    [0.87, 0.086],
    [-0.78, 0],
  ]
  const colors = [
    graphite,
    0x484e53,
    shield ? paint : graphite,
    0x9da3a2,
    shield ? paint : 0x464b50,
    graphite,
  ]
  for (let j = 0; j < 6; j++) {
    const [x, y] = cross[j],
      [a, b] = cross[j + 1]
    const mesh = shield && (j === 2 || j === 4) ? body : skin
    mesh.surface(colors[j], 16, 1, (u, v) =>
      at(mix(x, a, v), mix(y, b, v) * (0.817 + 0.19 * Math.sin(PI * u)), u),
    )
  }
  for (const end of [0, 1]) {
    skin.quad(black, at(-0.74, 0, end), at(-0.74, 0.749, end), at(0.821, 0.749, end), at(0.821, 0, end))
    skin.quad(
      0x474f53,
      at(-0.74, 0.745, end),
      at(-0.51, 0.853, end),
      at(0.534, 0.853, end),
      at(0.821, 0.745, end),
    )
    for (let i = 0; i < 5; i++) {
      const z = 0.367 + 0.682 * end + (end ? 0.003 : -0.003)
      metal.box(
        i % 2 ? 0x6f7477 : 0x777e84,
        [side * 0.499 * (1 - 0.09 * end), deck(z) + h * (0.148 + i * 0.13), z],
        [0.131 * (1 - 0.09 * end), 0.006, 0.019],
        [-0.28, 0, 0],
      )
    }
  }
  for (let j = 0; j < 5; j++) {
    const t = 0.24 + j * 0.099
    const p = at(0.848, 0.478, t)
    skin.round(black, p, [0.015, h * 0.493, 0.038], 0.006, [0.354, 0, 0])
    metal.rod(silver, at(0.928, 0.239, t - 0.022), at(0.928, 0.716, t + 0.026), 0.003, 0.003, 6)
  }
  for (const t of [0.156, 0.82]) {
    const p = at(-0.04, 1.048 * (0.817 + 0.19 * Math.sin(PI * t)), t)
    metal.round(0x898b89, p, [0.141, 0.017, 0.031], 0.005)
    for (const delta of [-0.047, 0.047])
      metal.cylinder(silver, [p[0] + delta, p[1] + 0.012, p[2]], 0.007, 0.007, 0.011, undefined, 6)
  }
  if (shield) {
    const base = at(0, 1, 0.35)
    skin.round(0x242b30, [base[0], base[1] + 0.006, base[2] + 0.073], [0.098, 0.018, 0.239], 0.007)
    for (let j = 0; j < (hull >= 7 ? 7 : 4); j++) {
      const z = base[2] - 0.017 + j * 0.03
      metal.box(
        hull >= 6 ? 0xae905f : silver,
        [base[0], base[1] + 0.017, z],
        [0.081, 0.008, 0.013],
        [0.31, 0, 0],
      )
    }
    metal.hose(
      0x777e81,
      [
        at(-0.6, 0.75, 0.953),
        at(-0.93, 0.68, 1.021),
        [side * 0.309, 0.377, 1.138],
        [side * 0.144, 0.316, 1.151],
      ],
      0.013,
      11,
    )
  }
}

function reinforcement(parent: T.Group, body: Model, rail: Model, hull: number, paint: number) {
  const m = new Model()
  for (const side of sides) {
    sternFittings(body, rail, side)
    for (let j = 0; j < Math.min(3, hull); j++) {
      m.surface(j === 2 ? 0x484d50 : 0x1f262b, 32, 2, (u, v) => {
        const z = mix(-1.47, 1.024, u),
          w = beam(z) * (0.8 + j * 0.034 + v * 0.019)
        return [side * w, deck(z) + 0.02 + 0.012 * Math.sin(v * PI), z]
      })
    }
    if (hull >= 3) cassette(body, rail, m, side, hull, paint)
    if (hull >= 4) {
      // Replaceable bow shoes end before the race number and builder's mark.
      const p = (u: number, v: number, offset = 0): Vec => {
        const z = mix(-1.739, -0.876, u)
        const x = beam(z) * (0.967 + 0.039 * Math.sin(v * PI)) + 0.005 + offset
        return [side * x, mix(keel(z), deck(z), 0.27 + 0.72 * v), z]
      }
      for (let i = 0; i < 4; i++) {
        rail.surface(i % 2 ? 0x838887 : 0x939795, 10, 6, (u, v) => p(0.25 * (i + 0.99 * u), v))
        for (const v of [0.25, 0.81])
          rail.rod(silver, p(i / 4 + 0.2, v), p(i / 4 + 0.2, v, 0.009), 0.007, 0.007, 6)
      }
      rail.hose(
        0x616b70,
        Array.from({ length: 21 }, (_, i) => {
          const z = mix(-1.741, 1.146, i / 20)
          return [side * 0.984 * beam(z), mix(keel(z), deck(z), 0.51), z]
        }),
        0.011,
        36,
      )
    }
    if (hull >= 6) {
      for (let i = 0; i < 4; i++) {
        const start = 0.134 + i * 0.246
        const accent = i === 2 && hull >= 7 ? 0xb39257 : 0x8d969a
        m.surface(0x293237, 12, 3, (u, v) => {
          const z = start + u * 0.239
          return [
            side * (beam(z) * 0.969 + 0.009 + 0.004 * Math.sin(PI * v)),
            mix(keel(z), deck(z), 0.568 + 0.397 * v),
            z,
          ]
        })
        for (const dz of [0.041, 0.219]) {
          const z = start + dz
          rail.rod(
            accent,
            [side * 0.962 * beam(z), 0.177, z],
            [side * (0.97 * beam(z) + 0.02), 0.177, z],
            0.008,
            0.008,
            6,
          )
        }
      }
    }
  }
  if (hull) finishModel(m, parent, 'carbon')
}

function badge(parent: T.Group, kit: number) {
  const m = new Model()
  // Compact lanyard and engraved brass recovery tag, secured to the coaming.
  m.hose(
    0x413030,
    [
      [0, 0.055, 0],
      [0.018, 0.031, 0.011],
      [0.001, 0.008, 0.031],
      [-0.024, 0.034, 0.017],
      [0, 0.055, 0],
    ],
    0.0035,
  )
  m.round(kit ? 0xbc9958 : 0x7b3729, [0, -0.028, 0.027], [0.062, 0.092, 0.013], 0.005)
  for (let i = 0; i < Math.min(kit + 1, 7); i++)
    m.box(silver, [0, 0.001 - i * 0.01, 0.035], [0.035, 0.003, 0.002])
  finishModel(m, parent, 'alloy')
}
export function buildPlayer(levels: Levels, lane = 0) {
  const root = new T.Group(),
    body = new Model(),
    rail = new Model(),
    fabric = new Model()
  const hull = tier(levels.hull),
    motor = tier(levels.motor),
    rudder = tier(levels.rudder)
  const paint = [ivory, 0xe1e5e0, 0xd9dedf, 0xc9d2d3, 0xd9d7cf, 0xd7d7d2, 0xc8d2d4, 0xe6e5de][hull % 8]
  shell(body, rail, hull, paint, true)
  const numeral = String(lane + 1)
  for (const s of sides) {
    fabric.orb(graphite, [s * 0.137, 0.379, 0.547], [0.114, 0.105, 0.337], undefined, 24)
    const trouser = (u: number, v: number, extra = 0): [number, number, number] => {
      const a = u * TAU
      const fold = 0.004 * Math.sin(42 * v + 2 * Math.sin(3 * a)) + 0.003 * Math.cos(a * 4 - 52 * v)
      const r = 0.11 - 0.022 * v + fold + extra
      const knee = v > 0.77 ? Math.cos((((v - 0.77) / 0.23) * PI) / 2) : 1
      return [
        s * (0.137 + 0.054 * v) + r * knee * Math.cos(a),
        0.448 - 0.039 * v + r * knee * Math.sin(a),
        0.486 - 0.412 * v,
      ]
    }
    fabric.surface(SUITS[lane], 22, 30, trouser)
    fabric.surface(0x3e4347, 24, 1, (u, v) => trouser(u, 0.7 + 0.037 * v, 0.002))
    fabric.surface(0x747878, 24, 1, (u, v) => trouser(u, 0.675 + 0.014 * v, 0.002))
    fabric.orb(black, [s * 0.14, 0.402, 0.82], [0.103, 0.079, 0.16], [0.14, 0, 0])
    for (let j = 0; j < 4; j++)
      fabric.rod(0x363735, [s * 0.095, 0.472, 0.778 + j * 0.023], [s * 0.18, 0.47, 0.778 + j * 0.023], 0.006)
    sign(
      root,
      numeral,
      [s * 0.541, 0.45, 0.144],
      [0.298, 0.24],
      [0, (s * PI) / 2, s * 0.088],
      '#121519',
    ).name = 'lane-number'
    const label = sign(root, 'TAMAGAWA', [0, 0, 0], [0.89, 0.096], [0, 0, 0], '#20262b')
    label.name = 'brand'
    label.scale.setScalar(1)
    label.geometry = surface(26, 1, (u, v) => {
      const z = mix(-0.85, 0.125, s < 0 ? u : 1 - u)
      return [s * beam(z) * (0.976 - 0.007 * v), mix(keel(z), deck(z), 0.57 + 0.318 * v), z]
    })
  }
  sign(root, numeral, [0, 0.393, -1.318], [0.166, 0.191], [-PI / 2 + 0.143, 0, PI], '#101315').name =
    'lane-number'
  panel(
    root,
    'flag-jp',
    [0.437, 0.166, 1.154],
    [0.108, 0.072],
    [0, 0, 0],
    (ctx, w, h) => {
      ctx.fillStyle = '#f6f6f2'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#a21422'
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, 0.3 * h, 0, TAU)
      ctx.fill()
    },
    128,
  ).name = 'flag'
  reinforcement(root, body, rail, hull, paint)
  finishModel(body, root, 'enamel')?.layers.enable(4)
  finishModel(rail, root, 'alloy')
  finishModel(fabric, root, 'textile')
  const { prop, leg } = engine(root, motor, rudder)
  const { head, rider } = buildDriver(root, lane)
  const pose = controls(root, rider, SUITS[lane])
  pose(0, 0)
  const charm = group(root, [-0.375, 0.43, 0.933])
  badge(charm, tier(levels.charm))
  applyDecals(root)
  return { root, rider, head, charm, prop, leg, pose }
}

// Same lofts and anatomical envelope as the player at a lower sampling density.
export function rivalGeometry(lane: number) {
  const m = new Model()
  shell(m, m, 0, lane === 6 ? 0xb08b41 : ivory, false)
  clampBracket(m, 0, false)
  rivalDrive(m)
  m.round(graphite, [0, 0.477, 1.36], [0.34, 0.294, 0.307], 0.037)
  m.cylinder(black, [0, 0.644, 1.327], 0.163, 0.183, 0.103, undefined, 16)
  m.cylinder(graphite, [0, 0.702, 1.327], 0.089, 0.164, 0.034, undefined, 16)
  m.cylinder(silver, [0, 0.725, 1.327], 0.024, 0.038, 0.012, undefined, 8)
  for (let i = 0; i < 4; i++) m.box(0x717578, [0, 0.386 + 0.043 * i, 1.506], [0.325, 0.012, 0.025])
  for (const side of sides) {
    m.rod(black, [side * 0.25, 0.117, 1.146], [side * 0.25, 0.117, 1.17], 0.041, 0.037, 10)
    m.rod(silver, [side * 0.129, 0.596, 1.412], [side * 0.129, 0.584, 1.534], 0.013, 0.011, 7)
    m.hose(
      black,
      [
        [side * 0.305, 0.307, 0.955],
        [side * 0.362, 0.382, 1.138],
        [side * 0.205, 0.431, 1.41],
        [side * 0.157, 0.485, 1.425],
      ],
      0.013,
      7,
    )
    m.box(graphite, [side * 0.516, 0.443, 0.137], [0.041, 0.287, 0.423], [0, 0, side * 0.088])
    m.box(ivory, [side * 0.531, 0.443, 0.137], [0.023, 0.244, 0.392], [0, 0, side * 0.088])
  }
  m.rod(silver, [0, 0.265, 1.461], [0, 0.261, 1.623], 0.066, 0.059, 12)
  m.rod(black, [0, 0.261, 1.622], [0, 0.261, 1.629], 0.051, 0.051, 12)
  m.box(silver, [0, 0.479, 1.529], [0.145, 0.111, 0.022])
  m.box(black, [0, 0.479, 1.542], [0.131, 0.102, 0.01])
  m.add(raceNumber(lane), ivory, [0, 0.438, 1.549], [0.0008, 0.00082, 1])
  rivalDriver(m, lane)
  return m.geometry()
}

// Distant craft keep the measured sheer, stem, transom, jacket and lane
// colours. The remaining hardware projects to less than one pixel there.
export function distantRacer(lane: number) {
  const m = new Model(),
    paint = lane === 6 ? 0xb08b41 : ivory
  for (const side of sides) {
    m.surface(paint, 8, 1, (t, h) => {
      const z = mix(bow, stern, t)
      return [beam(z) * side * (0.85 + 0.15 * h), mix(keel(z), deck(z), h), z]
    })
    m.surface(graphite, 7, 1, (t, h) => {
      const z = mix(-0.711, 1.05, t)
      return [beam(z) * side * (0.752 - 0.053 * h), deck(z) + 0.164 * h, z]
    })
    m.branch(SUITS[lane], [side * 0.223, 0.79, 0.169], [side * 0.298, 0.573, 0.114], 0.092, 0.081, 5)
  }
  m.surface(0xaaa998, 8, 1, (t, h) => {
    const z = mix(bow, stern, t)
    return [(h * 2 - 1) * beam(z) * 0.85, keel(z), z]
  })
  m.surface(paint, 8, 1, (t, h) => {
    const z = mix(bow, stern, t)
    return [(h * 2 - 1) * beam(z), deck(z), z]
  })
  m.box(paint, [0, 0.102, 1.119], [1.131, 0.286, 0.068])
  m.box(black, [0, 0.437, 1.351], [0.341, 0.449, 0.34])
  m.cylinder(graphite, [0, 0.676, 1.328], 0.128, 0.167, 0.079, undefined, 7)
  m.rock(SUITS[lane], [0, 0.653, 0.312], [0.31, 0.377, 0.237], [-0.563, 0, 0])
  m.orb(SUITS[lane], [0, 1.02, 0.079], [0.151, 0.167, 0.17], undefined, 8)
  m.box(0xe6e6df, [0, 0.715, 0.496], [0.226, 0.222, 0.025], [-0.626, 0, 0])
  m.box(0x282929, [0, 0.715, 0.524], [0.067, 0.139, 0.013], [-0.626, 0, 0])
  return m.geometry()
}
