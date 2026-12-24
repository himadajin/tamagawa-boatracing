import type { Group } from 'three'
import { FEEDER } from '../game/landmarks'
import { randomStream } from '../game/math'
import { Model, PI, panel, type Vec } from './geometry'
import { containerPaint, ISO20, rail } from './marine'
import { finishModel, applyDecals } from './materials'

// Two original cargo variants, based on the principal dimensions of a
// Sietas 178 feeder. All ordinates are relative to the loaded waterline.
const sides = [-1, 1],
  { length, depth, draft, beam } = FEEDER
const aft = length / 2,
  half = beam / 2,
  deck = depth - draft
const white = 0xcbccc3,
  shaded = 0x9aa097,
  railPaint = 0xb3b4ac,
  silver = 0x8b918f
const navy = 0x30393a,
  glass = 0x203337,
  dark = 0x282c2c,
  rust = 0x854d38,
  ochre = 0xbd8f48
const water = 0x6e5945,
  boot = 0x72392b,
  orange = 0xbd531a

function shell(m: Model, paint: number) {
  // The counter is carried by the shoulders above the propeller aperture.
  // The design waterline terminates forward of the aft edge of the deck.
  const stations = [
    [-aft, 0.02, 0.038, 0.044, 3.82],
    [-80, 0.8, 1.7, 3.99, 3.43],
    [-74, 2.36, 4.11, 7.32, 2.6],
    [-69, 4.64, 6.64, 9.46, 1.82],
    [-62, 7.97, 9.39, 11.6, 0.8],
    [-53, 10.89, 11.65, 12.82, 0.16],
    [-41, 12.48, 13.18, half, 0],
    [-33, 12.65, half, half, 0],
    [31, 12.65, half, half, 0],
    [49, 12.1, half, half, 0],
    [60, 10.67, 13.12, half, 0.08],
    [67, 8.27, 12.58, 13.31, 0.21],
    [73, 4.63, 11.06, 12.84, 0.35],
    [78, 2.2, 8.935, 12.28, 0.47],
    [82, 1.01, 5.74, 11.46, 0.57],
    [aft, 0.76, 3.69, 10.84, 0.63],
  ]
  const tiers = [-draft, -5.43, -2.3, -0.12, 0.38, 0.782, 1.041, 2.461, deck - 0.26, deck]
  const finish = [boot, boot, boot, water, boot, 0x343531, paint, paint, paint]
  function at(j: number, height: number, s: number): Vec {
    const [z, base, line, breadth, sheer] = stations[j]
    const bow = Math.max(0, (-56 - z) / (aft - 56))
    const rise = Math.max(0, (z - 66) / (aft - 66))
    const above = Math.max(0, height / deck)
    const below = Math.max(-height / draft, 0)
    const flare = Math.max(0, Math.min(1, above * 1.44))
    const w =
      height <= 0 ? line + (base - line) * below ** 1.62 : line + (breadth - line) * (1 - (1 - flare) ** 2.67)
    return [
      w * s,
      height + above * sheer,
      z + bow * (1 - above) * 3.75 - rise * (2.62 * (1 - flare) ** 2 + 4.82 * below),
    ]
  }
  const end = stations.length - 1
  for (const s of sides) {
    for (let i = 0; i < tiers.length - 1; i++)
      m.surface(finish[i], end, 1, (u, v) => at(Math.round(u * end), tiers[i + v], s))
    for (let q = 0; q < end; q++) {
      const a = at(q, deck, s),
        b = at(q + 1, deck, s)
      m.rod(0x535853, a, b, 0.112, 0.114, 6)
      if (q > 5 && q < 12)
        m.rod(railPaint, [a[0], a[1] + 1.04, a[2]], [b[0], b[1] + 1.04, b[2]], 0.063, 0.063, 5)
    }
  }
  for (const j of [0, end])
    for (let i = 0; i < finish.length; i++) {
      m.quad(
        finish[i],
        at(j, tiers[i], -1),
        at(j, tiers[i], 1),
        at(j, tiers[i + 1], 1),
        at(j, tiers[i + 1], -1),
      )
    }
  m.surface(0x5c615c, end, 1, (u, v) => at(Math.round(u * end), deck, 2 * v - 1))
  m.surface(boot, end, 1, (u, v) => at(Math.round(u * end), -draft, 2 * v - 1))
  m.orb(boot, [0, -3.64, -79.6], [1.66, 2.37, 4.42])
  for (const s of sides) {
    // Hawse pipes, fairleads, topsides and hull datum marks.
    m.cylinder(dark, [s * 6.677, 4.79, -74.563], 0.786, 0.759, 1.151, [0, 0, PI / 2], 16)
    m.rod(silver, [s * 7.11, 5.28, -74.3], [s * 6.63, 3.91, -74.83], 0.151, 0.162)
    for (let j = 0; j < 23; j++) {
      const z = -34 + 3.781 * j
      m.box(railPaint, [s * 13.31, 4.95, z], [0.079, 1.14, 0.079])
      if (j % 2 === 0) m.box(s === 1 ? 0x3e5258 : 0x2e4048, [s * 13.4, 4.06, z], [0.081, 0.146, 0.92])
    }
    m.detail(() => {
      for (let i = 0; i < 15; i++)
        m.box(white, [s * 13.413, 0.042 + i * 0.206, -26.2], [0.044, 0.089, i % 5 === 0 ? 0.331 : 0.125])
      m.torus(white, [s * 13.418, 1.238, 0], 0.186, 0.024, [0, PI / 2, 0])
      m.box(white, [s * 13.425, 1.238, 0], [0.025, 0.044, 1.09])
      for (let i = 0; i < 6; i++) m.box(white, [s * 13.413, 1.63 - i * 0.133, 0.65], [0.032, 0.032, 0.25])
    })
  }
  const y = deck + 0.61
  m.box(0x333736, [0, y, aft - 0.12], [21.64, 0.34, 0.413])
  m.box(paint, [0, y + 0.578, aft - 0.09], [21.23, 1.03, 0.202])
  m.box(railPaint, [0, y + 1.16, aft - 0.126], [21.49, 0.18, 0.39])
  for (const s of sides) {
    for (const x of [4.63, 7.24, 9.51]) {
      m.box(0x1b2426, [s * x, y + 0.604, aft + 0.046], [1.19, 0.511, 0.134])
      m.rod(0x78604d, [s * x, y + 0.376, aft + 0.097], [s * x, y + 0.295, aft + 0.097], 0.26, 0.29)
      for (const j of sides) m.cylinder(navy, [s * (x + 0.26 * j), y + 0.682, 82.813], 0.261, 0.29, 1.66)
    }
    for (let i = 0; i < 5; i++)
      m.box(railPaint, [s * (2.29 + 1.94 * i), y + 1.47, aft - 0.14], [0.056, 0.61, 0.058])
    for (const h of [1.42, 1.77]) m.box(railPaint, [s * 6.29, y + h, aft - 0.14], [8.36, 0.047, 0.049])
    m.box(ochre, [s * 10.37, y + 0.387, aft - 0.06], [0.39, 0.84, 0.271])
  }
}

