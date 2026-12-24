import * as T from 'three'
import { randomStream } from '../game/math'
import { Model, PI, group, panel, sign, type Vec } from './geometry'
import { SUITS } from './boat'

const navy = 0x07498b,
  trim = 0xfdfdf5,
  iron = 0x7d9bb3,
  dark = 0x263c5b
export function lightTower(m: Model, p: Vec, scale = 1) {
  const [x, y, z] = p
  m.cylinder(iron, [x, y + 5.6 * scale, z], 0.106 * scale, 0.199 * scale, 11.2 * scale)
  m.box(dark, [x, y + 11.4 * scale, z], [0.32 * scale, 1.17 * scale, 2.7 * scale], [0, 0, 0.22])
  for (let i = -3; i <= 3; i++)
    for (let j = 0; j < 3; j++)
      m.box(
        0xfffee3,
        [x - (0.243 + 0.07 * j) * scale, y + (11.06 + j * 0.342) * scale, z + i * 0.365 * scale],
        [0.135 * scale, 0.29 * scale, 0.302 * scale],
        [0, 0, 0.22],
      )
  m.box(iron, [x, y + 10.7 * scale, z], [0.78 * scale, 0.09 * scale, 2.95 * scale])
}
export function flag(m: Model, x: number, y: number, z: number, c: number, h = 2.8, len = 1.32) {
  m.cylinder(trim, [x, y + h * 0.5, z], 0.019, 0.023, h, undefined, 6)
  m.orb(0xffba10, [x, y + h, z], [0.047, 0.047, 0.047], undefined, 6)
  m.surface(c, 8, 1, (u, v) => [
    x + len * 0.136 * Math.sin(u * 5.6),
    y + h - 0.07 - len * (0.11 * u + 0.57 * v - 0.06 * Math.sin(6 * u)),
    z + len * u,
  ])
}

export function turnBuoy(m: Model, p: Vec, scale = 1, detail = true) {
  const [x, y, z] = p
  const red = 0xff281e
  for (let i = 0; i < 3; i++)
    m.cylinder(
      [red, trim, red][i],
      [x, y + (0.225 + i * 0.291) * scale, z],
      (0.385 - 0.138 * i) * scale,
      (0.52 - 0.138 * i) * scale,
      0.303 * scale,
      undefined,
      detail ? 24 : 12,
    )
  m.torus(
    0xff4b28,
    [x, y + 0.105 * scale, z],
    0.508 * scale,
    0.069 * scale,
    [PI / 2, 0, 0],
    2 * PI,
    detail ? 24 : 10,
  )
  m.orb(
    0xfffae1,
    [x, y + 0.971 * scale, z],
    [0.109 * scale, 0.085 * scale, 0.109 * scale],
    undefined,
    detail ? 14 : 6,
  )
}

