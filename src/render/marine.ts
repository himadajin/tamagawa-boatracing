import { Float32BufferAttribute } from 'three'
import { Model, PI, TAU, type Vec } from './geometry'
import { randomStream } from '../game/math'
import { SHIPS } from '../game/course'

const white = 0xcdcec4,
  metal = 0x999c9b,
  navy = 0x223036,
  glass = 0x28373c,
  tar = 0x272826
const rust = 0x794737,
  orange = 0xc06936,
  brass = 0xb2924f,
  oak = 0x704d37
const sides = [-1, 1]
export const containerPaint = [0x823f31, 0x974d3a, 0x355967, 0x305160, 0x657465, 0x936b42, 0xb9b7ab, 0x53575b]
export const ISO20 = { length: 6.058, width: 2.438, height: 2.591 }

export function shipHull(
  m: Model,
  length: number,
  beam: number,
  freeboard: number,
  color: number,
  keel: number,
  draft = freeboard * 0.56,
  roundStern = false,
) {
  const half = beam * 0.5
  function xAt(u: number) {
    const nose = Math.max(0, 1 - u / 0.267)
    const stern = Math.max(0, 1 - (1 - u) / (roundStern ? 0.356 : 0.104))
    return half * (1 - nose ** 2 * 0.974 - stern ** 2 * (roundStern ? 0.946 : 0.178))
  }
  const edge = (u: number) => freeboard * (1 + 0.175 * Math.max(0, 1 - u / 0.28) ** 2 + 0.041 * u)
  const profile = [
    [-1, 0.54],
    [-0.57, 0.87],
    [-0.21, 0.943],
    [0.024, 0.958],
    [0.114, 0.97],
    [0.14, 0.97],
    [0.863, 1],
    [0.902, 1],
    [0.968, 1],
    [1, 0.982],
  ]
  const colors = [keel, keel, 0x4e3c32, keel, tar, color, color, 0x353737, metal]
  function point(u: number, i: number, side: number): Vec {
    const [h, f] = profile[i]
    return [side * xAt(u) * f, h * (h < 0 ? draft : edge(u)), (u - 0.5) * length]
  }
  for (const s of sides)
    for (let i = 0; i < colors.length; i++) m.surface(colors[i], 26, 1, (u, v) => point(u, i + v, s))
  for (const u of [0, 1])
    m.surface(color, 1, profile.length - 1, (v, w) => {
      const i = Math.round(w * (profile.length - 1))
      return point(u, i, 2 * v - 1)
    })
  m.surface(0x73776f, 26, 1, (u, v) => point(u, profile.length - 1, 2 * v - 1))
  m.surface(0x393934, 26, 1, (u, v) => point(u, 0, 2 * v - 1))
  return { xAt, edge }
}

export function rail(
  m: Model,
  x: number,
  y: number,
  z: number,
  length: number,
  h = 0.94,
  color = metal,
  step = 1.61,
) {
  const n = Math.ceil(length / step)
  for (let i = 0; i <= n; i++) m.box(color, [x, y + h * 0.5, z + length * (i / n - 0.5)], [0.033, h, 0.033])
  for (const j of [0.52, 1]) m.box(color, [x, y + j * h, z], [0.034, 0.039, length])
}
function fender(m: Model, x: number, y: number, z: number, rad: number) {
  m.torus(tar, [x, y, z], rad, rad * 0.326, [0, PI / 2, 0], TAU, 14)
  m.torus(0x424340, [x + Math.sign(x) * rad * 0.198, y, z], rad * 0.819, rad * 0.048, [0, PI / 2, 0], TAU, 14)
  for (const s of sides) m.rod(0x66655b, [x, y + rad, z], [x * 0.957, y + rad * 2.67, z + s * 0.41], 0.017)
}
function mast(m: Model, x: number, y: number, z: number, height: number) {
  m.cylinder(white, [x, y + height * 0.5, z], 0.041, 0.096, height, undefined, 9)
  m.box(white, [x, y + height * 0.62, z], [1.81, 0.077, 0.073])
  m.box(white, [x, y + height * 0.86, z], [1.05, 0.064, 0.065])
  m.cylinder(0xd7aa75, [x, y + height, z], 0.045, 0.068, 0.25, undefined, 8)
  for (const s of sides) {
    m.rod(metal, [x, y + height * 0.67, z], [x + 1.2 * s, y, z + 0.29], 0.009)
    m.rod(0x4b4f4b, [x + s * 0.46, y, z], [x + s * 0.46, y + height * 0.58, z], 0.014)
  }
}
function bridgeDeck(m: Model, y: number, z: number, beam: number, length: number, h: number, n: number) {
  m.box(white, [0, y + h * 0.5, z], [beam, h, length])
  m.box(glass, [0, y + h * 0.674, z], [beam + 0.054, h * 0.456, length + 0.065])
  m.box(0x303738, [0, y + h - 0.049, z], [beam + 0.419, 0.127, length + 0.418])
  m.box(white, [0, y + h + 0.033, z], [beam + 0.46, 0.11, length + 0.46])
  for (const s of sides) {
    const face = z + s * (length * 0.5 + 0.05)
    for (let i = 0; i < n; i++)
      m.box(0xafaead, [beam * (i / (n - 1) - 0.5), y + h * 0.681, face], [0.075, h * 0.51, 0.081])
    const q = Math.ceil(length / 1.515)
    for (let i = 0; i <= q; i++)
      m.box(
        metal,
        [s * (beam * 0.5 + 0.047), y + h * 0.68, z + length * (i / q - 0.5)],
        [0.077, h * 0.51, 0.08],
      )
    m.box(s < 0 ? 0x9f382a : 0x346e5a, [s * beam * 0.48, y + h + 0.21, z + 0.25], [0.104, 0.179, 0.15])
    for (let a = 0; a < n - 1; a++) {
      const x = beam * ((a + 0.5) / (n - 1) - 0.5)
      m.box(
        a % 3 === 0 ? 0x344247 : 0x435054,
        [x, y + h * 0.801, face],
        [beam / (n - 1) - 0.118, h * 0.135, 0.041],
      )
    }
  }
}

