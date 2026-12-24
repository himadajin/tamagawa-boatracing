import * as T from 'three'
import { clamp, mix } from '../game/math'
import { Model, PI, TAU, group, panel, sign, surface, type Vec } from './geometry'
import { finishModel } from './materials'

const prints = new WeakMap<T.Texture, T.MeshLambertMaterial>()
const black = 0x14171a,
  dark = 0x262b2f,
  seam = 0x7e8384
export const SUITS = [0xe8e8e1, 0x24292c, 0xb52826, 0x19578c, 0xe0ad2d, 0x1c7354, 0xb08a43]
const sides = [-1, 1]

// The other racers are seen from the chase camera. Their arms remain in
// the cruising pose, with the port hand on the throttle.
function rivalSleeve(m: Model, color: number, side: number) {
  const elbow: Vec = [side * 0.31, 0.149, -0.249]
  const grip: Vec = side < 0 ? [-0.327, 0.135, -0.544] : [0.146, 0.188, -0.646]
  m.rod(color, [0.215 * side, 0.38, -0.219], elbow, 0.097, 0.077, 7)
  m.rod(black, [side * 0.245, 0.307, -0.228], [side * 0.252, 0.29, -0.231], 0.094, 0.092, 9)
  m.rod(color, [side * 0.272, 0.243, -0.235], [side * 0.278, 0.229, -0.239], 0.095, 0.082, 9)
  m.orb(color, elbow, [0.084, 0.083, 0.078], undefined, 7)
  m.rod(color, elbow, grip, 0.077, 0.051, 7)
  m.orb(black, grip, [0.059, 0.052, 0.066], undefined, 7)
}

