import * as T from 'three'
import { mix, clamp } from '../game/math'
import { tier } from '../game/economy'
import type { Levels } from '../game/balance'
import { Model, PI, TAU, group, panel, sign, surface, texture, type Vec } from './geometry'

export const SUITS = [0xf7fbff, 0x243146, 0xee2823, 0x0862ce, 0xffcc08, 0x00a660]
const white = 0xfffdf4,
  navy = 0x092141,
  black = 0x0c1622,
  red = 0xf32a22,
  gold = 0xffb408
const rubber = 0x202835,
  metal = 0x7f97aa,
  edge = 0xdae6ec
const sides = [-1, 1]
const liveries = [red, 0x008df3, 0xf32147, 0xffb210, 0x00cbde, 0xc335ff, 0x2dfdac, 0x5371ff]

function width(z: number) {
  const t = clamp((-z - 0.25) / 1.67)
  return (0.745 - Math.max(0, z - 0.38) * 0.075) * (1 - 0.943 * t * t ** 0.67)
}
const deck = (z: number) => 0.321 + 0.107 * clamp((-z - 0.4) / 1.52) ** 2 - Math.max(0, z - 0.85) * 0.085
const keel = (z: number) => -0.115 + 0.46 * clamp((-z - 0.6) / 1.32) ** 2.18