export function venueStand(parent: T.Object3D, length: number, seed: number, main = false) {
  const m = new Model(),
    rand = randomStream(seed)
  // Local spectator stands face the water on -X.
  m.box(0xd9e0de, [4.2, 0.37, 0], [8.45, 1.15, length])
  m.box(0x183b54, [4.9, 2.72, 0], [6.1, 4.06, length])
  m.box(navy, [1.36, 0.915, 0], [0.77, 0.445, length])
  m.box(trim, [2.35, 3.23, 0], [5.88, 0.208, length + 0.4])
  m.box(0x006abe, [-0.57, 3.17, 0], [0.27, 0.372, length + 0.44])
  m.box(trim, [-0.707, 3.39, 0], [0.126, 0.107, length + 0.52])
  m.box(0x113d63, [3.55, 5.16, 0], [3.44, 2.63, length])
  m.box(0x2f8db0, [1.748, 4.71, 0], [0.279, 1.872, length])
  m.box(0x7ddbea, [1.568, 4.49, 0], [0.119, 0.53, length])
  m.box(trim, [1.46, 5.45, 0], [0.87, 0.098, length])
  m.box(0x1b4872, [1.199, 5.9, 0], [0.871, 0.85, length])
  m.box(trim, [2.49, 6.68, 0], [8.45, 0.219, length + 1], [0, 0, -0.069])
  m.box(0x1776bd, [-1.72, 6.923, 0], [0.12, 0.32, length + 1])
  m.box(trim, [-1.852, 7.09, 0], [0.18, 0.094, length + 1])
  m.box(iron, [3.36, 6.4, 0], [0.09, 0.87, length])
  const spans = Math.ceil(length / 4.5)
  for (let i = 0; i <= spans; i++) {
    const z = (i / spans - 0.5) * length
    m.box(trim, [0.69, 2.07, z], [0.22, 2.59, 0.28])
    m.box(trim, [1.403, 4.61, z], [0.225, 2.66, 0.155])
    m.box(trim, [0.343, 6.487, z], [4.21, 0.175, 0.155], [0, 0, -0.206])
    m.rod(trim, [1.44, 5.55, z], [-1.46, 6.832, z], 0.067)
    m.box(trim, [1.427, 4.473, z + 1.1], [0.107, 1.847, 0.074])
    for (let j = 0; j < 3; j++) m.box(iron, [1.45, 4.65, z + j * 0.97], [0.065, 1.64, 0.044])
    if (i % 2 === 0) flag(m, 1.25, 6.78, z, SUITS[(i / 2) % 6], 2.43, 1.36)
  }
  // Painted spectators, with gaps at the stairs and railings in front.
  for (let i = 0; i < 4; i++) {
    m.box(i % 2 ? 0x0e607d : 0x4589ae, [0.95 + i * 0.47, 1.012 + 0.36 * i, 0], [0.574, 0.37, length])
    for (let z = -length / 2; z < length / 2; z += 0.4) {
      if (rand() < 0.21 || Math.abs(z % 6.13) < 0.3) continue
      const y = 1.41 + 0.36 * i,
        x = 0.817 + i * 0.47
      const shirt = [0xe6ecff, 0x4594ff, 0x134466, 0x4e7287, 0xdabe71, 0x382b37, 0x7ecfc4, 0xea4331][
        Math.floor(rand() * 8)
      ]
      const cap = rand() < 0.69 ? 0x473939 : 0xffdfa3
      m.quad(
        shirt,
        [x, y - 0.16, z - 0.148],
        [x, y - 0.16, z + 0.148],
        [x + 0.038, y + 0.15, z + 0.113],
        [x + 0.038, y + 0.15, z - 0.113],
      )
      m.quad(
        cap,
        [x + 0.037, y + 0.141, z - 0.08],
        [x + 0.037, y + 0.141, z + 0.08],
        [x + 0.041, y + 0.29, z + 0.075],
        [x + 0.041, y + 0.29, z - 0.075],
      )
    }
  }
  for (let i = 0; i < 3; i++) m.box(trim, [0.288, 1.14 + i * 0.168, 0], [0.045, 0.036, length])
  for (let z = -length / 2; z < length / 2; z += 1.62) m.box(trim, [0.294, 1.16, z], [0.048, 0.706, 0.048])
  if (main) {
    m.box(0xf9fcfa, [1.06, 7.72, 0], [0.45, 1.81, 17.31])
    sign(parent, 'TAMAGAWA', [0.816, 7.753, 0], [16.5, 1.66], [0, -PI / 2, 0], '#045498', '#fdfefd', true)
    for (const z of [-length * 0.43, length * 0.43]) lightTower(m, [1.45, 0, z], 1.13)
  }
  for (let i = 0; i < 3; i++) {
    const z = (length * (i - 1)) / 3
    panel(
      parent,
      'banner' + i,
      [-0.026, 0.65, z],
      [length / 3, 0.613],
      [0, -PI / 2, 0],
      (ctx, w, h) => {
        ctx.fillStyle = ['#074f90', '#e33b28', '#057abd'][i]
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = '#fff'
        ctx.textAlign = 'center'
        ctx.font = 'italic 1000 ' + h * 0.88 + 'px sans-serif'
        ctx.fillText(
          [
            'BOAT RACING     ▶▶     TAMAGAWA',
            '多 摩 川 ボ ー ト レ ー ス 場',
            'TAMAGAWA     ▶▶     BOAT RACING',
          ][i],
          w * 0.5,
          h * 0.83,
          w * 0.95,
        )
      },
      1024,
    )
  }
  m.mesh(parent)
}

