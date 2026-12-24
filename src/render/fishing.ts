import { SHIPS } from '../game/course'
import { Model, PI, TAU, type Vec } from './geometry'
import { shipHull, rail } from './marine'

const gel = 0xd4d6cd,
  steel = 0x929693,
  rubber = 0x282b2a,
  glass = 0x28393f,
  seal = 0x22292b
const orange = 0xb5502c,
  rope = 0xab9d7b,
  navy = 0x24313a
const sides = [-1, 1]

function outboard(m: Model, x: number, paint: number, stripe: number) {
  m.round(rubber, [x, 0.66, 3.479], [0.419, 0.434, 0.176], 0.046)
  for (const s of sides) {
    const a = x + s * 0.145
    m.rod(steel, [a, 0.74, 3.525], [a, 0.35, 3.668], 0.031)
    m.cylinder(0x5e6769, [a, 0.64, 3.63], 0.041, 0.051, 0.48, [-0.12, 0, 0], 8)
  }
  m.round(paint, [x, 0.485, 3.731], [0.218, 0.925, 0.28], 0.079, [-0.051, 0, 0])
  m.round(paint, [x, 0.995, 3.692], [0.532, 0.704, 0.642], 0.13, [-0.155, 0, 0], 2)
  m.round(rubber, [x, 0.736, 3.734], [0.533, 0.059, 0.639], 0.027, [-0.155, 0, 0])
  m.round(paint, [x, 0.674, 3.738], [0.504, 0.138, 0.575], 0.067, [-0.12, 0, 0])
  m.round(0x242a2b, [x, 1.235, 3.959], [0.333, 0.067, 0.062], 0.021)
  m.box(stripe, [x, 1.093, 4.001], [0.364, 0.046, 0.009], [-0.155, 0, 0])
  m.box(0x888c8a, [x, 1.043, 4.01], [0.241, 0.011, 0.012], [-0.155, 0, 0])
  for (let i = -2; i <= 2; i++)
    m.box(steel, [x + 0.036 * i, 0.962, 4.017], [0.016, 0.046, 0.012], [-0.155, 0, 0.184])
  m.hose(
    rubber,
    [
      [x - 0.19, 0.727, 3.684],
      [x - 0.315, 0.638, 3.574],
      [x - 0.286, 0.803, 3.346],
      [x - 0.161, 0.728, 3.252],
    ],
    0.027,
    10,
  )
  m.rod(paint, [x, -0.047, 3.501], [x, -0.047, 3.963], 0.08, 0.094)
  m.box(paint, [x, 0.068, 3.784], [0.298, 0.031, 0.56])
  m.rod(steel, [x, -0.047, 3.916], [x, -0.047, 4.022], 0.082, 0.072)
  for (let i = 0; i < 3; i++) {
    const t = (TAU * i) / 3
    m.orb(
      0x727574,
      [x + 0.128 * Math.sin(t), -0.047 + 0.128 * Math.cos(t), 3.972],
      [0.066, 0.097, 0.017],
      [0.29, -0.63, -t],
      7,
    )
  }
}

