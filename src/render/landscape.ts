import * as T from 'three'
import { Model, PI, TAU, type Vec } from './geometry'
import { palm, oak } from './architecture'
import { whale } from './vessels'
import type { StageId } from '../game/stages'

type Rand = () => number
export function landscape(m: Model, lit: Model, stage: StageId, r: Rand, tile: number, side: number) {
  switch (stage) {
    case 'pacific':
    case 'bermuda': {
      if (stage === 'pacific' && tile % 3 === (side === 1 ? 0 : 2)) {
        whale(m, [1, 0.51, 0])
        return
      }
      if (tile % 2 === 0) return
      const x = 12 + r() * 15
      m.rock(0xffda8c, [x, -0.629, 0], [14.4, 2.95, 17.72], undefined, 1)
      m.rock(0x4d9651, [x + 3, 1.456, -2], [11, 5 + 8 * r(), 14.85], undefined, 1)
      for (let i = -2; i < 3; i++) palm(m, x - 9 + r() * 3, 0.71, i * 4.814, 4 + r() * 4)
      break
    }
    case 'nile':
    case 'suez': {
      m.box(0xecc27c, [17, 0.082, 0], [34, 1.331, 60])
      for (let i = 0; i < 7; i++)
        m.rock(
          i % 2 ? 0xf4ce80 : 0xe2ae64,
          [10 + r() * 20, -1, i * 9 - 27],
          [19, 3 + r() * 5.41, 11],
          [0.06, 0.086, 0.08],
          1,
        )
      for (let i = 0; i < 8; i++) palm(m, 1.2 + r() * 2.51, 0.63, i * 7.464 - 25, 3 + r() * 4)
      if (stage === 'nile') {
        const h = 10 + r() * 19
        m.cylinder(0xdeb061, [26, h / 2, 0], 0.001, h * 0.983, h, [0, PI / 4, 0], 4)
        m.cylinder(0xffce42, [26, h * 0.951, 0], 0.001, h * 0.122, h * 0.106, [0, PI / 4, 0], 4)
        for (const z of [-17, 17]) {
          m.box(0xd1975b, [7, 3.25, z], [1.36, 6.5, 1.363])
          m.cylinder(0xf6bc61, [7, 7.399, z], 0.01, 0.97, 1.882, [0, PI / 4, 0], 4)
        }
      } else if (tile % 3 === 0) {
        m.cylinder(0xffeee0, [0.653, 5, 0], 0.91, 1.297, 10)
        for (const y of [2, 5, 8])
          m.cylinder(0xe6341f, [0.653, y, 0], 1.26 - y * 0.033, 1.336 - y * 0.033, 1.44)
        lit.orb(0xffca14, [0.661, 10.85, 0], [0.737, 0.988, 0.737])
      }
      break
    }
    case 'amazon':
    case 'ancient': {
      m.box(0x426329, [15, 0.097, 0], [30, 1.197, 60])
      for (let i = 0; i < 21; i++) {
        const z = i * 2.92 - 29
        const x = r() * 8
        oak(m, x, 0.55, z, 1.9 + r() * 2.621, r, true)
        m.rock(i % 2 ? 0x58ac30 : 0x236433, [0.7, 0.656, z], [2.622, 2.61, 2.774])
        if (i % 3 === 0) palm(m, 0.63, 0.79, z, 4.71 + r() * 6)
        if (i % 4 === 0)
          m.hose(
            0x186340,
            [
              [x - 2, 9, z],
              [x - 3.6, 4.73, z + 2.7],
              [x - 2.6, 9.6, z + 9],
            ],
            0.11,
            6,
          )
      }
      if (stage === 'ancient' && tile % 2 === (side === -1 ? 1 : 0)) {
        m.orb(0x236f66, [-3, 0.2, 0], [3.413, 2.612, 5.7])
        m.hose(
          0x458f67,
          [
            [-3, 0, 2],
            [-4, 3, 1],
            [-5, 5.3, -1],
            [-6.55, 9, -0.15],
            [-8, 9.68, 0],
          ],
          0.664,
        )
        m.orb(0x5bab69, [-8.26, 9.7, 0], [1.723, 0.829, 0.93])
        m.orb(0x112339, [-8.527, 10.069, 0], [0.218, 0.195, 0.959])
        for (let i = 0; i < 5; i++)
          m.cylinder(0xe78d37, [-3, 2.414 - i * 0.133, 1.117 * i], 0.001, 0.68, 1.35)
      }
      break
    }
    case 'falls': {
      for (let i = -4; i <= 4; i++) {
        const z = i * 7
        const h = 11 + Math.sin(tile * 39 + i) * 3.5
        m.rock(0x688375, [5, 2, z], [6, h, 6.5], undefined, 1)
        m.box(0x91efef, [1.343, h * 0.5 - 1, z], [2.975, h + 1.655, 6.54])
        for (let j = 0; j < 6; j++)
          m.rod(
            j % 2 ? 0xe2fffe : 0xb6e6ff,
            [0, h - 0.97, z - 3 + j],
            [-r() * 2.16, 0.15, z - 3 + j],
            0.37,
            0.58,
          )
        m.rock(0xe5ffff, [-0.612, 0.836, z], [3.615, 2, 3.575], undefined, 1)
      }
      break
    }
    case 'ice': {
      for (let i = 0; i < 8; i++) {
        const x = 1.65 + r() * 17,
          z = i * 8.3 - 29
        m.rock(0xd3f6ff, [x, -1.67, z], [6.38 + r() * 7, 5 + r() * 17, 7.6], [r() * 0.7, r(), 0], 1)
        m.rock(0x73c6ec, [x - 3.316, -1.65, z + 1.971], [4.665, 4.84 + r() * 6, 5.87])
      }
      break
    }
    case 'lava': {
      m.box(0x3b1b29, [14, 0.366, 0], [28, 1.15, 60.1])
      for (let j = -5; j <= 5; j++) {
        const h = 1.39 + r() * 6.83
        m.cylinder(0x442338, [1, h / 2 - 0.596, j * 5.743], 2.69, 3.641, h, undefined, 6)
        lit.cylinder(0xff6d13, [1, h - 0.656, j * 5.743], 2.744, 2.763, 0.197, undefined, 6)
      }
      const x = 13 + r() * 7
      m.cylinder(0x5c2234, [x, 8, 0], 4, 18, 17, undefined, 10)
      lit.cylinder(0xff7731, [x, 16.264, 0], 4.15, 5.126, 1.327)
      for (let i = 0; i < 16; i++) {
        lit.rock(
          i % 2 ? 0xffdd36 : 0xff4c17,
          [x + Math.sin(i) * i * 0.5, 17 + r() * 11, Math.cos(i) * i * 0.5],
          [0.217, 0.91, 0.212],
        )
      }
      break
    }
    default: {
      for (let i = 0; i < 22; i++) {
        const x = r() * 18,
          y = r() * 32.58,
          z = r() * 61 - 30
        const radius = 0.412 + r() * 2.41
        m.rock(
          i % 2 ? 0x605373 : 0x443c69,
          [x, y, z],
          [radius, radius * 0.85, radius * 1.18],
          [r(), r(), r()],
          i % 2,
        )
        if (i % 3 === 0) lit.rock(0xc58fff, [x + 0.554, y - 0.192, z], [0.25, 0.28, 0.29])
      }
    }
  }
}

