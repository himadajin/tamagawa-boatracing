import { Model, type Vec } from './geometry'
import { pick, type Rand } from './site'

const walls = [0xbfb9af, 0xa09d92, 0xbcbdba, 0x938c81, 0xa7a5a0, 0xc6c3b6, 0x84786d]
const roofs = [0x363c3f, 0x514e4c, 0x505455, 0x5a4540, 0x444845]
const glass = [0x424c50, 0x5a6260, 0x353e40, 0x736f68, 0x4d5654, 0x464e56]
const blind = [0x8e908b, 0x716e69, 0x5b605f, 0xa8a59a]
const steel = 0x787e7c,
  zinc = 0xb2b5b0,
  shadow = 0x303535
const pair = [-1, 1]

// A wall-local frame keeps the sashes, reveals and flashings flush on
// either end of a building. All dimensions are metres.
function elevation(m: Model, x: number, z: number, out: number, end = false) {
  const at = (u: number, y: number, d: number): Vec =>
    end ? [x + u, y, z + out * d] : [x + out * d, y, z + u]
  function panel(color: number, u: number, y: number, w: number, h: number, d: number) {
    const l = u - w * 0.5,
      r = u + w * 0.5,
      b = y - h * 0.5,
      t = y + h * 0.5
    m.quad(color, at(l, b, d), at(r, b, d), at(r, t, d), at(l, t, d))
  }
  function solid(color: number, u: number, y: number, w: number, h: number, d: number, depth: number) {
    m.box(color, at(u, y, d), end ? [w, h, depth] : [depth, h, w])
  }
  function sash(r: Rand, u: number, y: number, w: number, h: number, frame: number) {
    const glassA = pick(r, glass),
      glassB = r() < 0.62 ? pick(r, blind) : pick(r, glass)
    solid(frame, u, y, w, h, 0.042, 0.088)
    panel(glassA, u - w * 0.235, y, w * 0.425, h - 0.154, 0.114)
    panel(glassB, u + w * 0.235, y, w * 0.415, h - 0.154, 0.118)
    m.detail(() => {
      // Different amounts of exposed glass and lace curtains behind a
      // sliding pair. The head projects a shadow over the top of the opening.
      const drop = 0.135 + 0.32 * r()
      panel(0x657576, u + 0.02, y + h * 0.5 - drop * 0.5 - 0.073, w * 0.898, drop, 0.148)
      panel(shadow, u, y + h * 0.5 - 0.103, w - 0.048, 0.138, 0.171)
      if (r() < 0.44) panel(frame, u, y - 0.21, w - 0.11, 0.051, 0.17)
      solid(steel, u, y - h * 0.5, w + 0.126, 0.062, 0.143, 0.172)
      if (r() < 0.36) solid(frame, u, y + h * 0.5 + 0.069, w + 0.218, 0.104, 0.183, 0.381)
      if (r() < 0.22) {
        const side = r() > 0.5 ? -1 : 1
        solid(pick(r, blind), u + side * (w * 0.5 + 0.276), y, 0.476, h, 0.084, 0.131)
        panel(shadow, u + side * (w * 0.5 + 0.276), y - h * 0.5 + 0.107, 0.391, 0.039, 0.158)
      }
    })
  }
  return { solid, panel, sash }
}