// Hip, lower back, ribs, shoulders and collar. Rounded-rectangle section with
// a flatter back against the vest. The x axis of the hip joint is the hinge.
const profile = [
  [0, 0.172, 0.153, 0.012],
  [0.071, 0.195, 0.135, -0.014],
  [0.18, 0.21, 0.146, -0.072],
  [0.3, 0.229, 0.159, -0.151],
  [0.397, 0.236, 0.137, -0.208],
  [0.449, 0.2, 0.103, -0.247],
  [0.482, 0.106, 0.095, -0.26],
]
function jacket(u: number, y: number, pad = 0): Vec {
  const theta = u * TAU
  let i = 0
  while (i < profile.length - 2 && y > profile[i + 1][0]) i++
  const a = profile[i],
    b = profile[i + 1],
    v = clamp((y - a[0]) / (b[0] - a[0]))
  const sx = Math.sin(theta),
    sz = Math.cos(theta)
  const radial =
    pad +
    0.0032 * Math.sin(theta * 8 + y * 66) * Math.cos(y * 29 + theta * 3) +
    0.0026 * Math.sin(123 * y + 5 * Math.sin(theta))
  const w = mix(a[1], b[1], v) + radial,
    depth = mix(a[2], b[2], v) + radial
  return [w * sx, y, mix(a[3], b[3], v) + depth * sz * (1 + 0.33 * sx * sx)]
}
function vest(m: Model, gear: Model, col: number, detail: boolean) {
  m.orb(dark, [0, 0, 0.026], [0.201, 0.132, 0.217], undefined, detail ? 26 : 10)
  const quality = detail ? 42 : 14
  m.surface(col, quality, detail ? 48 : 8, (u, v) => jacket(u, v * 0.48))
  m.surface(black, quality, 5, (u, v) => jacket(u, 0.04 + 0.068 * v, 0.009))
  m.surface(dark, quality, 4, (u, v) => jacket(u, 0.404 + 0.068 * v, 0.009))
  m.orb(black, [0, 0.473, -0.262], [0.115, 0.09, 0.118])
  for (const side of sides) {
    if (!detail) rivalSleeve(m, col, side)
    m.surface(black, 5, detail ? 20 : 5, (u, v) =>
      jacket(side * (0.116 + 0.048 * (u - 0.5) + 0.023 * v), 0.072 + v * 0.37, 0.013),
    )
    if (!detail) continue
    for (const t of [-1, 1]) {
      m.surface(0x494f51, 1, 24, (u, v) =>
        jacket(side * (0.116 + 0.023 * v + t * 0.018 + 0.002 * u), 0.08 + v * 0.35, 0.014),
      )
    }
    const p = jacket(side * 0.117, 0.162, 0.016)
    gear.round(black, p, [0.065, 0.048, 0.02], 0.004, [-0.38, side * 0.47, 0])
    gear.round(seam, [p[0], p[1], p[2] + 0.009], [0.043, 0.023, 0.014], 0.004, [-0.38, side * 0.47, 0])
    // Shoulder patches sit on the fabric. Close the yoke under the collar
    // and let the safety webbing return down either side of the chest.
    const cap = (u: number, v: number, pad = 0): Vec => {
      const a = (u - 0.5) * TAU,
        h = (v - 0.5) * PI
      const d = Math.cos(h) * (1 + pad + 0.018 * Math.sin(7 * a + 3 * h) + 0.009 * Math.cos(5 * h - 6 * a))
      return [
        side * (0.21 + 0.101 * d * Math.cos(a)),
        0.357 + 0.106 * Math.sin(h) * (1 + pad),
        -0.211 + 0.105 * d * Math.sin(a),
      ]
    }
    m.surface(col, 24, 16, cap)
    for (const sideEdge of [-1, 1]) {
      m.surface(0xadada4, 14, 1, (u, v) =>
        cap(0.276 + 0.445 * u, 0.659 + sideEdge * 0.014 + 0.005 * v - 0.04 * Math.sin(u * PI), 0.015),
      )
    }
    m.surface(0x292e32, 5, 23, (u, v) =>
      jacket(0.5 + side * (0.086 + 0.044 * (u - 0.5) + 0.028 * v), 0.093 + v * 0.346, 0.008),
    )
    for (const t of [-1, 1]) {
      m.surface(0x52595a, 1, 18, (u, v) =>
        jacket(0.5 + side * (0.086 + 0.028 * v + t * 0.016 + 0.002 * u), 0.098 + v * 0.33, 0.009),
      )
    }
    m.surface(0x363e42, 9, 2, (u, v) => jacket(0.5 + side * (0.025 + 0.051 * u), 0.329 + 0.028 * v, 0.006))
    m.surface(0xd7d8ce, 9, 2, (u, v) => jacket(0.5 + side * (0.028 + 0.045 * u), 0.333 + 0.02 * v, 0.007))
    m.surface(0xb3b6ac, 7, 1, (u, v) => jacket(0.5 + side * (0.023 + 0.054 * u), 0.321 + 0.002 * v, 0.004))
  }
  if (detail) {
    for (const y of [0.056, 0.094, 0.414, 0.427])
      m.surface(seam, quality, 1, (u, v) => jacket(u, y + 0.0018 * v, 0.0105))
    for (const y of [0.04, 0.108, 0.404, 0.472])
      m.surface(dark, quality, 1, (u, v) => jacket(u, y, 0.009 * v))
    m.surface(0xb2b4af, 11, 1, (u, v) => jacket((u - 0.5) * 0.18, 0.386 + 0.0023 * v, 0.002))
    // Recessed central zip and reflective pulls.
    m.surface(0x565e60, 3, 26, (u, v) => jacket(0.493 + 0.014 * u, 0.117 + 0.286 * v, 0.006))
    for (let i = 0; i < 31; i++)
      m.surface(seam, 1, 1, (u, v) => jacket(0.496 + 0.008 * u, 0.119 + 0.009 * i + v * 0.0026, 0.0075))
    m.surface(0x242c2f, 3, 4, (u, v) => jacket(0.492 + 0.016 * u, 0.363 + 0.038 * v, 0.01))
    gear.round(0x343a40, [0, 0.074, 0.144], [0.111, 0.061, 0.025], 0.007, [-0.4, 0, 0])
    gear.round(black, [0, 0.074, 0.155], [0.085, 0.043, 0.021], 0.006, [-0.4, 0, 0])
  }
}