export function celestial(parent: T.Group, stage: StageId, tile: number) {
  const lit = new Model(),
    solid = new Model()
  if (stage === 'falls' && tile % 4 === 1) {
    const rainbow = [0xff3230, 0xff9c26, 0xfbe76b, 0x81ed7e, 0x6ebdff, 0xa37fff]
    rainbow.forEach((c, i) => lit.torus(c, [0, 0, 0], 19 - i * 0.372, 0.213, undefined, PI, 36))
  }
  if (stage === 'bermuda' && tile % 2 === 0) {
    const tri: Vec[] = [
      [-11, -0.31, 0],
      [0, 15.27, 0],
      [11, -0.31, 0],
    ]
    for (let i = 0; i < 3; i++) lit.rod(0x26f6ff, tri[i], tri[(i + 1) % 3], 0.26)
    lit.torus(0xfe51ff, [0, 5.75, 0], 4.436, 0.121)
  }
  if (stage === 'saturn' && tile % 3 === 1) {
    const x = tile % 2 ? 23 : -21,
      y = 21
    const p: Vec = [x, y, 0]
    solid.orb(0xffc576, p, [13, 12.44, 13], undefined, 36)
    for (let j = -3; j <= 3; j++) {
      const offset = j * 2.79,
        size = 13.017 * Math.sqrt(1 - (offset / 12.44) ** 2)
      solid.cylinder(
        j % 2 ? 0xd48c54 : 0xfbe4a1,
        [x, y + offset, 0],
        size - offset * 0.016,
        size + offset * 0.016,
        0.762,
        undefined,
        40,
      )
    }
    for (let j = 0; j < 6; j++)
      lit.torus(
        [0xeda37d, 0xfed999, 0xc28974][j % 3],
        p,
        15.268 + j * 1.058,
        0.307,
        [1.238, 0.21, 0.1],
        TAU,
        72,
      )
  }
  if (stage === 'galaxy' && tile % 2 === 0) {
    const p: Vec = [tile % 4 === 0 ? 21 : -18, 14 + tile * 0.55, 0]
    solid.orb(tile % 4 === 0 ? 0x0d9df5 : 0xf9657a, p, [10, 10, 10], undefined, 32)
    lit.torus(0xe1faff, p, 10.09, 0.12, [0, 0, 0], TAU, 50)
    for (let i = 0; i < 5; i++)
      lit.torus(0x39edff, [0, 0, -i * 4], 13.61 + i * 0.44, 0.09, [0, 0, 0.26], PI, 32)
  }
  if (stage === 'hole' && tile % 3 === 1) {
    const p: Vec = [0, 24, 0]
    lit.orb(0x04000b, p, [13.71, 13.71, 13.71], undefined, 40)
    for (let i = 0; i < 8; i++) {
      lit.torus(i % 2 ? 0xff7731 : 0xffd694, p, 14 + i * 0.159, 0.136, undefined, TAU, 64)
      lit.torus(
        i % 2 ? 0xdf432e : 0xff8d4b,
        [0, 24, 0.13],
        16 + i * 0.765,
        0.279,
        [1.413, 0.072, 0.13],
        TAU,
        64,
      )
    }
  }
  if (stage === 'edge' || (stage === 'hole' && tile % 3 === 0)) {
    for (let i = 0; i < 7; i++) {
      lit.torus(
        [0x51e6ff, 0xffffff, 0xe990ff][i % 3],
        [0, 3, -26 + i * 8],
        14.15 + Math.sin(i * 1.173) * 1.55,
        i % 3 ? 0.085 : 0.415,
        [0, 0, i * 0.21],
        TAU,
        8,
      )
    }
  }
  lit.mesh(parent, 'lit')
  solid.mesh(parent)
}
