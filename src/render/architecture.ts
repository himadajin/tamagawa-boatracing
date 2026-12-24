import * as T from 'three'
import { Model, PI, group, type Vec } from './geometry'
import type { StageId } from '../game/stages'
import { pierOffset } from '../game/course'

type Random = () => number
const cement = 0xd5d9d3,
  steel = 0x7f8d9a,
  dark = 0x2f4759,
  glass = 0x447ea5,
  white = 0xf6fbf7
const walls = [0xf2e8d5, 0xefddc3, 0xd6e1e0, 0xdee6f2, 0xdcc5a3]
const roofs = [0x4d657a, 0x426898, 0x704542, 0x394555, 0x666879]
const neon = [0x37eaff, 0xff52bb, 0xffc527, 0x70ffb1, 0xc796ff]
const containers = [0x006bba, 0xc3281e, 0x38744a, 0xf28d14, 0x316396, 0x0e787c, 0x666c72]
const terracotta = [0xeeaa54, 0xcc7049, 0xf4c89f, 0xf5a586, 0xffdba2, 0xd6845b]
const pick = (a: number[], r: Random) => a[Math.floor(r() * a.length)]

export function oak(m: Model, x: number, y: number, z: number, s: number, r: Random, rich = false) {
  m.cylinder(0x624832, [x, y + 1.36 * s, z], 0.107 * s, 0.217 * s, 2.68 * s, undefined, 6)
  const palette = rich ? [0x037548, 0x337d32, 0x4ea635, 0x609221] : [0x30904a, 0x709e32, 0x4fa858, 0x59833b]
  const c = pick(palette, r)
  m.rock(c, [x, y + 3.2 * s, z], [1.67 * s, 2.18 * s, 1.57 * s], [r(), r(), 0], 1)
  m.rock(c, [x - 0.882 * s, y + 2.72 * s, z + 0.33 * s], [1.097 * s, 1.21 * s, 1.12 * s])
  m.rock(c, [x + 0.363 * s, y + 2.68 * s, z - 1.145 * s], [1.13 * s, 1.47 * s, 0.915 * s])
}
export function palm(m: Model, x: number, y: number, z: number, h: number) {
  const top: Vec = [x - 0.2 * h, y + h, z]
  m.rod(0x886542, [x, y, z], top, h * 0.05, 0.027 * h)
  for (let i = 0; i < 8; i++) {
    const a = i * 0.7854,
      dx = Math.cos(a) * h * 0.456,
      dz = Math.sin(a) * h * 0.456
    const end: Vec = [top[0] + dx, top[1] - (i % 2 ? 0.12 : 0.045) * h, top[2] + dz]
    m.quad(
      i % 2 ? 0x65a93f : 0x34894b,
      top,
      [top[0] + dx * 0.5 - dz * 0.211, top[1] + h * 0.114, top[2] + dz * 0.5 + dx * 0.211],
      end,
      [top[0] + dx * 0.5 + dz * 0.211, top[1] + h * 0.114, top[2] + dz * 0.5 - dx * 0.211],
    )
  }
}
export function house(m: Model, x: number, y: number, z: number, r: Random) {
  const h = 3.399 + r() * 2.16,
    w = 4.1 + r()
  const roof = pick(roofs, r)
  m.box(pick(walls, r), [x, y + h / 2, z], [w, h, w])
  for (const s of [-1, 1]) {
    m.box(roof, [x + s * w * 0.25, y + h + 0.57, z], [w * 0.675, 0.26, w + 0.799], [0, 0, -s * 0.45])
    for (let j = 0; j < 2; j++)
      m.box(glass, [x - w * 0.5 - 0.027, y + h * (0.24 + 0.49 * j), z + s * 1.14], [0.074, h * 0.229, 1.21])
  }
  m.box(0xc6b6a3, [x - w * 0.5 - 0.31, y + h * 0.54, z], [0.723, 0.156, w])
  m.rod(steel, [x + 0.391, y + h, z], [x + 0.391, y + h + 2.63, z], 0.036)
  m.rod(steel, [x + 0.391, y + h + 2.45, z - 0.627], [x + 0.391, y + h + 2.45, z + 0.627], 0.028)
}