function skipper(m: Model, x: number, z: number, vest: number) {
  // 1.73 m to the crown, feet planted just abaft the steering wheel.
  const suit = 0x34414a
  for (const s of sides) {
    const a = x + s * 0.145
    m.round(rubber, [a, 0.689, z - 0.07], [0.13, 0.125, 0.281], 0.051)
    m.rod(suit, [a, 0.716, z], [a, 1.135, z - 0.062], 0.072, 0.094)
    m.rod(suit, [a, 1.135, z - 0.062], [x + s * 0.098, 1.501, z], 0.096, 0.108)
    m.orb(suit, [a, 1.124, z - 0.056], [0.098, 0.112, 0.108], undefined, 8)
  }
  m.orb(suit, [x, 1.554, z], [0.213, 0.245, 0.156], undefined, 10)
  m.orb(vest, [x, 1.817, z - 0.038], [0.264, 0.35, 0.185], [-0.121, 0, 0], 12)
  m.round(vest, [x, 1.855, z + 0.042], [0.387, 0.443, 0.197], 0.084, [-0.127, 0, 0])
  m.box(rubber, [x, 1.694, z + 0.162], [0.35, 0.044, 0.014], [-0.131, 0, 0])
  m.box(0xbfbfb4, [x, 1.991, z + 0.127], [0.252, 0.036, 0.013], [-0.131, 0, 0])
  m.orb(0x443d34, [x, 2.203, z - 0.087], [0.108, 0.14, 0.117], undefined, 10)
  m.orb(navy, [x, 2.284, z - 0.079], [0.122, 0.086, 0.129], undefined, 10)
  m.orb(navy, [x, 2.247, z - 0.2], [0.115, 0.019, 0.095], undefined, 8)
  m.orb(0x42494c, [x, 2.073, z - 0.062], [0.167, 0.102, 0.14], undefined, 9)
  for (const s of sides) {
    const a = x + s * 0.233
    m.rod(suit, [a, 1.985, z - 0.071], [a + s * 0.047, 1.68, z - 0.118], 0.095, 0.071)
    m.orb(suit, [a, 1.986, z - 0.076], [0.091, 0.086, 0.081], undefined, 8)
    m.rod(suit, [a + s * 0.047, 1.695, z - 0.112], [x + s * 0.152, 1.714, z - 0.46], 0.076, 0.06)
    m.orb(rubber, [x + s * 0.152, 1.713, z - 0.445], [0.051, 0.045, 0.078], undefined, 7)
  }
  m.torus(0x313539, [x, 1.692, z - 0.442], 0.173, 0.017, [-0.394, 0, 0], TAU, 14)
  m.rod(steel, [x, 1.637, z - 0.599], [x, 1.692, z - 0.442], 0.036)
}

function lifering(m: Model, x: number, y: number, z: number) {
  m.torus(orange, [x, y, z], 0.232, 0.061, undefined, TAU, 20)
  for (const s of sides)
    for (const h of sides) {
      const at: Vec = [x + s * 0.164, y + h * 0.164, z]
      m.cylinder(gel, at, 0.064, 0.064, 0.085, [0, 0, s * h * 0.7854], 10)
    }
  m.torus(rope, [x, y, z], 0.314, 0.009, undefined, TAU, 16)
}

function locker(m: Model, x: number, z: number, h: number) {
  m.round(0xb7b8b1, [x, 0.634 + h * 0.5, z], [0.644, h, 0.54], 0.043)
  m.box(seal, [x, 0.63 + h, z], [0.636, 0.024, 0.532])
  m.round(gel, [x, 0.671 + h, z], [0.678, 0.065, 0.572], 0.021)
  m.box(steel, [x, h + 0.618, z + 0.277], [0.105, 0.092, 0.022])
}