// Recessed decks with overhanging catwalks and bridge wings. Variation
// follows the cabins, rather than one unbroken ribbon of windows.
function deckhouse(m: Model, paint: number) {
  const base = 6.84,
    z = 58.3
  m.box(0x838984, [0, 5.63, z], [21.947, 2.41, 19.32])
  m.box(white, [0, 13.951, z], [17.61, 14.27, 14.24])
  for (let i = 0; i < 5; i++) {
    const y = base + 2.83 * i
    const casing = i < 2 ? 10.64 : 9.986
    m.box(shaded, [0, y, z], [2 * casing, 0.219, 16.86])
    m.box(0x586461, [0, y - 0.129, z], [2 * casing - 0.15, 0.11, 16.61])
    for (const s of sides) {
      const edge = z + 7.143 * s
      m.box(white, [0, y + 0.047, z + s * 8.409], [2 * casing + 0.016, 0.29, 0.119])
      for (let j = -4; j <= 4; j++) {
        const x = j * 1.836
        const isDoor = j === -3 && s > 0
        const service = j === 2 && i < 2
        if (isDoor) {
          m.box(0x848c87, [x, y + 1.19, edge], [0.917, 2.23, 0.091])
          m.box(white, [x, y + 1.134, edge + 0.054], [0.716, 1.983, 0.041])
          m.cylinder(glass, [x, y + 1.641, edge + 0.091], 0.167, 0.171, 0.11, [PI / 2, 0, 0])
        } else if (service) {
          m.box(0x445354, [x, y + 1.55, edge], [1.497, 1.527, 0.12])
          for (let v = 0; v < 7; v++)
            m.box(silver, [x, y + 0.85 + 0.2 * v, edge + 0.081 * s], [1.48, 0.064, 0.092])
        } else {
          const w = j === 1 || i >= 3 ? 0.93 : 0.69
          m.box(0x788080, [x, y + 1.528, edge], [w + 0.146, 1.17, 0.102])
          m.box(glass, [x, y + 1.548, edge + s * 0.073], [w, 0.966, 0.066])
          m.box(0x4b575a, [x, y + 1.843, edge + s * 0.111], [w - 0.041, 0.294, 0.023])
        }
      }
      for (let j = 0; j < 5; j++) {
        m.box(j === 0 ? shaded : glass, [s * 8.814, y + 1.53, z + 2.291 * (j - 2)], [0.106, 0.887, 0.716])
      }
      const x = s * (casing - 0.108)
      rail(m, x, y + 0.181, z, 16.33, 0.936, white, 2.11)
      m.box(white, [x, y + 1.39, z - 7.55], [0.164, 2.851, 0.121])
      m.box(shaded, [x, y + 1.39, z + 7.63], [0.13, 2.811, 0.134])
      // Stair landings are carried on the outer edge of the galleries.
      const step = z + 1.79 * (i % 2 ? 1 : -1)
      m.box(0x566464, [x + s * 0.66, y + 1.399, step], [1.07, 0.186, 4.652], [(i % 2 ? 1 : -1) * 0.644, 0, 0])
      m.rod(
        white,
        [x + s * 1.18, y + 1.041, step + (i % 2 ? 1.86 : -1.86)],
        [x + s * 1.18, y + 3.922, step + (i % 2 ? -1.86 : 1.86)],
        0.056,
      )
    }
    m.detail(() => {
      for (const v of [0.589, 1.116]) m.box(white, [0, y + v, z + 8.382], [2 * casing, 0.053, 0.052])
      for (let k = -6; k <= 6; k++) m.box(white, [k * 1.55, y + 0.616, z + 8.39], [0.043, 1.138, 0.044])
    })
  }
  m.box(0x606969, [0, 20.987, z], [26.64, 0.454, 7.96])
  m.box(white, [0, 21.644, z], [26.58, 1.123, 7.93])
  m.box(white, [0, 22.702, z], [15.85, 2.137, 7.586])
  m.box(glass, [0, 22.878, z], [26.54, 1.446, 7.327])
  for (const s of sides) {
    for (let j = -10; j <= 10; j++) {
      m.box(white, [j * 1.297, 22.796, z + s * 3.747], [0.112, 1.56, 0.312])
      if (j < 10)
        m.box(
          j % 3 === 0 ? 0x404f54 : 0x586466,
          [j * 1.297 + 0.642, 23.232, z + s * 3.682],
          [1.13, 0.447, 0.062],
        )
    }
    for (let j = -2; j <= 2; j++) m.box(white, [s * 13.29, 22.89, z + j * 1.632], [0.163, 1.523, 0.161])
    m.rod(shaded, [s * 8.76, 18.05, z + 2.87], [s * 12.89, 20.99, z + 2.87], 0.187, 0.32, 6)
    m.box(s > 0 ? 0x395a41 : 0x8f3028, [s * 13.286, 21.87, z - 2.67], [0.21, 0.393, 0.577])
  }
  m.box(navy, [0, 23.619, z], [26.79, 0.234, 8.13])
  m.box(white, [0, 23.827, z], [26.776, 0.241, 8.11])
  for (const s of sides) {
    const x = s * 7.61
    m.cylinder(shaded, [x, 24.391, z], 0.322, 0.496, 1.16)
    m.orb(white, [x, 25.204, z], [0.819, 0.892, 0.819])
    for (const p of [8.8, 10.94, 12.28]) {
      const h = p === 10.94 ? 2.86 : 1.773
      m.rod(0x62655d, [s * p, 23.89, z + 1.84], [s * p, 23.89 + h, z + 1.84], 0.041, 0.022)
    }
    m.rod(white, [s * 1.47, 23.928, z - 2.48], [s * 0.581, 30.147, z - 2.48], 0.177, 0.121)
    m.rod(0x717f78, [s * 1.31, 24.327, z - 0.61], [s * 0.457, 30.141, z - 2.42], 0.078, 0.071)
  }
  m.cylinder(silver, [0, 28.828, z - 2.48], 0.106, 0.221, 9.73)
  for (const h of [26.174, 28.769, 30.216, 31.54]) {
    m.box(white, [0, h, z - 2.48], [4.168 - (h - 26) * 0.337, 0.131, 0.196])
    m.cylinder(railPaint, [0, h + 0.2, z - 2.48], 0.258, 0.288, 0.464)
  }
  // Exhaust uptakes, blast screen and fouling next to the pipe outlets.
  const x = 5.93,
    a = 69.97
  m.box(0xa2a6a0, [x, 11.78, a], [4.56, 13.221, 5.514])
  m.box(navy, [x, 17.986, a], [4.723, 0.746, 5.698])
  m.round(paint, [x, 21.337, a], [4.486, 6.454, 5.376], 0.38)
  m.round(0x2a3031, [x, 24.752, a], [4.519, 1.732, 5.412], 0.301)
  for (const side of sides) {
    m.box(0x7f8177, [x, 16.568, a + side * 2.76], [3.864, 2.29, 0.12])
    for (let i = 0; i < 8; i++)
      m.box(0x485251, [x, 15.657 + i * 0.26, a + side * 2.852], [3.663, 0.117, 0.052])
    m.box(white, [x, 22.15, a + side * 2.697], [4.21, 0.621, 0.092])
    m.box(white, [x, 21.502, a + side * 2.697], [4.21, 0.152, 0.091])
    m.box(white, [x + side * 2.26, 22.15, a], [0.053, 0.621, 4.836])
    for (const q of sides) {
      const h = 1.91 + q * 0.221
      m.cylinder(
        dark,
        [x + side * 0.872, 25 + h * 0.5, a + q * 0.956],
        q === 1 ? 0.611 : 0.339,
        0.466,
        h,
        undefined,
        11,
      )
      m.cylinder(
        0x464c49,
        [x + side * 0.872, 25 + h - 0.16, a + q * 0.956],
        0.568,
        0.582,
        0.153,
        undefined,
        11,
      )
    }
  }
}

