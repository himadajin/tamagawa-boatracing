import { Model, PI, TAU, type Vec } from './geometry'
import { pick, type Rand } from './site'

const { sin, cos } = Math
const palmBark = [0x635546, 0x836551, 0x735c49, 0x7c6756]
const date = [0x4b5132, 0x676838, 0x595a35, 0x4c572e, 0x464c2d, 0x606234]
const fern = [0x3c452c, 0x37442c, 0x415732, 0x4a562c, 0x617139, 0x545f37]

// A pinnate leaf grows from a curved rachis. Each leaflet has a different
// length, a downturned tip and a small irregular bend along the prevailing wind.
function frond(
  m: Model,
  r: Rand,
  hub: Vec,
  a: number,
  l: number,
  attitude: number,
  green: number,
  n: number,
) {
  const [x, y, z] = hub,
    dx = cos(a),
    dz = sin(a)
  const part = (u: number, side = 0): Vec => {
    const reach = l * (u * 0.89 + 0.133 * u * u)
    const lateral = l * 0.183 * side * (0.08 + 0.92 * sin(u * PI) ** 0.58)
    const drop = Math.abs(lateral)
    return [
      x + dx * (reach + 0.31 * drop) + dz * lateral,
      y + l * u * (attitude + 1.049 * (1 - u)) - 0.641 * drop,
      z + dz * (reach + 0.31 * drop) - dx * lateral,
    ]
  }
  m.section(
    () => {
      for (let j = 0; j < n; j++) {
        const u = j / n,
          v = (j + 1) / n
        const base = part(u),
          end = part(v)
        for (const s of [-1, 1]) {
          const edge = s * (0.83 + 0.35 * r())
          m.quad(green, base, end, part(v, edge * 0.82), part(u + 0.94 / n, edge))
        }
      }
    },
    (indices, start, count) => {
      // The compact rachis reuses the outside corners of the pinnae.
      // Keep intermediate stations so it still bends from stem to tip.
      if (count !== 8 * n) return
      const step = n > 7 ? 4 : 2
      for (const side of [0, 4]) {
        let root = start + side,
          prev = root
        for (let j = 0; j < n; j += step) {
          const at = start + side + 8 * (Math.min(n, j + step) - 1)
          if (j) indices.push(root, at + 1, prev)
          indices.push(prev, at + 1, at + 2)
          root = at + 1
          prev = at + 2
        }
      }
    },
  )
}
export function palm(
  m: Model,
  r: Rand,
  x: number,
  y: number,
  z: number,
  h: number,
  close = false,
  ancient = false,
) {
  const angle = r() * TAU,
    slant = 0.026 + r() * 0.138,
    base = 0.148 + 0.006 * h
  const trunk = (t: number): Vec => [
    x + h * t ** 1.6 * slant * sin(angle),
    y + h * t,
    z + h * t ** 1.6 * slant * cos(angle),
  ]
  const bark = pick(r, palmBark)
  const segments = close ? 9 : 3
  for (let j = 0; j < segments; j++) {
    const u = j / segments,
      v = (j + 1) / segments
    m.rod(bark, trunk(u), trunk(v), base * (1.25 - 0.43 * u), base * (1.12 - 0.33 * v), 6)
  }
  const hub = trunk(1)
  m.rod(0x4e4931, trunk(0.902), hub, base * 1.61, base * 1.71, 6)
  const leaves = close ? 17 : 12
  for (let j = 0; j < leaves; j++) {
    const a = angle + 2.399 * j
    const t = j / leaves,
      attitude = -0.88 + 1.8 * t + 0.3 * r()
    const size = (ancient ? 0.43 : 0.32) * Math.min(14, h) * (0.67 + r() * 0.49) * (1 - 0.51 * t * t * t)
    frond(m, r, hub, a, size, attitude, j < 2 ? bark : pick(r, ancient ? fern : date), close ? 14 : 5)
  }
}

export function reeds(
  m: Model,
  r: Rand,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  n: number,
  green = false,
) {
  const colors = green
    ? [0x535f30, 0x57602d, 0x657243, 0x758050, 0x555b3b]
    : [0x877047, 0x92835c, 0x847547, 0xa19471, 0x716740]
  for (let i = 0; i < n; i++) {
    const px = x + (r() - 0.5) * w,
      pz = z + (r() - 0.5) * d,
      blade = h * (0.32 + r() * 0.74)
    const a = TAU * r(),
      b = 0.066 + 0.054 * r(),
      lean = 0.08 + 0.43 * r()
    const tint = pick(r, colors)
    m.quad(
      tint,
      [px - b, y, pz],
      [px + b, y, pz],
      [px + lean * cos(a), y + blade, pz + lean * sin(a)],
      [px - 0.044 + lean * cos(a), y + blade * 0.864, pz + lean * sin(a)],
    )
  }
}