function shell(m: Model, color: number, stripe: number, detail: boolean) {
  const n = detail ? 36 : 12
  const cuts = [
    [0, 0.73],
    [0.2, 0.88],
    [0.37, 0.94],
    [0.41, 0.945],
    [0.65, 0.995],
    [0.815, 1.01],
    [0.935, 1.003],
    [1, 0.97],
  ]
  const paint = [navy, gold, navy, stripe, color, 0xffbe10, 0xffe388]
  for (const side of sides) {
    for (let i = 1; i < cuts.length; i++) {
      m.surface(paint[i - 1], n, 1, (u, v) => {
        const z = mix(-1.92, 1.31, u),
          [y, x] = cuts[i - 1 + v]
        return [side * width(z) * x, mix(keel(z), deck(z), y), z]
      })
    }
    // Raised sponsons and the painted splash rail along each chine.
    m.surface(0xf7ad09, n, 4, (u, v) => {
      const z = mix(-1.75, 1.26, u),
        t = Math.sin(PI * u) ** 0.55
      return [
        side * width(z) * (0.73 + 0.16 * Math.sin(v * PI) * t),
        keel(z) + 0.12 * (1 - v) * t - 0.063 * v * t,
        z,
      ]
    })
    if (detail) {
      for (let i = 0; i < 11; i++) {
        const z = -1.52 + i * 0.267
        m.orb(metal, [side * (width(z) * 0.88), deck(z) + 0.005, z], [0.013, 0.011, 0.013], undefined, 7)
      }
    }
  }
  m.surface(navy, n, 1, (u, v) => {
    const z = mix(-1.92, 1.31, u)
    return [(v * 2 - 1) * width(z) * 0.73, keel(z), z]
  })
  for (const z of [-1.92, 1.31]) {
    m.surface(z > 0 ? navy : stripe, 1, 1, (u, v) => [
      (2 * u - 1) * width(z) * mix(0.75, 0.97, v),
      mix(keel(z), deck(z), v),
      z,
    ])
  }
  // The cockpit is a dark inset flanked by raised, tapered side decks.
  const lanes = [0, 0.078, 0.136, 0.63, 0.76, 0.9, 0.97]
  for (const side of sides) {
    for (let i = 1; i < lanes.length; i++) {
      m.surface([stripe, navy, color, navy, color, gold][i - 1], n, 1, (u, v) => {
        const z = mix(-1.92, 1.31, u),
          x = lanes[i - 1 + v]
        return [side * x * width(z), deck(z) + (1 - x * x) * 0.055, z]
      })
    }
    m.surface(stripe, 16, 1, (u, v) => {
      const z = mix(-1.88, -0.56, u),
        x = 0.23 + 0.38 * u - 0.21 * u * v
      return [side * x * width(z), deck(z) + (1 - x * x) * 0.055 + 0.003, z]
    })
  }
  m.round(black, [0, 0.35, 0.31], [1.02, 0.105, 1.79], 0.045)
  m.round(0x35435a, [0, 0.395, 0.5], [0.85, 0.036, 1.19])
  m.round(0x18202f, [0, 0.43, 1.08], [0.97, 0.16, 0.19], 0.055)
  for (const s of sides) {
    const sidewall = (u: number, v: number): Vec => {
      const z = mix(-0.86, 1.2, u)
      return [
        s * (0.544 - 0.077 * v - 0.045 * u),
        deck(z) + 0.02 + (0.207 + 0.06 * Math.sin(PI * u)) * v * Math.min(1, u * 5.7, (1 - u) * 4.3 + 0.23),
        z,
      ]
    }
    m.surface(color, 20, 1, sidewall)
    m.surface(navy, 20, 1, (u, v) => {
      const p = sidewall(u, 0.62 + v * 0.09)
      p[0] += s * 0.003
      return p
    })
    m.surface(gold, 20, 1, (u, v) => {
      const [x, y, z] = sidewall(u, 1)
      return [x - s * 0.064 * v, y + 0.005, z]
    })
    m.surface(0x182f47, 20, 1, (u, v) => {
      const [x, y, z] = sidewall(u, v)
      return [x - s * 0.064, y, z]
    })
    // A solid seam and the swept number board sit above the gunwale.
    m.round(navy, [s * 0.55, 0.518, 0.175], [0.055, 0.338, 0.569], 0.026, [0, 0, s * 0.08])
    m.round(white, [s * 0.584, 0.518, 0.175], [0.025, 0.31, 0.539], 0.012, [0, 0, s * 0.08])
  }
  // Curved aerodynamic coaming, black instrument cowl and a low smoked screen.
  m.surface(color, 18, 8, (u, v) => {
    const z = -1.25 + u * 0.84,
      x = v * 2 - 1
    return [x * (0.244 + u * 0.233), deck(z) + 0.043 + (1 - x * x) * 0.263 * u ** 0.85, z]
  })
  m.surface(navy, 18, 6, (u, v) => {
    const z = -0.82 + u * 0.47,
      x = v * 2 - 1
    return [x * 0.37, deck(z) + 0.085 + (1 - x * x) * (0.125 + 0.151 * u), z]
  })
  m.orb(black, [0, 0.511, -0.403], [0.437, 0.174, 0.102], undefined, 16)
  if (detail) {
    m.rod(metal, [0, 0.49, -0.53], [0, 0.675, -0.185], 0.029)
    m.torus(rubber, [0, 0.673, -0.185], 0.183, 0.022, [-0.73, 0, 0])
    m.rod(edge, [-0.17, 0.665, -0.185], [0.17, 0.665, -0.185], 0.017)
    m.rod(edge, [0, 0.64, -1.635], [0, 0.4, -1.635], 0.011)
    m.orb(gold, [0, 0.667, -1.635], [0.02, 0.02, 0.02])
    m.surface(color, 10, 2, (u, v) => [
      0.052 * u * Math.sin(u * 5),
      0.66 - 0.152 * (1 - u) * v - 0.057 * u,
      -1.625 + u * 0.332,
    ])
  }
}