function rescue(m: Model) {
  // Stern free-fall boat. The davit is on centreline with a 35-degree slip.
  const angle = 0.611
  const point = (x: number, y: number, z: number): Vec => [
    x,
    10.75 + y * Math.cos(angle) - z * Math.sin(angle),
    80.93 + z * Math.cos(angle) + y * Math.sin(angle),
  ]
  m.orb(orange, point(0, 0, 0), [1.2, 1.155, 3.285], [angle, 0, 0], 18)
  m.orb(0xca671f, point(0, 0.931, -0.74), [1.03, 0.886, 1.337], [angle, 0, 0], 14)
  m.box(navy, point(0, 1.366, 0.0), [1.366, 0.39, 0.577], [angle, 0, 0])
  m.box(white, point(0, 1.702, -0.491), [1.212, 0.121, 0.864], [angle, 0, 0])
  m.box(orange, point(0, 1.23, 0.333), [0.095, 0.641, 0.155], [angle, 0, 0])
  for (const s of sides) {
    m.box(orange, point(s * 0.626, -0.613, -0.531), [0.229, 0.36, 4.891], [angle, 0, 0])
    m.box(0x99472c, point(s * 1.076, -0.19, 0), [0.19, 0.109, 2.6], [angle, 0, 0])
    m.box(0xbe7943, [s * 1.49, 9.152, 80.2], [0.261, 0.462, 10.821], [angle, 0, 0])
    m.rod(ochre, [s * 1.48, 4.91, 76.16], [s * 1.48, 14.933, 76.16], 0.164)
    m.rod(silver, [s * 1.477, 5.033, 83.34], [s * 1.477, 12.854, 76.18], 0.113)
    m.rod(silver, [s * 1.49, 14.919, 76.16], [s * 1.49, 13.533, 80.52], 0.124)
    m.rod(navy, [s * 1.49, 14.719, 76.16], [s * 0.39, 11.647, 81.25], 0.044)
    const x = 9.447 * s
    m.box(shaded, [x, 7.244, 72.39], [3.162, 4.703, 6.232])
    for (let j = 0; j < 4; j++) m.box(navy, [x, 7.425 + j * 0.327, 75.513], [2.771, 0.19, 0.167])
    for (const dz of [-1.586, 1.371]) {
      m.rod(white, [x - 0.93, 10.024, 72.433 + dz], [x + 0.93, 10.024, 72.433 + dz], 0.423, 0.423, 12)
      for (const p of [-0.58, 0.58])
        m.rod(dark, [x + p, 9.642, 72.44 + dz], [x + p, 10.375, 72.44 + dz], 0.096)
    }
    m.torus(orange, [x, 6.731, 75.687], 0.338, 0.094)
    if (s === 1)
      for (let j = 0; j < 4; j++) {
        m.cylinder(0x555d5b, [-4.73, 8.322 + j * 0.862, 69.37], 1.15, 1.17, 0.821)
        m.cylinder(white, [-4.73, 8.692 + j * 0.862, 69.37], 1.21, 1.23, 0.188)
      }
  }
  m.box(ochre, [0, 14.96, 76.16], [3.23, 0.324, 0.429])
  m.box(silver, [0, 13.559, 80.525], [3.189, 0.287, 0.343])
  for (const j of [-1, 1]) {
    m.rod(navy, [j * 6.103, 5.587, 79.23], [j * 6.103, 8.27, 79.238], 0.14)
    m.box(white, [j * 6.103, 8.216, 79.238], [0.877, 0.257, 0.434])
  }
}
function forecastle(m: Model, paint: number) {
  m.box(paint, [0, 6.98, -68.946], [14.841, 2.683, 12.342])
  for (const s of sides) {
    rail(m, 7.293 * s, 8.337, -68.937, 12.12)
    m.rod(white, [7.294 * s, 8.31, -75.012], [0.107 * s, 8.693, -83.64], 0.09)
    m.rod(white, [7.294 * s, 9.38, -75.012], [0.107 * s, 9.727, -83.64], 0.057)
    for (let j = 0; j < 5; j++) {
      const p = j / 5
      const x = s * (7.29 - 7.27 * p),
        y = 8.31 + 0.383 * p,
        z = -75.012 - 8.628 * p
      m.box(white, [x, y + 0.521, z], [0.062, 1.121, 0.068])
    }
    m.rod(white, [s * 1.696, 8.26, -74.17], [0, 16.86, -75.1], 0.136, 0.061)
    m.rod(silver, [s * 5.993, 9.23, -70.993], [0, 17.822, -75.047], 0.039)
  }
  m.rod(white, [0, 7.74, -75.03], [0, 20.454, -75.03], 0.283, 0.107)
  for (const y of [14.243, 16.11, 18.717]) m.box(white, [0, y, -75.03], [4.19, 0.149, 0.191])
}