function pilothouse(m: Model) {
  // A low hardtop, wraparound windshield and open aft entry.
  m.round(gel, [0, 1.073, -0.596], [1.48, 0.96, 1.785], 0.173)
  m.round(seal, [0, 1.552, -0.631], [1.498, 0.083, 1.691], 0.041)
  m.round(glass, [0, 1.981, -1.117], [1.398, 0.984, 0.068], 0.03, [0.567, 0, 0])
  for (const s of sides) {
    const a = s * 0.672
    m.rod(steel, [a, 1.554, -1.383], [a, 2.459, -0.808], 0.052)
    m.surface(glass, 1, 1, (u, v) => [
      s * (0.725 - 0.056 * v),
      1.552 + 0.91 * v,
      -1.388 + 0.578 * v + u * (2.322 - 0.604 * v),
    ])
    m.rod(gel, [a, 1.551, -0.423], [a, 2.489, -0.423], 0.047)
    m.rod(0xa8aeab, [s * 0.724, 1.551, 0.609], [a, 2.456, 0.59], 0.022)
    m.round(gel, [a, 1.53, 0.913], [0.129, 1.847, 0.136], 0.043)
    m.round(gel, [a, 1.096, 0.451], [0.173, 0.978, 1.014], 0.069)
    m.rod(steel, [a, 1.564, 1.013], [a, 2.153, 1.013], 0.022)
    for (const h of [1.564, 2.153]) m.rod(steel, [a, h, 0.958], [a, h, 1.031], 0.018)
    m.round(gel, [s * 0.812, 0.841, -1.186], [0.218, 0.459, 1.143], 0.066, [0.131, 0, 0])
    locker(m, 0.735 * s, 2.89, 0.334)
  }
  m.round(gel, [0, 2.481, 0.112], [1.771, 0.116, 2.182], 0.052)
  m.round(seal, [0, 2.435, 0.112], [1.757, 0.026, 2.149], 0.013)
  m.round(gel, [0, 2.561, 0.035], [1.473, 0.112, 1.805], 0.051)
  m.cylinder(steel, [-0.321, 2.653, 0.17], 0.148, 0.192, 0.176)
  m.cylinder(gel, [-0.321, 2.794, 0.17], 0.262, 0.21, 0.196, undefined, 18)
  m.cylinder(0x9cabae, [-0.321, 2.835, 0.17], 0.263, 0.263, 0.023, undefined, 18)
  m.cylinder(gel, [-0.321, 2.903, 0.17], 0.217, 0.262, 0.093, undefined, 18)
  m.rod(steel, [0.63, 2.601, 0.571], [0.654, 3.861, 1.065], 0.018, 0.006)
  m.round(navy, [0.273, 1.582, 0.19], [0.508, 0.244, 0.199], 0.039, [-0.257, 0, 0])
  skipper(m, 0.273, 0.732, 0xb45935)
  m.round(0xaeb6b3, [-0.349, 1.369, 0.834], [0.489, 1.04, 0.204], 0.086)
  lifering(m, -0.355, 1.547, 0.997)
}