function outboard(m: Model, motor: number, rudder: number, glow: Model, detail: boolean) {
  const accent = motor ? liveries[motor % liveries.length] : red
  m.round(black, [0, 0.25, 1.385], [0.389, 0.36, 0.167], 0.052)
  m.round(metal, [0, 0.12, 1.56], [0.17, 0.65, 0.21], 0.062, [-0.095, 0, 0])
  m.round(rubber, [0, 0.562, 1.5], [0.531, 0.519, 0.541], 0.091)
  m.round(0x46586b, [0, 0.783, 1.504], [0.535, 0.144, 0.547], 0.058)
  m.round(0x111e30, [0, 0.845, 1.518], [0.443, 0.095, 0.439], 0.044)
  m.round(accent, [0, 0.684, 1.501], [0.541, 0.067, 0.551], 0.032)
  if (detail) {
    for (let i = 0; i < 5; i++) {
      m.round(i === 0 ? metal : 0x52657b, [0, 0.384 + i * 0.05, 1.515], [0.559, 0.016, 0.543], 0.006)
    }
    for (const s of sides) {
      m.rod(metal, [s * 0.251, 0.323, 1.24], [s * 0.201, 0.413, 1.6], 0.031)
      m.hose(
        black,
        [
          [s * 0.19, 0.585, 1.24],
          [s * 0.33, 0.614, 1.106],
          [s * 0.389, 0.463, 1.38],
          [s * 0.208, 0.346, 1.58],
        ],
        0.021,
      )
      m.rod(edge, [s * 0.19, 0.515, 1.81], [s * 0.19, 0.515, 1.773], 0.018)
      m.rod(black, [s * 0.21, 0.275, 1.29], [s * 0.352, 0.119, 1.583], 0.033)
      m.round(
        rudder ? liveries[rudder % 8] : metal,
        [s * 0.36, 0.097, 1.486],
        [0.033, 0.357 + Math.min(0.25, rudder * 0.06), 0.358],
        0.014,
        [0.27, 0, -s * 0.15],
      )
      if (rudder) glow.box(0x37efff, [s * 0.37, 0.159, 1.676], [0.035, 0.19, 0.018], [0.27, 0, -s * 0.15])
    }
    m.round(black, [0, 0.77, 1.784], [0.288, 0.063, 0.025], 0.01)
    m.round(white, [0, 0.733, 1.781], [0.192, 0.012, 0.019], 0.005)
  }
  for (let i = 0; i < (motor ? 2 : 1); i++) {
    const x = motor ? (i ? 0.325 : -0.325) : 0,
      y = motor ? 0.51 : 0.278
    const size = motor ? 0.112 + Math.min(0.084, motor * 0.018) : 0.083
    m.rod(metal, [x, y, 1.45], [x, y, 1.854], size * 0.82, size, 16)
    m.rod(black, [x, y, 1.842], [x, y, 1.864], size * 0.875, size * 0.875, 16)
    m.torus(edge, [x, y, 1.87], size * 0.91, 0.013)
    if (motor) {
      glow.torus(motor > 2 ? 0xff6c21 : 0x02e9ff, [x, y, 1.877], size * 0.7, 0.022)
      glow.orb(0xffffad, [x, y, 1.865], [size * 0.46, size * 0.46, 0.03])
    }
  }
  for (const s of sides) {
    if (rudder >= 2) {
      const w = rudder >= 4 ? 0.742 : 0.613
      m.rod(metal, [s * 0.22, 0.182, 1.32], [s * w, 0.196, 1.54], 0.024)
      m.round(navy, [s * w, 0.218, 1.53], [0.054, 0.412, 0.352], 0.018, [-0.348, 0, s * 0.197])
      glow.rod(liveries[rudder % 8], [s * (w - 0.041), 0.41, 1.37], [s * w, 0.247, 1.764], 0.019)
      if (rudder >= 4) {
        m.rod(gold, [s * w, 0.202, 1.56], [s * (w + 0.068), 0.55, 1.304], 0.028)
        glow.rod(0x27eafe, [s * w, 0.165, 1.714], [s * (w + 0.068), 0.53, 1.395], 0.013)
      }
    }
    if (motor >= 3) {
      m.rod(metal, [s * 0.389, 0.545, 1.267], [s * 0.334, 0.536, 1.63], 0.224, 0.205, 12)
      m.torus(navy, [s * 0.334, 0.548, 1.628], 0.214, 0.026)
      if (motor >= 4)
        for (let k = 0; k < 3; k++) {
          glow.torus(motor >= 6 ? 0x70fff7 : accent, [s * 0.338, 0.53, 1.496 + k * 0.086], 0.195, 0.014)
        }
    }
  }
  if (motor >= 5) {
    m.round(navy, [0, 0.886, 1.476], [0.439, 0.118, 0.443], 0.05)
    glow.torus(motor >= 7 ? gold : 0xbfffef, [0, 0.942, 1.476], 0.159, 0.017, [PI / 2, 0, 0])
    glow.orb(accent, [0, 0.95, 1.476], [0.106, 0.043, 0.106])
  }
  if (motor >= 2)
    for (const s of sides) {
      m.rod(navy, [s * 0.335, 0.72, 1.19], [s * 0.389, 0.74, 1.69], 0.105)
      for (let j = 0; j < 4; j++)
        m.rod(edge, [s * 0.344, 0.788, 1.21 + j * 0.104], [s * 0.39, 0.887, 1.275 + j * 0.104], 0.038)
    }
}