export function tower(
  m: Model,
  lit: Model,
  x: number,
  z: number,
  h: number,
  w: number,
  r: Random,
  night: boolean,
) {
  const facade = night
    ? pick([0x1a213b, 0x203653, 0x2c3359], r)
    : pick([0x537da2, 0x638fa6, 0xadb6ca, 0xb8c3cc, 0x5e8593], r)
  m.box(facade, [x, h * 0.5, z], [w, h, w])
  m.box(steel, [x, h + 0.61, z], [w * 0.59, 1.22, w * 0.58])
  if (r() > 0.66) m.cylinder(steel, [x, h + 2.7, z], 0.061, 0.103, 4.36)
  const c = night ? pick(neon, r) : pick([0x3e636f, 0x437f95, 0xb0d8de, 0x406493], r)
  for (let y = 1.265; y < h - 0.266; y += 1.976) {
    if (night && r() < 0.29) continue
    const a = night ? lit : m
    a.box(c, [x - w * 0.5 - 0.017, y, z], [0.079, 0.594, w * 0.94])
    a.box(c, [x, y, z + w * 0.5 + 0.017], [w * 0.94, 0.594, 0.079])
    a.box(c, [x, y, z - w * 0.5 - 0.017], [w * 0.94, 0.594, 0.079])
  }
  for (let i = 0; i < 6; i++) {
    const k = (i / 5 - 0.5) * 0.963 * w
    m.box(facade, [x - w * 0.5 - 0.071, h * 0.5, z + k], [0.097, h, 0.23])
    for (const s of [-1, 1]) m.box(facade, [x + k, h * 0.5, z + s * (w * 0.5 + 0.071)], [0.23, h, 0.097])
  }
  if (night) lit.box(pick(neon, r), [x, h, z], [w + 0.126, 0.23, w + 0.17])
}

export function venetian(m: Model, x: number, z: number, r: Random) {
  const stories = 2 + Math.floor(r() * 3),
    h = stories * 2.844,
    w = 8.28
  m.box(pick(terracotta, r), [x, h * 0.5, z], [7, h, w])
  m.box(0xaa452a, [x, h + 0.32, z], [7.74, 0.698, w + 0.366])
  for (let i = 0; i < stories; i++) {
    m.box(0xfff4d7, [x - 3.58, i * 2.844 + 0.174, z], [0.529, 0.258, w])
    for (let j = 0; j < 4; j++) {
      const zz = z - 3 + j * 2,
        y = i * 2.844 + 1.409
      m.box(dark, [x - 3.56, y, zz], [0.17, 1.536, 0.905])
      m.cylinder(dark, [x - 3.56, y + 0.728, zz], 0.455, 0.455, 0.177, [0, 0, PI / 2], 9)
      for (const s of [-1, 1]) m.box(0x30706b, [x - 3.576, y, zz + s * 0.634], [0.128, 1.619, 0.287])
      m.box(white, [x - 3.78, y - 0.776, zz], [0.59, 0.146, 1.196])
    }
  }
  for (let j = 0; j < 2; j++) {
    const zz = z + 2.422 * j
    for (let k = 0; k < 6; k++)
      m.cylinder(k % 2 ? 0xdb3220 : white, [x - 5.448, 0.159 + 0.474 * k, zz], 0.109, 0.109, 0.477)
  }
}
export function port(m: Model, r: Random, crane: boolean) {
  for (let i = 0; i < 14; i++) {
    const count = 1 + Math.floor(r() * 3)
    const z = i * 4.21 - 27.8
    for (let j = 0; j < count; j++)
      m.box(pick(containers, r), [6, 1.262 + j * 1.788, z], [2.55, 1.708, 4.015])
    if (i % 3 === 0) {
      m.cylinder(cement, [15, 3.395, z], 4.036, 4.036, 6.85, undefined, 14)
      m.cylinder(steel, [15, 6.833, z], 1.27, 4.05, 1.117)
    }
  }
  if (crane) {
    const c = 0xe95531
    for (const z of [-2, 3]) {
      for (const x of [1.55, 8.4]) {
        m.rod(c, [x, 0.44, z], [x, 13, z], 0.327, 0.28)
        m.rod(c, [x, 4, z], [9.95 - x, 11, z], 0.132)
      }
      m.rod(c, [6.391, 12.73, z], [6.391, 20.2, z], 0.216)
      for (const x of [-10.88, -6.77, 13.558]) m.rod(dark, [6.391, 20.2, z], [x, 12.73, z], 0.057)
      m.box(c, [1.21, 12.35, z], [26.42, 0.742, 0.463])
    }
    m.box(white, [1.89, 13.44, 0.51], [3.512, 1.565, 5.78])
    for (const z of [-1, 1]) m.rod(dark, [-3.61, 12, z], [-3.61, 7.63, z], 0.06)
    m.box(0x0c6895, [-3.613, 7.418, 0], [2.63, 1.615, 4.31])
  } else {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 6; j++)
        m.cylinder(j % 2 ? white : 0xd13019, [9.18, 1.87 + j * 3.67, i * 3 - 8], 0.913, 0.949, 3.687)
    }
  }
}