function netHauler(m: Model) {
  // Off-centre wheelhouse leaves the starboard side free to handle the net.
  const x = -0.246
  m.round(0xc3c2b3, [x, 1.512, -0.316], [1.399, 1.886, 1.945], 0.093)
  m.round(glass, [x, 1.946, -0.364], [1.439, 0.802, 1.913], 0.106)
  m.round(seal, [x, 2.49, -0.255], [1.682, 0.087, 2.315], 0.04)
  m.round(0xc9c7b6, [x, 2.548, -0.255], [1.693, 0.081, 2.325], 0.038)
  for (const s of sides) {
    m.rod(steel, [x + s * 0.673, 1.501, -1.025], [x + s * 0.681, 2.407, -1.031], 0.043)
    m.box(gel, [x + s * 0.72, 1.938, -0.408], [0.044, 0.839, 0.089])
    m.round(0xbdbbb0, [x + s * 0.583, 1.96, 0.649], [0.201, 0.866, 0.063], 0.023)
    m.box(steel, [x + s * 0.636, 2.632, 0.173], [0.124, 0.133, 0.154])
    m.box(s > 0 ? 0x3c7460 : 0x9d3b29, [x + s * 0.636, 2.716, 0.173], [0.116, 0.065, 0.15])
  }
  m.round(steel, [x + 0.19, 1.493, 0.682], [0.692, 1.703, 0.034], 0.017)
  m.round(0xc3c5bb, [x + 0.19, 1.493, 0.707], [0.639, 1.661, 0.034], 0.017)
  m.round(seal, [x + 0.19, 1.905, 0.737], [0.53, 0.702, 0.034], 0.017)
  m.round(0x354046, [x + 0.19, 1.9, 0.756], [0.472, 0.642, 0.014], 0.007)
  m.rod(steel, [x + 0.488, 1.361, 0.778], [x + 0.488, 1.603, 0.778], 0.019)
  lifering(m, x - 0.403, 1.891, 0.755)
  m.rod(steel, [x, 2.574, -0.139], [x, 4.104, -0.066], 0.063, 0.034)
  m.rod(0xb8b9b1, [x - 0.703, 3.526, -0.096], [x + 0.703, 3.526, -0.096], 0.029)
  m.cylinder(gel, [x, 4.141, -0.065], 0.044, 0.048, 0.131, undefined, 8)
  for (const s of sides) {
    m.rod(steel, [x, 3.318, -0.121], [x + 0.623 * s, 2.579, 0.48], 0.023)
    m.rod(seal, [x + 0.51 * s, 2.581, 0.187], [x + 0.55 * s, 3.506, -0.074], 0.008)
    m.round(0x606664, [x + 0.426 * s, 3.49, -0.029], [0.254, 0.139, 0.143], 0.033)
    m.box(0xc4beb0, [x + 0.426 * s, 3.49, 0.049], [0.192, 0.105, 0.026])
  }
  // Horizontal power block, brake hub, and fairlead on a braced steel gantry.
  const cx = 0.543,
    z = 2.647,
    y = 1.305
  for (const s of sides) {
    const a = cx + s * 0.404
    for (const k of sides) m.rod(steel, [a, 0.613, z + k * 0.36], [a, y + 0.036, z], 0.052)
    m.rod(0x6a6b60, [a, y, z], [a + 0.047 * s, y, z], 0.398, 0.406, 18)
    m.rod(0x363937, [a + 0.038 * s, y, z], [a + 0.07 * s, y, z], 0.321, 0.313, 16)
    m.rod(0xac773a, [a + 0.067 * s, y, z], [a + 0.115 * s, y, z], 0.145, 0.117, 10)
    m.rod(steel, [a, 1.248, z], [a, 1.844, z + 0.365], 0.032)
  }
  m.rod(0x555f52, [cx - 0.399, y, z], [cx + 0.399, y, z], 0.316, 0.316, 20)
  for (let i = 0; i < 15; i++) {
    const a = cx - 0.395 + 0.052 * i
    m.rod(
      [0x7e7257, 0x938664, 0x83785f, 0x908260][i % 4],
      [a, y, z],
      [a + 0.051, y, z],
      0.339 - 0.01 * Math.sin(i),
      0.331,
      14,
    )
  }
  m.rod(steel, [cx - 0.41, 1.844, 3.012], [cx + 0.41, 1.844, 3.012], 0.046)
  m.hose(
    rope,
    [
      [0.442, 1.532, 2.876],
      [0.455, 1.79, 2.968],
      [0.449, 1.899, 3.02],
      [0.418, 1.733, 3.125],
      [0.304, 0.841, 3.277],
    ],
    0.017,
    11,
  )
  for (const [i, offset] of [0, 0, 0.047].entries()) {
    const ox = -0.652 + offset,
      oz = 2.32 - offset,
      oy = 0.761 + i * 0.288
    m.box([0x465d5d, 0x907347, 0x466362][i], [ox, oy, oz], [0.778, 0.268, 0.982])
    m.box(0x8b8e82, [ox, oy + 0.125, oz], [0.814, 0.041, 1.023])
    for (let k = -3; k <= 3; k++) m.box(0x2d383a, [ox + k * 0.097, oy, oz + 0.493], [0.052, 0.156, 0.014])
    for (let k = -4; k <= 4; k++) m.box(seal, [ox - 0.389, oy, oz + k * 0.101], [0.018, 0.155, 0.047])
  }
  for (const s of sides) m.box(rope, [-0.615 + 0.228 * s, 1.061, 2.833], [0.032, 0.859, 0.031])
}