function ridge(
  m: Model,
  x: number,
  y: number,
  z: number,
  d: number,
  w: number,
  roof: number,
  wall: number,
  r: Rand,
) {
  const style = r()
  if (style < 0.145) {
    m.box(roof, [x, y + 0.085, z], [d + 0.31, 0.213, w + 0.27])
    m.box(zinc, [x, y + 0.193, z], [d + 0.162, 0.048, w + 0.191])
    m.box(steel, [x - d * 0.23, y + 0.516, z + w * 0.178], [1.24, 0.69, 0.95])
    return
  }
  const across = style > 0.691
  const half = (across ? w : d) * 0.5 + 0.473,
    side = (across ? d : w) * 0.5 + 0.384
  const height = half * (0.228 + r() * 0.181)
  const hip = style > 0.43 && style < 0.67
  const short = hip ? Math.min(side * 0.83, half * 0.611) : 0
  const p = (a: number, b: number, h: number): Vec => (across ? [x + b, y + h, z + a] : [x + a, y + h, z + b])
  for (const s of pair) {
    const a = half * s
    const eave = side * s
    m.quad(roof, p(a, -side, 0), p(a, side, 0), p(0, side - short, height), p(0, -side + short, height))
    m.quad(roof, p(a, -side, 0), p(a, side, 0), p(a, side, -0.193), p(a, -side, -0.193))
    m.quad(
      shadow,
      p(a, -side, -0.182),
      p(a, side, -0.182),
      p(a * 0.842, side, -0.146),
      p(a * 0.842, -side, -0.146),
    )
    if (hip) {
      m.quad(
        roof,
        p(-half, eave, 0),
        p(half, eave, 0),
        p(0.024, eave - s * short, height),
        p(-0.024, eave - s * short, height),
      )
    } else {
      const edge = (side - 0.38) * s
      m.quad(
        wall,
        p(-half + 0.4, edge, -0.124),
        p(half - 0.4, edge, -0.124),
        p(0.016, edge, height - 0.092),
        p(-0.016, edge, height - 0.092),
      )
      for (const j of pair)
        m.quad(
          roof,
          p(j * half, eave, 0),
          p(0, eave, height),
          p(0, eave, height - 0.179),
          p(j * half, eave, -0.179),
        )
    }
    m.detail(() => {
      // Folded steel joints, ridge cap, downpipe and horizontal gutter.
      for (let k = -5; k <= 5; k++) {
        const t = k / 5.5
        m.quad(
          roof === 0x363c3f ? 0x535858 : 0x393c3b,
          p(a, side * t, 0.019),
          p(a, side * t + 0.035, 0.019),
          p(0.02 * s, (side - short) * t + 0.035, height + 0.019),
          p(0.02 * s, (side - short) * t, height + 0.019),
        )
      }
      m.branch(0x383a39, p(a, -side, -0.094), p(a, side, -0.094), 0.068, 0.068, 5)
    })
  }
  m.box(
    roof,
    [x, y + height, z],
    across ? [2 * (side - short), 0.136, 0.188] : [0.188, 0.136, 2 * (side - short)],
  )
}