function train(m: Model) {
  for (let i = -2; i < 3; i++) {
    const x = i * 9.383
    m.box(0xe9eae7, [x, 7.592, 0], [9.255, 2.674, 2.174])
    m.box(0x1795ce, [x, 7.12, 0], [9.287, 0.291, 2.193])
    m.box(0xf38620, [x, 6.915, 0], [9.287, 0.101, 2.2])
    for (let j = -3; j <= 3; j++) m.box(0x264260, [x + j * 1.237, 7.97, 0], [0.937, 0.988, 2.213])
    for (let j = 0; j < 2; j++) m.box(0x737b8a, [x + j * 5.35 - 2.66, 9.051, 0], [1.65, 0.283, 1.231])
  }
  m.box(0x213948, [23.44, 7.87, 0], [0.148, 1.21, 2.17])
}

export function crossing(parent: T.Group, stage: StageId) {
  const span = pierOffset(stage),
    m = new Model(),
    lit = new Model()
  let moving: T.Group | undefined
  if (stage === 'rainbow') {
    m.box(white, [0, 7.045, 0], [65, 0.88, 5.581])
    for (const s of [-1, 1]) {
      for (const f of [-1, 1]) {
        m.box(white, [span * s, 15.63, f * 2.271], [1.22, 21.521, 1.271])
        lit.box(0xffb057, [span * s, 15.63, f * 2.93], [0.214, 21.433, 0.126])
      }
      m.box(white, [span * s, 25.72, 0], [1.33, 1.47, 6.127])
      m.box(white, [span * s, 11.42, 0], [1.33, 0.943, 6.127])
    }
    const height = (x: number) =>
      Math.abs(x) > span ? 26 - (Math.abs(x) - span) * 0.84 : 13 + 13 * (x / span) ** 2
    for (let i = -29; i < 29; i++) {
      for (const f of [-1, 1]) {
        lit.rod(
          neon[Math.floor((i + 29) / 12)],
          [i, height(i), f * 2.43],
          [i + 1, height(i + 1), f * 2.43],
          0.101,
        )
        m.rod(white, [i, height(i), f * 2.43], [i, 7.153, f * 2.43], 0.039)
      }
      lit.box(i % 2 ? 0xffbd41 : 0xfffbdb, [i, 7.316, 2.815], [0.197, 0.126, 0.092])
    }
    lit.mesh(parent, 'lit')
  } else if (stage === 'venice') {
    m.box(0xf4d497, [0, 5.987, 0], [28, 0.859, 3.245])
    for (let i = -13; i < 14; i++) {
      m.box(white, [i, 6.967, 0], [0.185, 1.39, 3.226])
      m.box(white, [i, 7.569, 0], [1.017, 0.193, 3.255])
    }
    for (const x of [-9.25, 0, 9.25]) m.torus(0xf1c897, [x, 0.592, 1.378], 5.065, 0.517, [0, 0, 0], PI, 20)
  } else {
    const c = stage === 'river' ? 0xd93826 : 0x597990
    m.box(dark, [0, 5.82, 0], [55, 0.597, 3.611])
    if (stage === 'river') {
      moving = group(parent)
      const t = new Model()
      train(t)
      t.mesh(moving)
    }
    for (const f of [-1, 1]) {
      const z = f * 1.681
      m.box(c, [0, 10.295, z], [52, 0.288, 0.271])
      m.box(c, [0, 6.143, z], [52, 0.555, 0.277])
      for (let j = -8; j < 8; j++)
        m.rod(c, [j * 3.22, j % 2 ? 6.2 : 10.3, z], [(j + 1) * 3.22, j % 2 ? 10.3 : 6.2, z], 0.163, 0.163, 5)
    }
  }
  m.mesh(parent)
  return moving
}

export function airliner(parent: T.Object3D) {
  const m = new Model()
  m.orb(white, [0, 0, 0], [8.471, 0.908, 0.907], undefined, 18)
  m.orb(0x0b509f, [0, -0.224, 0], [7.936, 0.767, 0.929])
  for (let j = -11; j < 12; j++) m.orb(dark, [j * 0.49, 0.289, 0], [0.144, 0.123, 0.939], undefined, 6)
  for (const s of [-1, 1]) {
    m.quad(white, [2.22, 0.039, 0], [-2.477, 0.49, 8.12 * s], [-3.326, 0.557, 8.155 * s], [-1.725, 0.063, 0])
    m.rod(white, [1.063, -0.715, s * 3.49], [-1.007, -0.697, s * 3.516], 0.561, 0.461)
    m.rod(dark, [1.111, -0.711, s * 3.49], [1.063, -0.711, s * 3.49], 0.489)
    m.box(white, [-6.15, 0.278, s * 1.537], [1.521, 0.109, 3.15], [0, -s * 0.334, 0])
  }
  m.quad(0x0a60bf, [-4.688, 0.151, 0], [-7.91, 3.315, 0], [-8.963, 3.31, 0], [-7.583, 0.131, 0])
  const g = group(parent)
  m.mesh(g)
  return g
}