function sportFisher(m: Model) {
  m.round(gel, [0, 1.088, -0.171], [0.891, 1.013, 0.826], 0.104)
  m.round(seal, [0, 1.56, 0.167], [0.781, 0.351, 0.159], 0.068, [-0.33, 0, 0])
  m.round(0x536268, [0, 1.851, -0.53], [0.846, 0.679, 0.048], 0.022, [0.36, 0, 0])
  m.round(0x32464b, [0, 2.599, 0.231], [1.681, 0.082, 1.998], 0.041)
  m.round(navy, [0, 2.566, 0.231], [1.711, 0.062, 2.03], 0.031)
  for (const s of sides) {
    const x = s * 0.534
    m.rod(steel, [x, 0.61, 0.118], [x, 2.548, -0.513], 0.043)
    m.rod(steel, [x, 0.61, 0.119], [x, 2.544, 1.105], 0.038)
    m.rod(steel, [x, 2.524, -0.529], [x, 2.524, 1.157], 0.036)
    m.rod(steel, [x, 1.613, 0.612], [x, 1.841, -0.288], 0.025)
    m.rod(steel, [x, 1.611, 0.61], [x, 2.509, 0.21], 0.027)
    m.rod(steel, [s * 0.371, 0.614, 1.394], [s * 0.371, 1.297, 1.415], 0.038)
    locker(m, s * 0.776, 2.913, 0.272)
    for (const k of [0, 1]) {
      const a = s * (0.977 - 0.193 * k),
        z = 2.538 + k * 0.311
      m.rod(0x565d5d, [a, 0.645, z], [a + s * 0.053, 1.253, z + 0.102], 0.036)
      m.rod(
        seal,
        [a, 0.885, z + 0.054],
        [a + s * (0.45 - 0.264 * k), 3.333 - 0.292 * k, z + 0.519],
        0.02,
        0.006,
      )
      m.cylinder(steel, [a + s * 0.104, 1.523, z + 0.167], 0.066, 0.066, 0.09, [0, 0, PI / 2], 8)
    }
  }
  m.round(0xc6c8bb, [0, 1.243, 1.353], [0.979, 0.169, 0.371], 0.081)
  m.round(0xc6c8bb, [0, 1.482, 1.538], [0.969, 0.266, 0.097], 0.045, [0.171, 0, 0])
  m.rod(gel, [0, 2.639, 0.482], [0.009, 2.973, 0.551], 0.023)
  m.cylinder(steel, [0, 2.973, 0.552], 0.058, 0.065, 0.076)
  m.rod(steel, [0.548, 2.602, 0.743], [0.689, 3.649, 1.22], 0.016, 0.006)
  skipper(m, 0.046, 0.824, 0xa07436)
}

/** 23 ft inshore craft. The collision envelope follows the moulded hull,
 * excluding swivelling outboards, guardrails and the soft fenders. */