export function* feeder(root: Group, condition: 'port' | 'underway' | 'adrift') {
  const moored = condition === 'port',
    adrift = condition === 'adrift'
  const rng = randomStream(moored ? 12 : adrift ? 3574 : 351)
  const paint = moored ? 0x294753 : adrift ? 0x5a3c32 : 0x2d4144
  const m = new Model()
  shell(m, paint)
  forecastle(m, paint)
  yield
  deckhouse(m, moored ? 0x2f5261 : adrift ? 0xc1b9a1 : 0x8d3d29)
  yield
  rescue(m)
  // Each bay is carried by a continuous coaming, with a clear lashing
  // gallery between forty-foot positions. Keep the bridge sight line open.
  m.box(0x454b4b, [0, 5.107, -6.903], [24.45, 1.472, 106.8])
  for (let j = 0; j < 17; j++) {
    if (j % 5 === 0) yield
    const z = -56.54 + j * 6.262
    const last = j === 0 ? 3 : 4
    const top = moored ? (j > 12 ? 4 : 3) : j < 3 ? 3 : j > 10 ? 5 : 4
    for (let i = -last; i <= last; i++) {
      const x = 2.489 * i,
        count =
          top - (rng() < 0.26 ? 1 : 0) - (adrift && i < 0 && j > 3 && j < 12 ? Math.floor(3 * rng()) : 0)
      for (let h = 0; h < count; h++) {
        const y = 7.153 + 2.606 * h
        const color = containerPaint[Math.floor(containerPaint.length * rng())]
        m.box(color, [x, y, z], [ISO20.width, ISO20.height, ISO20.length])
        if (Math.abs(i) === last) {
          m.box(0x455252, [x + Math.sign(i) * 1.236, y - 1.244, z], [0.065, 0.112, 6.034])
          m.box(0x808077, [x + Math.sign(i) * 1.232, y, z - 2.981], [0.074, 2.54, 0.104])
          if (rng() < 0.39)
            m.box(0xb6b6a6, [x + Math.sign(i) * 1.237, y + 0.726, z - 2.057], [0.042, 0.358, 0.89])
        }
        if (j === 0 || j === 16)
          for (const k of [-0.87, -0.14, 0.14, 0.87]) {
            m.box(0x878983, [x + k, y, z + (j === 0 ? -3.044 : 3.044)], [0.058, 2.354, 0.043])
          }
      }
    }
    if (j % 2 === 0)
      for (const s of sides) {
        const x = s * 11.58
        m.box(shaded, [x, 7.534, z + 2.885], [0.251, 4.084, 0.147])
        m.rod(silver, [x, 6.716, z + 1.19], [x, 9.543, z + 2.87], 0.076)
        m.box(rust, [x, 9.677, z + 2.88], [0.378, 0.23, 0.43])
      }
  }
  yield
  // A part load in Tokyo raises the visible shell by 1.27 m.
  if (moored) root.position.y += 1.27
  const metal = finishModel(m, root, 'freighter')!
  metal.layers.enable(3)
  metal.layers.enable(4)
  const name = moored ? 'MIZUNAGI' : adrift ? 'AMAGIRI' : 'AKISHIMA'
  panel(root, name, [0, 3.621, aft + 0.049], [8.737, 1.687], [0, 0, 0], (ctx, w, h) => {
    ctx.textAlign = 'center'
    ctx.fillStyle = '#d1d1bd'
    ctx.font = '600 ' + h * 0.562 + 'px sans-serif'
    ctx.fillText(name.split('').join(' '), w * 0.5, h * 0.55, w * 0.94)
    ctx.font = '600 ' + h * 0.24 + 'px sans-serif'
    ctx.fillText('Y O K O H A M A', w * 0.5, h * 0.94, w * 0.64)
  })
  applyDecals(root)
}