function racingSuit(m: Model, color: number, stripe: number, hero: boolean) {
  // The local origin is the rider's hip. Fitted vest follows the forward lean.
  m.orb(navy, [0, 0.015, 0.042], [0.28, 0.175, 0.282])
  const rings = [
    [0, 0.217, 0.155, 0.02],
    [0.12, 0.252, 0.183, -0.034],
    [0.28, 0.291, 0.217, -0.163],
    [0.44, 0.315, 0.203, -0.299],
    [0.513, 0.269, 0.18, -0.352],
    [0.55, 0.158, 0.153, -0.38],
  ]
  for (let i = 1; i < rings.length; i++) {
    m.surface([navy, color, color, stripe, color][i - 1], hero ? 24 : 10, 1, (u, v) => {
      const [y, w, d, z] = rings[i - 1 + v]
      return [w * Math.sin(u * TAU), y, z + d * Math.cos(u * TAU)]
    })
  }
  m.orb(black, [0, 0.541, -0.381], [0.182, 0.108, 0.161])
  for (const s of sides) {
    m.orb(color, [s * 0.259, 0.392, -0.291], [0.127, 0.142, 0.14], undefined, hero ? 16 : 8)
    const elbow: Vec = [s * 0.363, 0.194, -0.368],
      hand: Vec = [s * 0.183, 0.075, -0.76]
    m.rod(color, [s * 0.265, 0.394, -0.285], elbow, 0.129, 0.092, 12)
    m.orb(navy, elbow, [0.109, 0.109, 0.114])
    m.rod(color, elbow, hand, 0.095, 0.06, 12)
    m.orb(navy, hand, [0.084, 0.084, 0.092])
    if (hero) {
      m.rod(stripe, [s * 0.301, 0.34, -0.307], [s * 0.32, 0.293, -0.327], 0.125, 0.12, 16)
      m.rod(navy, [s * 0.325, 0.284, -0.33], [s * 0.337, 0.265, -0.339], 0.115, 0.115, 16)
      m.rod(stripe, [s * 0.228, 0.107, -0.649], [s * 0.208, 0.089, -0.704], 0.079, 0.069)
      m.orb(rubber, [s * 0.188, 0.069, -0.792], [0.08, 0.063, 0.067])
      m.rod(navy, [s * 0.335, 0.26, -0.34], [s * 0.352, 0.208, -0.368], 0.112, 0.105, 16)
      m.orb(stripe, [s * 0.375, 0.42, -0.307], [0.012, 0.051, 0.065], undefined, 14)
      m.hose(
        navy,
        [
          [s * 0.175, 0.487, -0.436],
          [s * 0.196, 0.524, -0.254],
          [s * 0.184, 0.449, -0.115],
          [s * 0.163, 0.297, 0.017],
          [s * 0.143, 0.12, 0.12],
        ],
        0.024,
      )
    }
  }
}