export function fishing(m: Model, style = 0) {
  const { length, width } = SHIPS.fishing
  const color = [0xcecfc3, 0x617e78, 0xe4e1d6][style]
  const stripe = [0x2a3d49, 0x374c45, 0x7f3e32][style]
  const { xAt, edge } = shipHull(m, 2 * length, 2 * width, 0.604, color, stripe, 0.63)
  // The coaming follows the same stations as the main hull. Leave a well
  // between the stern lockers for the outboard steering linkage.
  for (const s of sides) {
    const section = [
      [0, 0],
      [0.004, 0.184],
      [0.006, 0.212],
      [0, 0.232],
      [-0.003, 0.276],
      [-0.072, 0.283],
      [-0.08, 0],
    ]
    const paint = [color, stripe, seal, gel, gel, 0xadb0a8]
    for (let i = 0; i < paint.length; i++)
      m.surface(paint[i], 26, 1, (u, v) => {
        const [offset, h] = section[i + v]
        const raise = 0.14 * Math.max(0, 1 - u * 3) ** 2
        const x = Math.max(0.007, xAt(u) + offset)
        return [s * x, edge(u) + h * (1 + raise * 3), (u * 2 - 1) * length]
      })
    const well = style === 2 ? 0.655 : 0.409
    m.round(color, [s * (1.05 + well) * 0.5, 0.756, 3.401], [1.05 - well, 0.297, 0.134], 0.037)
    m.box(gel, [s * (1.05 + well) * 0.5, 0.903, 3.404], [1.062 - well, 0.042, 0.155])
    m.round(0x535959, [s * 0.833, 0.427, 3.469], [0.219, 0.152, 0.026], 0.013)
    m.torus(steel, [s * 0.832, 0.418, 3.492], 0.058, 0.011, undefined, TAU, 12)
    m.rod(rubber, [s * 0.832, 0.418, 3.468], [s * 0.832, 0.418, 3.518], 0.051)
    m.box(seal, [s * (1.046 + well) * 0.5, 0.807, 3.475], [1.046 - well, 0.039, 0.018])
    const cleat = s * (well + 0.116)
    m.round(0x74776f, [cleat, 0.687, 3.467], [0.122, 0.073, 0.035], 0.012)
    m.torus(0x939792, [cleat, 0.689, 3.498], 0.042, 0.009, [PI / 2, 0, 0], TAU, 10)
    m.rod(steel, [s * 1.159, 0.94, 2.618], [s * 1.159, 0.94, 2.768], 0.027)
    m.rod(steel, [s * 1.159, 0.9, 2.696], [s * 1.159, 0.953, 2.696], 0.03)
    rail(m, s * 1.18, 0.857, 0.642, 4.46, style === 1 ? 0.462 : 0.319, steel, 1.14)
    m.hose(
      steel,
      [
        [s * 1.18, style === 1 ? 1.319 : 1.176, -1.575],
        [s * 1.065, 1.353, -2.241],
        [s * 0.694, 1.452, -2.879],
        [s * 0.151, 1.465, -3.299],
      ],
      0.021,
      12,
    )
    m.rod(steel, [s * 0.69, 0.983, -2.879], [s * 0.694, 1.452, -2.879], 0.017)
    for (const z of style === 1 ? [-1.011, 0.656, 2.169] : [-1.316, 1.879]) {
      const x = s * 1.353
      m.rod(0x91877a, [x, 0.737, z], [s * 1.181, 1.161, z + 0.131], 0.015)
      m.round(style === 1 ? 0x414743 : 0xbfc1b8, [x, 0.557, z], [0.171, 0.46, 0.171], 0.085, [0.104, 0, 0])
      m.cylinder(stripe, [x, 0.673, z + 0.013], 0.088, 0.088, 0.047, [0.104, 0, 0], 10)
    }
  }
  if (style === 0) {
    for (const x of [-0.924, -0.559]) {
      m.box(steel, [x, 0.55, 3.497], [0.082, 0.127, 0.072])
      m.rod(0x808986, [x, 0.533, 3.511], [x, 1.144, 3.653], 0.024)
    }
    for (let i = 0; i < 3; i++) {
      const y = 0.666 + i * 0.232,
        z = 3.542 + i * 0.054
      m.rod(steel, [-0.924, y, z], [-0.559, y, z], 0.024)
      m.box(0x454c47, [-0.742, y + 0.016, z], [0.326, 0.029, 0.072])
    }
  }
  m.rod(steel, [-0.151, 1.465, -3.299], [0.151, 1.465, -3.299], 0.021)
  m.round(gel, [0, 0.819, -2.186], [1.581, 0.342, 0.904], 0.131)
  if (style === 0) pilothouse(m)
  else if (style === 1) netHauler(m)
  else sportFisher(m)
  for (const x of style === 2 ? [-0.339, 0.339] : [0])
    outboard(m, x, [0x323a3d, 0x383c39, 0xc1c3be][style], style === 1 ? 0x906844 : stripe)
}