export function dwelling(m: Model, x: number, y: number, z: number, r: Rand, side: number) {
  const floors = r() > 0.81 ? 3 : 2,
    h = 2.83 * floors,
    w = 5.7 + r() * 3.8,
    d = 6.7 + r() * 3
  const wall = pick(r, walls),
    roof = pick(r, roofs)
  const trim = pick(r, [zinc, steel, 0x544c44, 0x3c4142])
  const half = d * 0.5,
    facade = x - side * half
  const lower = r() < 0.31 ? pick(r, walls) : wall
  m.box(wall, [x, y + h * 0.5, z], [d, h, w])
  if (lower !== wall) m.box(lower, [x, y + 1.385, z], [d + 0.038, 2.77, w + 0.043])
  m.box(0x797b76, [x, y + 0.191, z], [d + 0.062, 0.384, w + 0.043])
  ridge(m, x, y + h, z, d, w, roof, wall, r)
  const front = elevation(m, facade, z, -side)
  const entry = (r() < 0.5 ? -1 : 1) * w * 0.244
  for (let i = 0; i < floors; i++) {
    const floor = y + i * 2.83
    const balcony = i > 0 && r() < 0.66
    for (const s of pair) {
      if (!i && s * entry > 0) continue
      const center = s * w * 0.244
      const opening = w * (0.217 + r() * 0.124)
      front.sash(r, center, floor + (balcony ? 1.31 : 1.564), opening, balcony ? 1.963 : 1.353, trim)
    }
    if (balcony) {
      const span = w * (0.613 + r() * 0.34),
        metal = r() < 0.53
      front.solid(0x575b58, 0, floor - 0.064, span, 0.184, 0.694, 1.336)
      front.solid(lower, 0, floor + 0.027, span, 0.159, 0.694, 1.386)
      front.solid(metal ? 0x616d6e : wall, 0, floor + 0.568, span, 0.974, 1.32, 0.093)
      front.solid(zinc, 0, floor + 1.147, span + 0.02, 0.06, 1.32, 0.104)
      for (const s of pair) front.solid(wall, s * span * 0.49, floor + 0.561, 0.118, 0.991, 0.734, 1.211)
      m.detail(() => {
        if (metal)
          for (let j = -4; j <= 4; j++)
            front.solid(trim, j * span * 0.114, floor + 0.658, 0.057, 0.961, 1.388, 0.037)
      })
    }
  }
  front.solid(0x403d38, entry, y + 1.287, 1.088, 2.12, 0.056, 0.145)
  front.solid(roof, entry, y + 2.486, 1.758, 0.128, 0.601, 1.241)
  front.solid(0x86817b, entry, y + 0.11, 1.62, 0.22, 0.46, 1.083)
  front.panel(0x7c807c, entry + 0.328, y + 1.514, 0.184, 1.415, 0.143)
  const end = elevation(m, x, z + w * 0.5, 1, true)
  for (let i = 0; i < floors; i++) {
    const floor = y + i * 2.83
    end.sash(r, -d * 0.213, floor + 1.731, d * 0.24, 0.963, trim)
    end.sash(r, d * 0.231, floor + 1.483, d * 0.279, 1.334, trim)
  }
  for (const s of pair)
    m.branch(
      trim,
      [facade - 0.19 * side, y, z + w * 0.477 * s],
      [facade - 0.19 * side, y + h, z + w * 0.477 * s],
      0.048,
      0.048,
      5,
    )
  const setback = facade - side * 3.45
  const garden = pick(r, [0x888881, 0x6c6d64, 0x838380, 0x77766e])
  m.box(garden, [setback, y + 0.468, z - entry * 0.74], [0.156, 0.941, w * 0.524])
  m.box(0x9a9b96, [setback, y + 0.964, z - entry * 0.74], [0.192, 0.082, w * 0.541])
  if (r() < 0.42) {
    m.box(0x485039, [setback + side * 0.516, y + 0.859, z - entry * 0.74], [0.857, 1.263, w * 0.468])
    for (let j = 0; j < 5; j++)
      m.rock(
        pick(r, [0x454934, 0x414535, 0x535840]),
        [setback + side * 0.529, y + 1.346, z - entry * 0.74 + (j - 2) * w * 0.087],
        [0.527, 0.211 + 0.41 * r(), 0.551],
      )
  }
  m.detail(() => {
    const acX = d * 0.328,
      acY = y + 0.892
    end.solid(0xaaa89d, acX, acY, 0.869, 0.628, 0.215, 0.426)
    end.panel(0x656765, acX - 0.107, acY, 0.531, 0.505, 0.444)
    for (let i = -2; i <= 2; i++) end.panel(0x9f9f97, acX - 0.107, acY + 0.084 * i, 0.531, 0.032, 0.458)
    end.solid(0xaea99a, acX + 0.317, y + 1.372, 0.091, 2.222, 0.118, 0.084)
    m.box(garden, [setback, y + 0.684, z + 0.236 * entry], [0.349, 1.357, 0.362])
    m.box(0x555755, [setback - side * 0.148, y + 1.09, z + 0.236 * entry], [0.124, 0.254, 0.312])
    if (r() > 0.32) {
      const mast: Vec = [x + 0.45, y + h + 2.619, z]
      m.branch(steel, [mast[0], y + h, mast[2]], mast, 0.031, 0.024)
      m.branch(trim, [x - 0.33, mast[1], z], [x + 1.21, mast[1], z], 0.022, 0.022)
      for (let k = 0; k < 5; k++)
        m.branch(
          steel,
          [x + 0.361 + k * 0.148, mast[1], z - 0.293],
          [x + 0.361 + k * 0.148, mast[1], z + 0.293],
          0.017,
          0.017,
        )
    }
  })
}
export function apartment(m: Model, x: number, y: number, z: number, r: Rand, side: number, floors = 5) {
  const w = 18 + 12 * r(),
    h = 3.18 * floors,
    d = 12.7
  const wall = pick(r, walls),
    glass = 0x505c60
  m.box(wall, [x, y + h / 2, z], [d, h, w])
  m.box(0xcacac0, [x, y + h, z], [d + 0.49, 0.29, w + 0.52])
  m.box(steel, [x + 1, y + h + 1, z - w * 0.24], [5.7, 2.39, 4.9])
  const facade = x - (d / 2 + 0.04) * side
  for (let i = 0; i < floors; i++) {
    const floor = y + i * 3.18
    m.box(glass, [facade, floor + 1.4, z], [0.15, 2.42, w - 0.93])
    m.box(wall, [facade - 0.64 * side, floor + 0.12, z], [1.6, 0.29, w])
    m.box(0x909292, [facade - 1.31 * side, floor + 0.64, z], [0.1, 1.04, w - 0.28])
    m.box(wall, [facade - 1.31 * side, floor + 1.14, z], [0.14, 0.067, w])
    for (let j = -1; j <= 1; j += 2) {
      m.box(glass, [x + d * 0.12, floor + 1.46, z + j * (w * 0.5 + 0.02)], [6.74, 1.54, 0.064])
    }
  }
  for (let i = 0; i < 6; i++)
    m.box(wall, [facade - 0.21 * side, y + h / 2, z + w * (i / 5 - 0.5) * 0.96], [0.61, h, 0.18])
}