function helmet(parent: T.Group, lane: number) {
  const m = new Model(),
    glass = new Model(),
    trim = new Model()
  const shell = (a: number, h: number, s = 1): Vec => {
    const r = Math.cos(h) * s
    return [
      0.143 * r * Math.sin(a),
      0.159 * Math.sin(h) * s,
      -0.162 * Math.cos(a) * r - 0.012 + 0.008 * Math.sin(h),
    ]
  }
  const paint = SUITS[lane]
  m.surface(paint, 60, 30, (u, v) => shell(u * TAU, -0.87 + v * (PI / 2 + 0.87)))
  m.surface(black, 56, 2, (u, v) => shell(u * TAU, -0.891 + v * 0.073, 1.013))
  // Chin bar, eye port gasket and dark laminated visor.
  m.surface(paint, 32, 6, (u, v) => {
    const p = shell((u - 0.5) * 2.74, -0.92 + v * 0.62, 1.006)
    p[2] -= 0.044 * Math.sin(u * PI) * (1 - v * 0.57)
    return p
  })
  // A rolled gasket closes the gap between a protruding chin guard and
  // the eye port. The lower edge clears the rider's nose, and both ends
  // return to the pivot rather than terminating in square corners.
  const eyePort = (u: number, v: number, edge = 0, stand = 0): Vec => {
    const side = 2 * u - 1
    const sweep = side ** 4
    const a = side * (1.483 + edge * 0.86 - 0.112 * (2 * v - 1) ** 4 * sweep)
    const upper = 0.245 - 0.18 * sweep + edge
    const lower = -0.393 + 0.162 * sweep + 0.034 * Math.exp(-24 * side * side) - edge
    const p = shell(a, mix(lower, upper, v), 1.046 + stand)
    p[2] -= (0.022 - 0.017 * v) * (1 - sweep)
    return p
  }
  trim.surface(black, 44, 12, (u, v) => eyePort(u, v, 0.041, -0.016))
  glass.surface(0x32444a, 56, 18, (u, v) => eyePort(u, v))
  for (const top of [false, true]) {
    m.surface(0x606869, 54, 1, (u, v) => eyePort(u, top ? 1 : 0, v * 0.011 - 0.005, 0.005))
    trim.surface(black, 54, 1, (u, v) => eyePort(u, top ? 1 : 0, 0.031, 0.004 - 0.027 * v))
  }
  // Lower edge of the shell is a soft, rolled seal against the storm collar.
  trim.surface(black, 42, 4, (u, v) => shell(u * TAU, -0.932 + v * 0.091, 1.021 + 0.009 * Math.sin(v * PI)))
  trim.hose(
    0x393f42,
    Array.from({ length: 27 }, (_, i) => shell((i * TAU) / 26, -0.837, 1.017)),
    0.002,
    38,
  )
  for (const side of sides) {
    const angle = side * 1.48
    const [x, y, z] = shell(angle, -0.095)
    trim.rod(black, [x, y, z], [x + side * 0.013, y, z], 0.032, 0.028, 28)
    m.torus(0x444b4e, [x + side * 0.013, y, z], 0.022, 0.0019, [0, PI / 2, 0], TAU, 22)
    m.rod(0x878c8e, [x + side * 0.013, y, z], [x + side * 0.016, y, z], 0.016, 0.011, 20)
    trim.rod(black, [x + side * 0.016, y, z], [x + side * 0.018, y, z], 0.006, 0.006, 6)
    for (const j of [-1, 1]) {
      m.rod(
        0x93999c,
        [x + side * 0.011, y + 0.017 * j, z],
        [x + side * 0.014, y + 0.017 * j, z],
        0.0024,
        0.0024,
        8,
      )
    }
    for (let j = 0; j < 3; j++) {
      const point = shell(side * (0.247 + 0.127 * j), -0.576)
      point[2] -= 0.031 - 0.00134 * j
      trim.orb(0x0e1113, point, [0.007, 0.012, 0.006], [-0.372, -side * (0.14 + 0.15 * j), side * 0.29], 9)
    }
    m.surface(0x363c41, 4, 32, (u, v) => {
      const a = -0.66 + 3.25 * v
      const f = side * (0.203 + 0.08 * u + 0.06 * Math.sin(a * 2))
      const r = Math.sqrt(1 - f * f)
      return [0.144 * f, 0.1602 * Math.sin(a) * r, -0.163 * Math.cos(a) * r - 0.012 + 0.008 * Math.sin(a)]
    })
    // Twin brow inlets and rear extractors follow the shell.
    const duct = (u: number, v: number, r: number): Vec => {
      const x = side * (0.32 + 0.272 * v + 0.14 * (u - 0.5))
      const y = 0.46 + v * 0.432
      return shell(x, y, 1 + r * (1 - 0.83 * v) * (0.84 + 0.16 * Math.sin(u * PI)))
    }
    m.surface(paint, 6, 8, (u, v) => duct(u, v, 0.068))
    trim.surface(black, 6, 2, (u, v) => duct(u, 0.01, 0.068 * v))
    for (const u of [0, 1]) m.surface(paint, 1, 8, (k, v) => duct(u, v, 0.068 * k))
    m.surface(0xb7bab7, 7, 4, (u, v) =>
      shell(PI + side * (0.24 + 0.34 * u), 0.191 + v * 0.22, 1 + 0.05 * (1 - v) * Math.sin(PI * u)),
    )
    trim.surface(black, 7, 1, (u, v) =>
      shell(PI + side * (0.24 + 0.34 * u), 0.19, 1 + 0.05 * v * Math.sin(PI * u)),
    )
    trim.surface(0x34393c, 14, 2, (u, v) =>
      shell(side * (0.933 + 1.82 * u), -0.394 + 0.038 * v + 0.083 * u, 1.013),
    )
  }
  // Chin intake, cap, mesh and opening tab.
  trim.round(dark, [0, -0.078, -0.192], [0.069, 0.029, 0.016], 0.006, [-0.33, 0, 0])
  for (let j = 0; j < 3; j++)
    trim.round(0x07090b, [0, -0.071 - j * 0.0065, -0.203 + 0.002 * j], [0.045, 0.0037, 0.004], 0.001)
  m.round(0x394047, [-0.094, -0.067, -0.16], [0.042, 0.009, 0.021], 0.004, [0.3, 0.62, 0.07])
  finishModel(m, parent, 'enamel')
  finishModel(glass, parent, 'visor')
  finishModel(trim, parent, 'rubber')
  sign(
    parent,
    String(lane + 1).padStart(2, '0'),
    [0, -0.014, 0.152],
    [0.047, 0.027],
    [0.05, 0, 0],
    '#121619',
    '#dadfdf',
  ).name = 'helmet-number'
}