let visorMat: T.MeshBasicMaterial | undefined
function helmet(parent: T.Group, color: number, stripe: number) {
  const m = new Model()
  m.orb(color, [0, 0, 0], [0.268, 0.279, 0.288], undefined, 40)
  m.orb(navy, [0, -0.157, -0.022], [0.243, 0.115, 0.256], undefined, 28)
  m.orb(color, [0, -0.131, -0.057], [0.249, 0.107, 0.275], undefined, 32)
  function latitude(u: number, v: number, w: number, y: number, offset: number): Vec {
    const a = (u - 0.5) * w,
      b = v * y
    return [
      0.269 * offset * Math.sin(a) * Math.cos(b),
      0.279 * offset * Math.sin(b),
      -0.29 * offset * Math.cos(a) * Math.cos(b),
    ]
  }
  for (const side of sides) {
    for (let i = 0; i < 3; i++) {
      m.surface([navy, stripe, navy][i], 34, 1, (u, v) => {
        const ang = -1.21 + u * 3.93,
          x = side * ([0.12, 0.17, 0.42][i] + v * [0.04, 0.24, 0.044][i]) * (0.8 + 0.33 * u)
        return [
          0.272 * x,
          0.281 * Math.cos(ang) * Math.sqrt(1 - x * x),
          0.291 * Math.sin(ang) * Math.sqrt(1 - x * x),
        ]
      })
    }
    m.surface(stripe, 20, 1, (u, v) =>
      latitude(0.5 + side * (0.23 + 0.27 * u), -0.282 + 0.265 * u + 0.125 * v, TAU, 1, 1.008),
    )
    m.surface(navy, 20, 1, (u, v) =>
      latitude(0.5 + side * (0.23 + 0.27 * u), -0.348 + 0.225 * u + 0.055 * v, TAU, 1, 1.009),
    )
    m.rod(navy, [side * 0.244, 0, -0.068], [side * 0.269, 0, -0.068], 0.055, 0.056, 20)
    m.rod(metal, [side * 0.269, 0, -0.068], [side * 0.275, 0, -0.068], 0.034, 0.034, 18)
    m.rod(black, [side * 0.275, 0, -0.068], [side * 0.279, 0, -0.068], 0.015)
    m.round(navy, [side * 0.061, -0.142, -0.313], [0.075, 0.028, 0.024], 0.01, [0, -side * 0.26, side * 0.08])
  }
  m.surface(0x061124, 36, 10, (u, v) => latitude(u, v - 0.57, 2.98, 0.825, 1.049))
  m.surface(navy, 26, 1, (u, v) => latitude(u, v - 0.68, 2.34, 0.15, 1.09))
  m.mesh(parent, 'paint')
  if (!visorMat) {
    const map = texture(512, 192, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h)
      for (const [t, c] of [
        [0, '#101932'],
        [0.25, '#084f86'],
        [0.48, '#31cbf1'],
        [0.52, '#1a7db5'],
        [0.57, '#073156'],
        [0.78, '#121831'],
        [1, '#030b1a'],
      ] as const)
        grad.addColorStop(t, c)
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#a0eeff70'
      ctx.beginPath()
      ctx.moveTo(42, 0)
      ctx.lineTo(142, 0)
      ctx.lineTo(91, 118)
      ctx.lineTo(12, 117)
      ctx.fill()
      ctx.fillStyle = '#ffffffb0'
      ctx.fillRect(80, 16, 69, 5)
      ctx.fillRect(156, 16, 16, 5)
      ctx.fillStyle = '#a9eeff77'
      ctx.beginPath()
      ctx.moveTo(365, 7)
      ctx.lineTo(431, 7)
      ctx.lineTo(402, 109)
      ctx.lineTo(346, 108)
      ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.fillRect(358, 28, 55, 4)
    })
    visorMat = new T.MeshBasicMaterial({ map, side: T.DoubleSide })
  }
  const visor = new T.Mesh(
    surface(38, 12, (u, v) => latitude(u, v - 0.56, 2.693, 0.663, 1.065)),
    visorMat,
  )
  parent.add(visor)
  sign(parent, 'TBR', [0, 0.143, -0.264], [0.116, 0.049], [0.44, PI, 0], '#102543', '#fff', true)
  sign(parent, '1', [0, 0.018, 0.296], [0.098, 0.15], [0, 0, 0], '#101d35', '#fff', true)
}