/** External ISO 668 dimensions. Corrugation is reserved for nearby loads. */
export function freightBox(m: Model, p: Vec, c: number, detail = true) {
  const [x, y, z] = p
  const { width: w, height: h, length: l } = ISO20
  m.box(c, [x, y, z], [w - 0.052, h - 0.063, l - 0.052])
  if (detail) {
    for (let i = 0; i < 14; i++)
      m.box(0x464747, [x, y - h * 0.5, z - 2.721 + 0.417 * i], [w - 0.212, 0.073, 0.079])
    for (const s of sides)
      m.box(0x454749, [x + s * (w * 0.5 - 0.065), y - h * 0.5 + 0.022, z], [0.106, 0.124, l - 0.036])
  }
  for (const s of sides) {
    m.box(c, [x, y + s * (h * 0.5 - 0.045), z], [w, 0.09, l])
    if (!detail) continue
    for (let i = 0; i < 19; i++) {
      const pz = z + (i - 9) * 0.308
      m.quad(
        c,
        [x + s * 1.199, y - 1.16, pz - 0.115],
        [x + s * 1.219, y - 1.16, pz - 0.073],
        [x + s * 1.219, y + 1.16, pz - 0.073],
        [x + s * 1.199, y + 1.16, pz - 0.115],
      )
      m.quad(
        c,
        [x + s * 1.219, y - 1.16, pz - 0.073],
        [x + s * 1.219, y - 1.16, pz + 0.051],
        [x + s * 1.219, y + 1.16, pz + 0.051],
        [x + s * 1.219, y + 1.16, pz - 0.073],
      )
    }
    for (const k of sides) {
      m.box(c, [x + s * 1.16, y, z + k * 2.968], [0.118, h, 0.122])
      m.box(0x939089, [x + s * 0.84, y, z + k * 3.01], [0.041, 2.33, 0.038])
    }
    m.box(metal, [x + s * 0.235, y, z + 3.01], [0.042, 2.33, 0.038])
    m.box(0xddd8bf, [x + s * 0.52, y - 0.12, z + 3.012], [0.28, 0.043, 0.017])
  }
}
// A framed 20-foot liquid container. The domed tank, drain sump and
// inspection walkway all stay within the ISO corner castings when stacked.
function tankContainer() {
  const m = new Model()
  const frame = 0x3b5057,
    stainless = 0xc7cbc9,
    rubber = 0x272f32
  const { width, height, length } = ISO20
  const sections = [
    [-2.813, 0.021],
    [-2.754, 0.584],
    [-2.616, 0.935],
    [-2.442, 1.098],
    [-2.362, 1.117],
    [2.362, 1.117],
    [2.442, 1.098],
    [2.616, 0.935],
    [2.754, 0.584],
    [2.813, 0.021],
  ]
  m.surface(stainless, 22, sections.length - 1, (u, v) => {
    const [z, r] = sections[Math.round(v * (sections.length - 1))]
    return [r * Math.cos(u * TAU), -0.013 + r * Math.sin(u * TAU), z]
  })
  for (const z of [-2.354, -1.37, -0.493, 0.504, 1.407, 2.365]) {
    const collar = Math.abs(z) > 2
    m.cylinder(
      collar ? frame : 0x81898a,
      [0, -0.013, z],
      1.132,
      1.132,
      collar ? 0.153 : 0.036,
      [PI / 2, 0, 0],
      20,
    )
  }
  const x = width / 2 - 0.059,
    y = height / 2 - 0.059,
    z = length / 2 - 0.064
  for (const side of sides) {
    m.box(frame, [0, side * y, z], [width, 0.118, 0.128])
    m.box(frame, [0, side * y, -z], [width, 0.118, 0.128])
    m.box(frame, [side * x, -y, 0], [0.118, 0.118, length])
    m.box(frame, [side * x * 0.47, y - 0.068, 0], [0.417, 0.069, 5.743])
    for (const end of sides) {
      m.box(frame, [side * x, 0, end * z], [0.118, height, 0.128])
      m.box(frame, [side * x, y, end * (z - 0.419)], [0.118, 0.117, 0.84])
      for (const up of sides) {
        m.box(metal, [side * x, up * y, end * z], [0.118, 0.118, 0.128])
        m.rod(frame, [side * x, up * 0.911, end * z], [side * 0.72, up * 0.818, end * 2.318], 0.077, 0.076, 4)
      }
    }
    for (let j = 0; j < 3; j++) {
      m.box(0x626665, [side * 1.105, -0.019, -1.54 + 1.42 * j], [0.038, 0.201, 0.392])
      m.box(0xd7d7cf, [side * 1.132, 0.017, -1.54 + 1.42 * j], [0.016, 0.041, 0.323])
    }
  }
  for (const edge of [0.677, 1.023]) m.box(metal, [edge, 0, 2.937], [0.044, 2.47, 0.042])
  for (let j = 0; j < 9; j++) m.box(metal, [0.85, j * 0.258 - 1.051, 2.936], [0.34, 0.042, 0.039])
  m.cylinder(rubber, [0, 1.125, 0.216], 0.328, 0.33, 0.134, undefined, 16)
  m.cylinder(stainless, [0, 1.216, 0.216], 0.38, 0.379, 0.055, undefined, 16)
  m.box(frame, [-0.147, -1.09, 2.726], [0.87, 0.074, 0.51])
  m.rod(rubber, [0, -0.825, 2.48], [0, -0.825, 2.934], 0.104, 0.087, 10)
  m.rod(orange, [0, -0.825, 2.928], [0, -0.825, 2.957], 0.092, 0.092, 10)
  m.box(rubber, [0, 0.191, 2.84], [0.497, 0.341, 0.035])
  m.box(stainless, [0, 0.226, 2.867], [0.366, 0.075, 0.037])
  return m.geometry()
}
let tank: ReturnType<typeof tankContainer> | undefined
export const liquidTank = () => (tank ??= tankContainer())