export function scoreboard(parent: T.Object3D) {
  const m = new Model()
  m.box(0xb8c8c9, [0.48, 3, 0], [2.28, 5.92, 11.16])
  m.box(0x142f50, [-0.79, 4.63, 0], [0.39, 5.94, 12.95])
  m.box(0x1688bf, [-0.8, 7.7, 0], [0.69, 0.159, 13.35])
  panel(
    parent,
    'score',
    [-1.01, 4.62, 0],
    [12.53, 5.51],
    [0, -PI / 2, 0],
    (ctx, w, h) => {
      ctx.fillStyle = '#0c2231'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = 'white'
      ctx.font = 'italic 900 43px sans-serif'
      ctx.fillText('TAMAGAWA   1R', 28, 54)
      ctx.fillStyle = '#ffcc34'
      ctx.fillText('START   00.00', 618, 54)
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = '#' + SUITS[i].toString(16).padStart(6, '0')
        ctx.fillRect(24, 75 + i * 57, 90, 52)
        ctx.fillStyle = i === 1 || i === 2 || i === 3 ? 'white' : 'black'
        ctx.fillText(String(i + 1), 52, 119 + 57 * i)
        ctx.fillStyle = '#ffac28'
        ctx.font = 'bold 36px monospace'
        ctx.fillText(
          ['多摩川', '府 中', '東 京', '大 阪', '福 岡', '埼 玉'][i] +
            '   ' +
            (4338 + 137 * i) +
            '     A' +
            (1 + (i % 2)) +
            '    0.' +
            (12 + i) +
            '     6.' +
            (82 + i),
          140,
          116 + i * 57,
        )
        ctx.fillStyle = '#315465'
        ctx.fillRect(136, 128 + i * 57, 858, 2)
      }
    },
    1024,
  )
  flag(m, 0, 7.73, -5.1, 0xff3519, 2.6, 1.15)
  flag(m, 0, 7.73, 5.1, trim, 2.6, 1.15)
  m.mesh(parent)
}

export function titleVenue(scene: T.Object3D) {
  const venue = group(scene)
  const m = new Model(),
    rand = randomStream(558)
  const stand = group(venue, [50, 0, 42])
  venueStand(stand, 64, 777, true)
  scoreboard(group(venue, [48, 0, -14]))
  for (const z of [-26, -3, 91]) lightTower(m, [47.1, 0, z], 0.95 + rand() * 0.48)
  for (let i = 0; i < 146; i++) {
    const z = i * 1.35 - 35,
      x = 60 + rand() * 7
    m.rock(rand() > 0.5 ? 0x549f66 : 0x3d895a, [x, 3.1, z], [3 + rand() * 2, 2 + rand() * 5, 3], undefined, 1)
    if (i % 6 === 0 && (z < 29 || z > 49)) {
      const h = 5 + rand() * 8
      m.box(0xdbe5e6, [x + 16, h * 0.5, z], [7, h, 6])
      for (let f = 1; f < h; f += 1.65) m.box(0x6195b1, [x + 12.45, f, z], [0.21, 0.84, 5.55])
    }
  }
  m.box(0x678495, [48, 0.047, 32], [3, 0.58, 258])
  m.box(0xfdf8eb, [46.492, 0.275, 32], [0.28, 0.127, 258])
  for (let z = -34; z < 77; z += 0.62) {
    const i = Math.round(z / 0.62)
    m.cylinder(i % 9 < 4 ? 0xff5834 : 0xfdf3ca, [17.45, 0.028, z], 0.069, 0.069, 0.585, [PI / 2, 0, 0], 7)
  }
  for (let j = 0; j < 10; j++) flag(m, 45.7, 0.46, 72 + j * 2.43, SUITS[j % 6], 2.63, 0.89)
  turnBuoy(m, [5.5, 0, 1.32], 0.99)
  turnBuoy(m, [3.22, 0, 9.72], 1.07)
  m.mesh(venue)
  return venue
}