function charmModel(parent: T.Object3D, t: number) {
  const m = new Model(),
    aura = new Model(),
    c = t >= 2 ? gold : white
  m.rod(black, [0, -0.174, 0], [0, -0.055, 0], 0.041)
  m.cylinder(navy, [0, -0.106, 0], 0.13, 0.12, 0.054)
  if (t === 0) {
    // A tiny omamori hangs beside the rider's knee.
    m.round(red, [0, 0.025, 0], [0.118, 0.192, 0.046], 0.017)
    m.torus(gold, [0, 0.127, 0], 0.035, 0.009)
    m.box(gold, [0, 0.029, 0.024], [0.071, 0.098, 0.011])
    m.mesh(parent, 'paint')
    return
  }
  if (t === 3) {
    m.torus(red, [0, 0.09, 0], 0.13, 0.049, [0, 0, -PI * 0.25], PI * 1.5)
    for (const s of sides) {
      m.box(edge, [s * 0.091, 0.196, 0], [0.082, 0.075, 0.082], [0, 0, -s * 0.57])
      m.box(navy, [s * 0.103, 0.226, 0], [0.079, 0.038, 0.082], [0, 0, -s * 0.57])
    }
    m.orb(gold, [0, 0.134, 0], [0.041, 0.041, 0.041])
    m.mesh(parent, 'paint')
    return
  }
  if (t === 4 || t === 5) {
    m.orb(t === 5 ? 0x030316 : 0x1986c4, [0, 0.078, 0], [0.131, 0.131, 0.131])
    aura.torus(t === 5 ? 0xff9614 : 0x2feeff, [0, 0.078, 0], 0.137, 0.013)
    for (const s of sides)
      aura.torus(t === 5 ? 0xffcf63 : 0xa6feff, [0, 0.078, 0], 0.205, 0.011, [1.35, s * 0.32, s * 0.19])
    aura.mesh(parent, 'lit')
    m.mesh(parent, 'paint')
    return
  }
  m.orb(c, [0, 0, 0], [0.101, 0.115, 0.097])
  m.orb(c, [0, 0.124, 0], [0.112, 0.09, 0.097])
  for (const s of sides) {
    m.cylinder(c, [s * 0.071, 0.204, 0], 0.002, 0.041, 0.079, [0, 0, -s * 0.26])
    m.orb(black, [s * 0.041, 0.128, 0.093], [0.009, 0.012, 0.008])
  }
  m.orb(red, [0, 0.105, 0.096], [0.015, 0.008, 0.01])
  m.torus(red, [0, 0.058, 0], 0.083, 0.016, [PI / 2, 0, 0])
  m.orb(c, [-0.095, 0.09, 0.054], [0.039, 0.082, 0.039])
  m.orb(gold, [0.043, 0.005, 0.083], [0.061, 0.075, 0.018])
  if (t >= 6) {
    aura.torus(t === 6 ? 0x68e5ff : gold, [0, 0.126, -0.094], 0.204, 0.015)
    if (t >= 7) {
      for (const s of sides) m.cylinder(red, [s * 0.151, 0.085, -0.062], 0.018, 0.022, 0.38)
      m.box(red, [0, 0.241, -0.062], [0.435, 0.036, 0.044])
      m.box(black, [0, 0.297, -0.062], [0.478, 0.044, 0.065])
      m.box(gold, [0, 0.265, -0.029], [0.038, 0.065, 0.016])
    } else {
      aura.torus(0xb261ff, [0, 0.065, 0], 0.215, 0.012, [1.34, 0.45, 0])
      for (const s of sides) aura.rock(white, [s * 0.212, 0.143, -0.025], [0.023, 0.055, 0.023])
    }
    aura.mesh(parent, 'lit')
  }
  m.mesh(parent, 'paint')
}