function manifest(rare: boolean, pattern: number) {
  const rand = randomStream(15742 + pattern * 2579)
  const result: { x: number; y: number; z: number; color: number; tank: boolean }[] = []
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      const layers = rand() < 0.42 ? 2 : 1
      for (let k = 0; k < layers; k++)
        result.push({
          x: (j - 1) * 2.48,
          y: 2.09 + ISO20.height * (k + 0.5),
          z: -8.11 + i * 6.17,
          tank:
            pattern % 3 === 0
              ? (i + j) % 2 === 0
              : pattern % 3 === 1
                ? i !== 1 && k === 0
                : j === 1 || (k === 0 && i === 2),
          color: rare
            ? [0xc39959, 0xb28443, 0x987143][j]
            : containerPaint[Math.floor(rand() * containerPaint.length)],
        })
    }
  for (const c of result) if (c.tank) c.color = rare ? 0xf3cd80 : c.x > 0 ? 0xd7deda : 0xece6dd
  return result
}
// Both passes read the same manifest. A load never changes colour, type
// or starting position when it breaks free of its deck.
const loads = Array.from({ length: 12 }, (_, i) => [manifest(false, i), manifest(true, i)])
export const deckLoad = (id: number, rare: boolean) => loads[id % loads.length][Number(rare)]
export function container() {
  const m = new Model()
  freightBox(m, [0, 0, 0], 0xffffff)
  return m.geometry()
}