export function drawBib(ctx: CanvasRenderingContext2D, w: number, h: number, lane: number) {
  ctx.fillStyle = '#e3e4df'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = '#a4a5a0'
  ctx.lineWidth = 2
  ctx.setLineDash([6, 5])
  ctx.strokeRect(7, 7, w - 14, h - 14)
  ctx.textAlign = 'center'
  ctx.font = 'bold 40px Arial'
  ctx.fillStyle = '#30383a'
  ctx.fillText('TAMAGAWA', w * 0.5, 58)
  ctx.fillStyle = '#0a1015'
  ctx.font = '900 420px Arial'
  ctx.fillText(String(lane + 1), w * 0.5, h - 53)
}

export function buildDriver(root: T.Group, lane: number) {
  const rider = group(root, [0, 0.474, 0.464])
  rider.scale.x = 0.946
  const head = group(rider, [0, 0.606, -0.317])
  const fabric = new Model(),
    hardware = new Model()
  vest(fabric, hardware, SUITS[lane], true)
  finishModel(fabric, rider, 'textile')
  finishModel(hardware, rider, 'rubber')
  head.scale.set(1.13, 1.05, 1.05)
  helmet(head, lane)
  const bib = panel(rider, 'bib' + lane, [0, 0, 0], [0.241, 0.24], [0, 0, 0], (ctx, w, h) => {
    drawBib(ctx, w, h, lane)
  })
  bib.name = 'bib'
  bib.scale.setScalar(1)
  bib.geometry = surface(28, 34, (u, v) => jacket((u - 0.5) * 0.193, 0.127 + v * 0.254, 0.011))
  const map = bib.material.map!
  let label = prints.get(map)
  if (!label) {
    label = new T.MeshLambertMaterial({
      map,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
    prints.set(map, label)
  }
  ;(bib as T.Mesh).material = label
  bib.receiveShadow = true
  return { rider, head }
}

// Outlines in a 100-unit cap height, shared by the woven bib and motor decal.
// These are baked into the chasing fleet's instanced mesh. This keeps the
// number visible in the mirror and shadow passes without a texture per lane.
const numerals = new Map<number, T.ShapeGeometry>()
export function raceNumber(lane: number) {
  const cached = numerals.get(lane)
  if (cached) return cached
  const ink = new T.Shape()
  const cut = new T.Path()
  switch (lane + 1) {
    case 1:
      ink
        .moveTo(-26, 83)
        .lineTo(-4, 100)
        .lineTo(14, 100)
        .lineTo(14, 0)
        .lineTo(-7, 0)
        .lineTo(-7, 75)
        .lineTo(-26, 62)
      break
    case 2:
      ink
        .moveTo(-33, 70)
        .bezierCurveTo(-32, 112, 34, 111, 33, 71)
        .quadraticCurveTo(33, 54, 11, 34)
        .lineTo(-6, 18)
        .lineTo(34, 18)
        .lineTo(34, 0)
        .lineTo(-34, 0)
        .lineTo(-34, 14)
        .bezierCurveTo(-26, 33, 14, 56, 13, 71)
        .bezierCurveTo(13, 88, -12, 89, -13, 69)
      break
    case 3:
      ink
        .moveTo(-32, 73)
        .bezierCurveTo(-27, 113, 31, 108, 31, 75)
        .quadraticCurveTo(31, 60, 18, 53)
        .bezierCurveTo(46, 44, 39, -1, 0, -1)
        .quadraticCurveTo(-29, -1, -35, 27)
        .lineTo(-15, 30)
        .bezierCurveTo(-11, 8, 15, 11, 15, 32)
        .quadraticCurveTo(15, 47, -6, 44)
        .lineTo(-6, 60)
        .bezierCurveTo(20, 58, 14, 86, 0, 85)
        .quadraticCurveTo(-11, 85, -13, 70)
      break
    case 4:
      ink
        .moveTo(-36, 22)
        .lineTo(-36, 39)
        .lineTo(6, 100)
        .lineTo(24, 100)
        .lineTo(24, 39)
        .lineTo(36, 39)
        .lineTo(36, 22)
        .lineTo(24, 22)
        .lineTo(24, 0)
        .lineTo(5, 0)
        .lineTo(5, 22)
      cut.moveTo(-16, 39).lineTo(5, 39).lineTo(5, 71)
      break
    case 5:
      ink
        .moveTo(-31, 45)
        .lineTo(-22, 99)
        .lineTo(29, 99)
        .lineTo(29, 81)
        .lineTo(-7, 81)
        .lineTo(-10, 63)
        .bezierCurveTo(10, 73, 34, 58, 34, 34)
        .bezierCurveTo(34, -11, -26, -14, -34, 26)
        .lineTo(-14, 29)
        .bezierCurveTo(-10, 9, 14, 11, 14, 34)
        .bezierCurveTo(14, 54, -6, 57, -15, 43)
      break
    case 6:
      ink
        .moveTo(32, 76)
        .bezierCurveTo(28, 109, -35, 120, -35, 47)
        .bezierCurveTo(-35, 10, -20, -1, 1, -1)
        .bezierCurveTo(47, -1, 45, 66, 6, 66)
        .quadraticCurveTo(-7, 66, -15, 57)
        .bezierCurveTo(-14, 91, 10, 92, 12, 74)
      cut.absellipse(0, 33, 14, 18, 0, TAU, false, 0)
      break
    default:
      ink
        .moveTo(-32, 81)
        .lineTo(-32, 99)
        .lineTo(33, 99)
        .lineTo(33, 84)
        .quadraticCurveTo(1, 42, 0, 0)
        .lineTo(-22, 0)
        .quadraticCurveTo(-19, 46, 10, 81)
  }
  if (cut.curves.length) ink.holes.push(cut)
  const geo = new T.ShapeGeometry(ink, 5)
  numerals.set(lane, geo)
  return geo
}

export function rivalDriver(target: Model, lane: number) {
  const m = new Model()
  vest(m, m, SUITS[lane], false)
  const h: Vec = [0, 0.606, -0.317]
  m.orb(SUITS[lane], h, [0.16, 0.165, 0.17], undefined, 16)
  m.orb(black, [0, 0.615, -0.37], [0.163, 0.079, 0.16], undefined, 12)
  m.cylinder(black, [0, 0.498, -0.317], 0.138, 0.122, 0.022, undefined, 13)
  for (const side of sides) {
    m.orb(dark, [side * 0.101, -0.088, 0.126], [0.082, 0.092, 0.173], [-0.22, side * -0.12, 0], 8)
    m.orb(black, [side * 0.103, -0.087, 0.243], [0.072, 0.083, 0.1], undefined, 8)
    m.orb(0x373f42, [side * 0.153, 0.603, -0.319], [0.013, 0.044, 0.046], undefined, 7)
    m.surface(lane === 1 ? seam : black, 1, 10, (u, v) => {
      const a = 0.63 + v * 2.34
      return [(u * 0.009 + 0.028) * side, 0.606 + 0.166 * Math.sin(a), -0.317 + 0.17 * Math.cos(a)]
    })
    m.box(black, [side * 0.054, 0.59, -0.156], [0.034, 0.008, 0.011], [0, side * 0.33, 0])
  }
  m.box(0xe3e4df, [0, 0.26, 0.054], [0.239, 0.279, 0.014], [-0.57, 0, 0])
  m.add(raceNumber(lane), black, [0, 0.183, 0.116], [0.00179, 0.00185, 1], [-0.57, 0, 0])
  target.add(m.geometry(), 0xffffff, [0, 0.474, 0.464], undefined, [-0.18, 0, 0])
}