export function buildPlayer(levels: Levels) {
  const root = new T.Group(),
    body = new Model(),
    glow = new Model()
  const hull = tier(levels.hull),
    motor = tier(levels.motor),
    rudder = tier(levels.rudder)
  const stripe = liveries[hull % liveries.length]
  shell(body, white, stripe, true)
  outboard(body, motor, rudder, glow, true)
  const rider = group(root, [0, 0.633, 0.555]),
    head = group(rider, [0, 0.744, -0.483])
  for (const s of sides) {
    body.orb(navy, [s * 0.19, 0.498, 0.55], [0.148, 0.126, 0.428], [0.05, 0, s * 0.1])
    body.rod(white, [s * 0.188, 0.568, 0.601], [s * 0.217, 0.536, 0.116], 0.157, 0.112, 14)
    body.orb(black, [s * 0.193, 0.528, 0.911], [0.13, 0.12, 0.19])
    sign(
      root,
      '1',
      [s * 0.604, 0.516, 0.175],
      [0.392, 0.328],
      [0, (s * PI) / 2, s * 0.06],
      '#06132a',
      '',
      true,
    )
    const label = sign(root, 'TAMAGAWA', [0, 0, 0], [1.15, 0.151], [0, 0, 0], '#092042', '#fff', true)
    label.scale.setScalar(1)
    label.geometry = surface(30, 1, (u, v) => {
      const z = mix(-1.08, 0.18, s < 0 ? u : 1 - u)
      return [s * width(z) * (0.955 + 0.067 * v), mix(keel(z), deck(z), 0.414 + 0.388 * v), z]
    })
    if (hull >= 2) {
      // Bolt-on strakes reinforce the original low bow line instead of replacing it.
      body.rod(hull >= 4 ? edge : navy, [s * 0.239, 0.41, -1.572], [s * 0.661, 0.308, -0.662], 0.023, 0.047)
      body.rod(navy, [s * 0.655, 0.31, -0.68], [s * 0.716, 0.315, 0.036], 0.046)
      if (hull >= 3) {
        const lip = hull >= 5 ? 0.86 : 0.789
        body.round(navy, [s * 0.715, 0.254, 0.795], [0.132, 0.185, 1.135], 0.042, [
          0.018,
          -s * 0.037,
          -s * 0.19,
        ])
        body.quad(
          stripe,
          [s * 0.697, 0.324, 0.191],
          [s * lip, 0.31, 0.618],
          [s * lip, 0.326, 1.294],
          [s * 0.674, 0.395, 1.057],
        )
        glow.rod(hull >= 5 ? 0x8af9ff : gold, [s * lip, 0.312, 0.598], [s * lip, 0.324, 1.26], 0.015)
      }
    }
    if (hull) {
      glow.hose(
        liveries[hull % 8],
        [
          [s * 0.331, 0.414, -1.35],
          [s * 0.67, 0.312, -0.64],
          [s * 0.708, 0.287, 0.02],
          [s * 0.66, 0.27, 1.14],
        ],
        0.016,
      )
      body.rod(navy, [s * 0.648, 0.358, 0.598], [s * 0.597, 0.424, 1.27], 0.07, 0.105)
    }
  }
  sign(root, '1', [0, 0.446, -1.391], [0.257, 0.324], [-PI / 2, 0, PI], '#061633', '#fff', true)
  panel(
    root,
    'number',
    [0, 0.524, 1.793],
    [0.258, 0.168],
    [0, 0, 0],
    (ctx, w, h) => {
      ctx.fillStyle = '#0c1321'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = 'white'
      ctx.textAlign = 'center'
      ctx.font = 'italic 1000 ' + h * 0.97 + 'px sans-serif'
      ctx.fillText('01', w / 2, h * 0.85)
    },
    128,
  )
  const charm = group(root, [-0.457, 0.662, 0.923])
  charmModel(charm, tier(levels.charm))
  const suit = new Model()
  racingSuit(suit, white, stripe, true)
  suit.mesh(rider, 'paint')
  helmet(head, white, stripe)
  sign(rider, '1', [0, 0.279, 0.057], [0.236, 0.256], [-0.672, 0, 0], '#041329', '#ffffff', true)
  sign(rider, 'TAMAGAWA', [0, 0.122, 0.165], [0.254, 0.055], [-0.555, 0, 0], 'white', '#082143', true)
  body.mesh(root, 'paint')
  if (motor || rudder || hull) glow.mesh(root, 'lit')
  return { root, rider, head, charm }
}