// The stern is the first elevation seen by an overtaking pilot. Hand wheels,
// inspection hatches, coiled lines and the drip rail sit proud of its plating.
function transom(m: Model, rare: boolean, style: number) {
  const z = SHIPS.tanker.length
  const pale = rare ? 0xeee3c3 : 0xd6d5c9,
    guard = 0x5a6260,
    rubber = 0x202526
  const whiteMetal = 0xbabcb4,
    liner = 0x363b3a
  for (const side of sides) {
    const x = side * 1.958
    for (const j of sides) {
      m.box(whiteMetal, [x + j * 0.477, 3.134, 13.446], [0.046, 1.72, 0.063])
      m.box(whiteMetal, [x, 3.134 + j * 0.835, 13.446], [0.971, 0.059, 0.063])
      for (const k of [-1, 1])
        m.box(0x535958, [x + side * 0.502, 3.14 + 0.475 * j + 0.05 * k, 13.47], [0.166, 0.05, 0.06])
    }
    for (let i = 0; i < 3; i++) {
      const d = 1.347 + i * 1.279
      m.box(0x57574b, [side * d, 1.524, z + 0.016], [0.015, 0.677, 0.015])
    }
    m.box(0x485354, [x, 3.492, 13.447], [0.514, 0.496, 0.039])
    m.box(0x222d32, [x, 3.49, 13.461], [0.422, 0.384, 0.049])
    m.box(0x737d7b, [x, 3.62, 13.49], [0.38, 0.037, 0.008])
    m.torus(0x434b49, [x, 2.949, 13.551], 0.137, 0.017, undefined, TAU, 14)
    m.rod(metal, [x, 2.949, 13.455], [x, 2.949, 13.573], 0.026)
    for (let i = 0; i < 4; i++) {
      const a = i * PI * 0.5
      m.rod(guard, [x, 2.949, 13.538], [x + Math.cos(a) * 0.138, 2.949 + Math.sin(a) * 0.138, 13.554], 0.009)
    }
    m.box(whiteMetal, [x, 4.131, 13.567], [1.313, 0.068, 0.535], [0.126, 0, 0])
    m.box(guard, [x, 2.173, 13.565], [1.238, 0.076, 0.479])
    m.box(whiteMetal, [side * 3.044, 3.13, 13.384], [0.062, 2.58, 0.087])
    m.rod(orange, [side * 2.81, 2.18, 13.404], [side * 2.81, 4.42, 13.404], 0.032)
    m.box(0x242926, [side * 2.81, 4.117, 13.47], [0.329, 0.197, 0.126])
    m.box(0xb9af85, [side * 2.81, 4.118, 13.533], [0.283, 0.126, 0.03])
    for (let i = 0; i < 3; i++) {
      const hx = side * (0.31 + 0.58 * i)
      m.torus(guard, [hx, 3.711, 13.399], 0.126, 0.023, undefined, TAU, 18)
      m.rod(0x263138, [hx, 3.711, 13.39], [hx, 3.711, 13.404], 0.107, 0.107, 16)
    }
    for (let i = 0; i < 4; i++) {
      const a = i * PI * 0.5 + 0.44
      const x = side * 2.59 + 0.3 * Math.cos(a),
        y = 4.93 + 0.3 * Math.sin(a)
      m.rod(
        pale,
        [x + 0.062 * Math.sin(a), y - 0.062 * Math.cos(a), 13.723],
        [x - 0.062 * Math.sin(a), y + 0.062 * Math.cos(a), 13.723],
        0.078,
      )
    }
    {
      m.torus(rubber, [side * 3.435, 1.074, z + 0.083], 0.388, 0.126, undefined, TAU, 22)
      m.torus(guard, [side * 3.435, 1.074, z + 0.205], 0.374, 0.015, undefined, TAU, 24)
      for (const j of [0, 1])
        m.rod(guard, [side * 3.435, 1.51, z + 0.115], [side * (3.23 + j * 0.402), 1.952, z - 0.124], 0.028)
    }
    m.box(0x85887d, [side * 0.37, 2.897, 13.459], [0.735, 1.059, 0.116])
    for (let i = 0; i < 10; i++)
      m.box(0x313b39, [side * 0.355, 2.467 + i * 0.094, 13.529], [0.637, 0.052, 0.05], [0.43, 0, 0])
    for (let i = 0; i < 8; i++) {
      const a = i * 1.138 + side
      const center = side * (2.01 + 0.055 * Math.cos(a))
      m.torus(
        i % 3 ? 0x716349 : 0x988465,
        [center, 1.975 + i * 0.042, 14.683],
        0.368 + 0.033 * Math.sin(a),
        0.027,
        [PI / 2, 0, 0],
        TAU,
        18,
      )
    }
    for (let j = 0; j < 4; j++)
      m.box(j % 2 ? rubber : pale, [side * 4.052, 0.55 + j * 0.187, z + 0.014], [0.232, 0.052, 0.03])
    m.box(0x71746b, [side * 3.858, 1.065, z + 0.01], [0.032, 1.26, 0.036])
    m.rod(0x524f49, [side * 2.683, 0.87, z + 0.01], [side * 2.683, 1.97, z + 0.01], 0.022)
    m.rod(guard, [side * 2.683, 1.976, z], [side * 2.683, 1.976, z - 0.71], 0.02)
    for (let i = 0; i < 4; i++) {
      const x = side * (2.055 + i * 0.195)
      m.box(guard, [x, 0.532, z + 0.019], [0.167, 0.086, 0.062])
    }
  }
  for (const x of [0.94, 1.23]) m.rod(guard, [x, 1.849, 14.988], [x, 3.306, 14.988], 0.016)
  for (let j = 0; j < 4; j++) {
    m.box(metal, [1.085, 2.113 + j * 0.31, 14.988], [0.326, 0.037, 0.037])
  }
  m.box(liner, [0, 0.413, z + 0.021], [5.139, 0.071, 0.044])
  // A raised registration on the aft plating. The lettering uses flat
  // strokes, so it can share the hull's material, weathering and shadows.
  function paint(x: number, w: number, y: number, h: number, pts: number[][]) {
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1],
        [x1, y1] = pts[i]
      const a = w * (x1 - x0),
        b = h * (y1 - y0)
      m.box(
        pale,
        [x + (w * (x1 + x0)) / 2, y + (h * (y1 + y0)) / 2, z + 0.023],
        [Math.hypot(a, b) + 0.012, 0.032, 0.016],
        [0, 0, Math.atan2(b, a)],
      )
    }
  }
  const y = 1.274
  const glyph = (x: number, ...pts: number[][]) => paint(x, 0.175, y, 0.241, pts)
  glyph(-0.739, [0, 1], [1, 1])
  glyph(-0.739, [0.5, 1], [0.5, 0])
  glyph(-0.469, [0, 0], [0, 1], [0.5, 0.39], [1, 1], [1, 0])
  glyph(
    -0.177,
    [0.97, 0.84],
    [0.83, 0.991],
    [0.237, 1],
    [0, 0.826],
    [0, 0.147],
    [0.164, 0],
    [0.79, 0],
    [0.99, 0.12],
    [0.99, 0.49],
    [0.499, 0.49],
  )
  glyph(0.092, [0, 0.438], [0.594, 0.438])
  glyph(0.286, [0.78, 0], [0.78, 1], [0, 0.26], [0.981, 0.26])
  if (rare) glyph(0.562, [0, 1], [1, 1], [0.335, 0])
  else if (style === 1)
    glyph(
      0.562,
      [0.04, 0.82],
      [0.21, 1],
      [0.72, 1],
      [0.96, 0.84],
      [0.96, 0.69],
      [0, 0.08],
      [0, 0.022],
      [1, 0.022],
    )
  else if (style === 2)
    glyph(
      0.562,
      [0, 0.15],
      [0.13, 0],
      [0.78, 0],
      [1, 0.15],
      [1, 0.46],
      [0.83, 0.63],
      [0, 0.63],
      [0.06, 1],
      [1, 1],
    )
  else glyph(0.562, [0.16, 0.804], [0.529, 1], [0.529, 0])
  m.box(guard, [0, 0.863, z + 0.019], [1.027, 0.016, 0.019])
}
/** A coastal deck carrier. Beam and waterline are also used by collision and spray. */
export function cargo(m: Model, rare: boolean, style: number) {
  const def = SHIPS.tanker
  const color = rare ? 0x99723f : [0x253b40, 0x464740, 0x613630][style]
  const freeboard = style === 2 ? 0x50403a : rust
  shipHull(m, def.length * 2, def.width * 2, 1.875, color, freeboard, 1.47)
  m.box(0x525d5b, [0, 1.984, -1.96], [7.77, 0.204, 19.34])
  m.box([0xb5b7af, 0xbeb8aa, 0xaebaaf][style], [0, 3.128, 10.44], [6.13, 2.53, 5.7])
  m.box(0x52595b, [0, 4.39, 10.35], [7.42, 0.17, 6.61])
  m.box(white, [0, 4.51, 10.35], [7.47, 0.16, 6.67])
  bridgeDeck(m, 4.59, 9.53, style === 2 ? 5.65 : 6.514, 3.34, 2.49, [10, 8, 7][style])
  const funnel = [orange, 0x3e6265, 0xd7ccab][style]
  const stacks = style === 2 ? [-2.03, 2.03] : [style === 1 ? -1.87 : 1.9]
  for (const x of stacks) {
    const w = style === 2 ? 0.83 : 1.4,
      h = [3.62, 3.93, 3.12][style]
    m.box(funnel, [x, 4.59 + h * 0.5, 12.27], [w, h, 1.01])
    m.box(navy, [x, 4.59 + h, 12.27], [w + 0.15, 0.62, 1.16])
    m.box(style === 2 ? 0x962e24 : white, [x, 4.04 + h, 12.27], [w + 0.027, 0.16, 1.047])
    for (const d of sides) {
      const u = x + d * w * 0.211
      m.cylinder(0x343634, [u, 5.046 + h, 12.27], 0.155, 0.169, 0.357, undefined, 10)
      m.cylinder(0x191d1d, [u, 5.216 + h, 12.27], 0.119, 0.122, 0.035, undefined, 10)
    }
    for (let i = 0; i < 4; i++) m.box(0x303834, [x, 5 + i * 0.125, 12.787], [w * 0.65, 0.057, 0.046])
  }
  mast(m, 0, 7.16, 9.89, [4.46, 3.87, 5.06][style])
  const aerial = style === 1 ? 1.65 : -1.53
  m.cylinder(white, [aerial, 7.6, 9.65], 0.47, 0.49, 0.72, undefined, 14)
  if (style === 1) m.orb(white, [aerial, 7.958, 9.65], [0.471, 0.431, 0.471], undefined, 12)
  else m.box(white, [aerial, 8.061, 9.65], [1.48, 0.21, 0.24])
  if (style !== 0) {
    const x = style === 2 ? 0 : 2.17
    m.box(0x7e8782, [x, 4.771, 12.135], [1.89, 0.35, 0.895])
    m.rod(white, [x - 0.738, 5.242, 12.135], [x + 0.738, 5.242, 12.135], 0.368, 0.368, 12)
    for (const j of sides)
      m.rod(tar, [x + j * 0.489, 5.242, 12.135], [x + j * 0.531, 5.242, 12.135], 0.38, 0.38, 12)
  }
  for (const s of sides) {
    rail(m, s * 4.21, 1.94, 1.26, 24.79)
    rail(m, s * 3.68, 4.63, 10.33, 6.57)
    for (let i = 0; i < 6; i++) fender(m, s * 4.47, 1.13, -9.1 + 4.11 * i, 0.391)
    m.box(0x3f4647, [s * 1.958, 3.147, 13.312], [1.145, 1.91, 0.082])
    m.box(0x797e7b, [s * 1.958, 3.131, 13.381], [1.03, 1.81, 0.08])
    m.torus(orange, [s * 2.59, 4.93, 13.723], 0.298, 0.076, undefined, TAU, 16)
    m.rod(metal, [s * 2.75, 2.2, 13.94], [s * 2.75, 4.55, 13.94], 0.027)
    m.cylinder(tar, [s * 2.92, 2.29, 13.57], 0.141, 0.16, 0.58)
    m.cylinder(metal, [s * 2.92, 2.61, 13.57], 0.19, 0.19, 0.06)
    for (let i = 0; i < 3; i++) {
      const x = s * (0.31 + 0.58 * i)
      m.cylinder(navy, [x, 3.711, 13.298], 0.118, 0.118, 0.182, [PI / 2, 0, 0], 12)
    }
    for (let i = 0; i < 4; i++)
      m.box(0x9f704c, [s * (2.088 + 0.41 * i), 0.893, def.length + 0.011], [0.054, 0.135 + 0.173 * i, 0.04])
  }
  for (let i = -5; i <= 5; i++) m.box(metal, [i * 0.71, 5.075, 13.58], [0.036, 0.97, 0.036])
  for (const h of [5.04, 5.52]) m.box(white, [0, h, 13.58], [7.137, 0.039, 0.036])
  transom(m, rare, style)
}

export function houseboat(style = 0) {
  const m = new Model(),
    light: number[] = []
  // Tag only the rice-paper diffusers and screens in this one merged mesh.
  // The same attributes drive the planar reflection, so the lanterns follow
  // every wave and roll with the hull during a collision.
  function shadeLight(kind: number, build: () => void) {
    const start = m.vertexCount
    build()
    while (light.length < start) light.push(0)
    while (light.length < m.vertexCount) light.push(kind)
  }
  function lantern(x: number, y: number, z: number) {
    shadeLight(2, () =>
      m.surface(shade, 10, 6, (u, v) => {
        const radius = 0.071 + 0.046 * Math.sin(PI * v) ** 0.64
        return [x + radius * Math.sin(u * TAU), y + 0.318 * (v - 0.5), z + radius * Math.cos(u * TAU)]
      }),
    )
    for (const side of sides) m.cylinder(tar, [x, y + 0.172 * side, z], 0.073, 0.073, 0.036, undefined, 9)
    m.rod(tar, [x, y + 0.179, z], [x, 2.74, z - 0.032], 0.008)
  }
  const roof = [navy, 0x534a41, 0x496054][style],
    shade = [0x9c4230, 0xe1cead, 0xaa5d3e][style]
  shipHull(m, 11.97, 2.86, 0.85, [0x4e483b, 0x344755, 0x372b2a][style], 0x362f2b)
  m.box(0x513931, [0, 1.82, 0.59], [2.39, 1.814, 8.22])
  shadeLight(1, () => m.box(0xbab49d, [0, 2.02, 0.59], [2.411, 1.1, 8.25]))
  for (const h of [1.48, 1.955, 2.483]) {
    m.box(oak, [0, h, 4.746], [2.42, 0.033, 0.04])
    for (const d of sides) m.box(oak, [d * 1.211, h, 0.59], [0.036, 0.039, 8.269])
  }
  m.box(0x4e4230, [0, 2.603, 0.59], [2.661, 0.138, 8.522])
  m.box(0x71513b, [0, 1.287, 4.711], [2.416, 0.094, 0.043])
  m.box(0x4a392f, [0, 1.034, 4.791], [2.519, 0.16, 0.29])
  m.box(0x74604d, [0, 0.938, 5.391], [2.317, 0.071, 0.892])
  for (let i = -8; i <= 8; i++) m.box(0x4c4337, [i * 0.133, 0.975, 5.405], [0.008, 0.009, 0.815])
  for (const d of sides) {
    m.box(metal, [d * 1.21, 1.126, 5.293], [0.036, 0.037, 1.196])
    m.box(metal, [d * 1.21, 0.993, 5.867], [0.036, 0.312, 0.036])
  }
  m.box(roof, [0, 2.77, 0.59], [2.79, 0.134, 8.94])
  if (style === 2)
    for (const s of sides) m.box(roof, [s * 0.693, 2.907, 0.59], [1.44, 0.069, 8.983], [0, 0, -s * 0.196])
  else if (style === 1) {
    m.box(0x91938f, [0, 2.877, 2.836], [1.062, 0.289, 0.881])
    m.cylinder(white, [0, 3.123, 2.836], 0.276, 0.292, 0.218)
  }
  for (let j = 0; j < 13; j++) m.box(0x574436, [(j - 6) * 0.181, 2.012, 4.73], [0.029, 1.122, 0.048])
  for (const s of sides) {
    rail(m, s * 1.27, 0.93, 0.34, 8.26, 0.33)
    for (let j = 0; j < 11; j++) {
      const z = j * 0.792 - 3.37
      m.box(oak, [s * 1.228, 2.011, z], [0.077, 1.157, 0.056])
      lantern(s * 1.303, 2.44, z)
      if (j < 10)
        for (let k = 1; k < 4; k++) m.box(oak, [s * 1.215, 1.987, z + k * 0.198], [0.026, 0.978, 0.014])
    }
    for (let j = 0; j < 4; j++) fender(m, s * 1.389, 0.59, -2.7 + 2.16 * j, 0.197)
    m.box(0x55443a, [s * 0.42, 2.011, 4.746], [0.038, 1.18, 0.082])
  }
  m.box(0x383d35, [0, 1.794, 4.773], [0.685, 1.685, 0.074])
  m.torus(orange, [-0.74, 1.694, 4.828], 0.267, 0.067)
  for (let k = 0; k < 4; k++)
    m.torus(white, [-0.74, 1.694, 4.828], 0.267, 0.0685, [0, 0, k * PI * 0.5 + 0.6], 0.319, 5)
  m.box(0x282624, [0, 2.172, 4.823], [0.508, 0.483, 0.029])
  shadeLight(1, () => m.box(0x91897d, [0, 2.167, 4.84], [0.42, 0.389, 0.017]))
  m.box(metal, [0.244, 1.668, 4.854], [0.034, 0.21, 0.054])
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.45
    m.box(style === 1 ? 0x532a23 : navy, [x, 2.491, 4.803], [0.441, 0.411, 0.033])
    lantern(x, 2.49, 4.912)
  }
  for (const side of sides) {
    m.rod(tar, [side * 0.756, 0.5, 5.641], [side * 0.756, 0.5, 6.04], 0.113, 0.093, 10)
    m.torus(tar, [side * 0.898, 0.666, 5.99], 0.212, 0.064, undefined, TAU, 14)
    m.rod(metal, [side * 1.064, 0.974, 5.874], [side * 0.898, 0.847, 6.02], 0.019)
  }
  const g = m.geometry()
  while (light.length < m.vertexCount) light.push(0)
  g.setAttribute('cabinLight', new Float32BufferAttribute(light, 1))
  return g
}
export function treasure(m: Model) {
  shipHull(m, 7.25, 2.83, 0.934, 0x734535, tar, 0.51, true)
  m.cylinder(oak, [0, 3.32, 0], 0.049, 0.087, 5.07)
  m.rod(oak, [-1.96, 5.57, 0], [1.96, 5.57, 0], 0.061)
  m.surface(0xe9dfc9, 20, 26, (u, v) => [
    3.7 * (u - 0.5),
    1.64 + 3.91 * v,
    -0.83 * Math.sin(v * PI) * (1 - 0.3 * (u - 0.5) ** 2) + 0.03 * Math.cos(u * 53),
  ])
  for (const s of sides) {
    m.rod(0x645045, [s * 1.13, 1.15, 1.63], [s * 1.74, 5.57, 0], 0.016)
    rail(m, s * 1.16, 0.95, 0.19, 3.08, 0.47, brass)
    m.box(oak, [s * 0.53, 1.26, 1.5], [0.82, 0.62, 0.64])
    for (const d of sides) m.box(brass, [s * 0.53 + d * 0.288, 1.26, 1.5], [0.039, 0.64, 0.66])
  }
  m.surface(0x9b4830, 20, 16, (u, v) => {
    const a = u * TAU
    return [
      0.694 * Math.cos(a) * v,
      3.63 + 0.694 * Math.sin(a) * v,
      -0.857 + 0.138 * Math.sin(a) ** 2 * v * v,
    ]
  })
}
export function gondola(m: Model, moored = false, style = 0) {
  const upholstery = [0x703632, 0x33424a, 0x473c38][style]
  function side(u: number, h: number, s: number): Vec {
    const f = (u - 0.5) * 2,
      offset = Math.sin(u * PI) * 0.107
    return [
      offset + s * 0.719 * (1 - f * f) ** 0.816 * (0.854 + 0.146 * h),
      -0.138 + 0.602 * h + f ** 4 * (0.32 + 0.39 * h),
      f * 5.425,
    ]
  }
  for (const s of sides) {
    m.surface(tar, 48, 4, (u, h) => side(u, h, s))
    m.surface(oak, 48, 1, (u, h) => side(u, h * 0.09 + 0.8, s))
    m.surface(0x24211b, 48, 2, (u, v) => side(u, 0.984, s * (1 - v * 0.11)))
  }
  m.surface(0x3d3331, 48, 1, (u, v) => side(u, 0.568, v * 2 - 1))
  for (const s of sides) {
    m.rod(metal, [0, 0.67, 5.03 * s], [0, 1.37, 5.34 * s], 0.076, 0.043)
    m.round(upholstery, [0.05, 0.526, s * 0.818], [1.212, 0.337, 0.471], 0.08)
    m.round(upholstery, [0.05, 0.759, s * 1.002], [1.086, 0.338, 0.094], 0.025, [0.111 * s, 0, 0])
    for (const d of sides) {
      m.rod(brass, [0.05 + d * 0.521, 0.57, s * 1.002], [0.05 + d * 0.521, 0.942, s * 1.025], 0.021)
      m.orb(brass, [0.05 + d * 0.521, 0.95, s * 1.025], [0.043, 0.059, 0.043], undefined, 7)
    }
  }
  m.rod(oak, [-1.73, 0.114, 4.51], [0.69, 1.438, 2.01], 0.045, 0.035)
  for (let j = 0; j < 6; j++) m.box(metal, [0, 1.08 + 0.067 * j, -5.389], [0.076, 0.03, 0.42])
  if (moored) return
  // The gondolier stands on the stern platform, on the port side of the oar.
  for (const s of sides)
    m.rod(0x242527, [0.16 * s, 0.58, 2.58 + 0.25 * s], [0.053 * s, 1.29, 2.65], 0.076, 0.1)
  m.orb(style === 2 ? 0x7e3730 : 0x353f4a, [0, 1.56, 2.71], [0.221, 0.397, 0.153], [0.17, 0, 0])
  for (let i = 0; i < 6; i++) m.orb(white, [0, 1.35 + 0.073 * i, 2.67 + i * 0.012], [0.201, 0.024, 0.143])
  m.orb(0xa17c62, [0, 2.035, 2.746], [0.123, 0.138, 0.123])
  m.cylinder(0xb89b5f, [0, 2.121, 2.746], 0.218, 0.223, 0.032)
  m.cylinder(0x8d7142, [0, 2.163, 2.746], 0.135, 0.154, 0.106)
  for (const s of sides)
    m.rod(0x465059, [s * 0.172, 1.78, 2.748], [0.387 + s * 0.169, 1.357, 2.38 - s * 0.228], 0.075, 0.045)
}