// Simplified matching silhouette for instanced rivals. Number patches are painted with geometry.
export function rivalGeometry(lane: number) {
  const c = SUITS[lane] ?? gold
  const m = new Model()
  for (const s of sides) {
    for (let j = 0; j < 3; j++) {
      m.surface([navy, gold, c][j], 8, 1, (u, v) => {
        const z = -1.92 + 3.23 * u
        const f = [0, 0.32, 0.61, 1][j + v]
        return [s * width(z) * (0.8 + f * 0.2), mix(keel(z), deck(z), f), z]
      })
    }
    m.box(c, [s * 0.486, 0.394, 0.213], [0.139, 0.367, 2.11])
    m.box(white, [s * 0.573, 0.474, 0.12], [0.073, 0.339, 0.488])
    m.rod(c, [s * 0.267, 1.014, 0.233], [s * 0.339, 0.781, 0.17], 0.124, 0.1, 7)
    m.rod(c, [s * 0.339, 0.781, 0.17], [s * 0.19, 0.659, -0.19], 0.102, 0.075, 7)
  }
  for (const top of [true, false]) {
    m.surface(top ? c : navy, 8, 1, (u, v) => {
      const z = -1.92 + 3.23 * u
      return [width(z) * (2 * v - 1) * (top ? 1 : 0.8), top ? deck(z) : keel(z), z]
    })
  }
  m.box(navy, [0, 0.072, 1.287], [1.188, 0.39, 0.076])
  m.box(navy, [0, 0.373, 0.433], [0.935, 0.16, 1.536])
  m.rock(navy, [0, 0.431, -0.5], [0.499, 0.288, 0.517], undefined, 1)
  m.box(black, [0, 0.481, 1.505], [0.54, 0.567, 0.56])
  m.box(0x788492, [0, 0.79, 1.506], [0.547, 0.103, 0.547])
  m.box(red, [0, 0.597, 1.506], [0.56, 0.067, 0.57])
  m.cylinder(black, [0, 0.178, 1.65], 0.113, 0.113, 0.45, undefined, 6)
  m.orb(navy, [0, 0.617, 0.605], [0.326, 0.201, 0.352], undefined, 8)
  m.rod(c, [0, 0.647, 0.57], [0, 1.106, 0.218], 0.235, 0.292, 9)
  m.orb(c, [0, 1.34, 0.074], [0.271, 0.285, 0.289], undefined, 10)
  m.orb(black, [0, 1.346, -0.046], [0.279, 0.129, 0.239], undefined, 9)
  m.box(white, [0, 0.963, 0.637], [0.251, 0.259, 0.031], [-0.66, 0, 0])
  const digits = ['', '', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abcfge']
  const segments = [
    ['a', 0, 0.083],
    ['b', 0.051, 0.041],
    ['c', 0.051, -0.041],
    ['d', 0, -0.083],
    ['e', -0.051, -0.041],
    ['f', -0.051, 0.041],
    ['g', 0, 0],
  ] as const
  for (const [seg, x, y] of segments) {
    if (!digits[lane + 1].includes(seg)) continue
    const vertical = x !== 0
    m.box(
      navy,
      [x, 0.969 + y * 0.791, 0.666 - y * 0.61],
      [vertical ? 0.029 : 0.126, vertical ? 0.095 : 0.03, 0.016],
      [-0.66, 0, 0],
    )
  }
  return m.geometry()
}
