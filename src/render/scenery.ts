import * as T from 'three'
import { bridge, TILE } from '../game/course'
import { locate, LAP_LENGTH } from '../game/stages'
import { randomStream } from '../game/math'
import { Model, PI, disposeModel, group, sign } from './geometry'
import { flag, lightTower, scoreboard, turnBuoy, venueStand } from './venue'
import { crossing, airliner, house, oak, port, tower, venetian } from './architecture'
import { landscape, celestial } from './landscape'
import { SUITS } from './boat'

type Tile = { root: T.Group; train?: T.Group; plane?: T.Group; balloons?: T.Group }

function makeTile(start: number): Tile {
  const root = new T.Group(),
    obj: Tile = { root }
  const { stage, offset } = locate(start + 0.01),
    k = stage.id,
    n = Math.floor(offset / TILE)
  const rand = randomStream(start + 724)
  const isPool = k === 'pool',
    quay = stage.width + 2.25
  for (const side of [-1, 1]) {
    const bank = group(root, [quay * side, 0, 0], [0, side === 1 ? 0 : PI, 0])
    const m = new Model(),
      lit = new Model()
    if (isPool || ['airport', 'canal', 'bay', 'rainbow', 'venice'].includes(k)) {
      m.box(0x647787, [16, 0.037, 0], [32.123, 0.971, 60])
      m.box(0xe6e3d6, [0.119, 0.531, 0], [0.47, 0.13, 60])
      for (let i = 0; i < 12; i++) m.box(0x3f4e59, [-0.123, 0.22, i * 5 - 28], [0.174, 0.605, 0.672])
    }
    if (isPool) {
      if (side === 1 && n % 3 !== 2) {
        venueStand(group(bank, [0.1, 0, 0]), 57, n, n % 3 === 0)
      } else if ((side === -1 && n % 3 === 1) || side === 1) {
        scoreboard(group(bank, [2, 0, 0]))
        for (let i = 0; i < 2; i++) lightTower(m, [2, 0, i * 41 - 21], 1.036)
      } else {
        for (let i = 0; i < 11; i++) flag(m, 1.1, 0.4, i * 5.51 - 28, SUITS[i % 6], 2.55, 1.663)
        if (n % 3 === 0) {
          m.box(0xeff8f7, [3, 2.795, -3], [4.995, 5.472, 6.756])
          m.box(0x084c79, [3, 4.246, -3], [5.186, 1.899, 6.884])
          m.box(0xd9e2e4, [3, 5.573, -3], [6.494, 0.457, 7.959])
          m.cylinder(0xef5227, [2, 6.162, -3], 0.348, 0.378, 0.834)
          sign(bank, '多 摩 川', [0.44, 2.371, -3], [5.681, 1.582], [0, -PI / 2, 0], '#025591')
        }
        lightTower(m, [1.6, 0, 16], 1.04)
      }
      // The solid grandstand occupies the right bank. Only the far tree line is visible over it.
      const trees = side === 1 && n % 3 !== 2 ? 5 : 12
      for (let j = 0; j < trees; j++) {
        const z = ((j + 0.5) * TILE) / trees - 30
        oak(m, 11 + rand() * 4, 0.3, z, 1.26 + rand() * 0.8, rand)
        if (trees > 5 && j % 3 === 0) house(m, 18, 0.5, z, rand)
      }
      for (let i = 0; i < 50; i++)
        m.cylinder(
          i % 10 < 5 ? 0xff5028 : 0xfdf3ca,
          [-0.842, 0.058, i * 1.2 - 29.4],
          0.096,
          0.096,
          1.069,
          [PI / 2, 0, 0],
          7,
        )
      for (let j = 0; j < 2; j++) turnBuoy(m, [-2.608, 0, j * 32 - 17.78], 1.089, false)
    } else if (k === 'river') {
      m.box(0x6bae49, [13, 0.056, 0], [26, 1.17, 60])
      m.box(0x77bd4e, [11.499, 1.727, 0], [8.883, 1.188, 60], [0, 0, 0.305])
      m.box(0xb8b5ae, [16, 3.216, 0], [2.12, 0.228, 60])
      for (let i = 0; i < 9; i++) {
        const z = i * 7.1 - 28
        house(m, 21, 2.43, z, rand)
        if (rand() > 0.26) oak(m, 12, 0.628, z, 0.957 + rand() * 0.753, rand)
      }
      if (n % 2 === 0) {
        m.cylinder(0xcf9f64, [5, 0.659, -1], 4.46, 4.46, 0.047, [0, PI / 4, 0], 4)
        for (let i = 0; i < 4; i++)
          m.box(
            0xfffff2,
            [5 + Math.sin((i * PI) / 2) * 4.392, 0.694, -1 + Math.cos((i * PI) / 2) * 4.392],
            [0.459, 0.053, 0.459],
          )
        for (let i = 0; i < 5; i++) {
          const z = -12.31 + i * 1.68
          m.cylinder(0x276456, [2.15, 2.3, z], 0.048, 0.052, 3.61)
        }
        for (let i = 0; i < 9; i++) m.box(0x327165, [2.15, 0.76 + i * 0.391, -8.95], [0.019, 0.036, 6.71])
      } else for (let i = 0; i < 7; i++) oak(m, 2, 0.49, i * 8 - 24, 1.172 + rand() * 0.674, rand)
    } else if (k === 'airport') {
      m.box(0x65737b, [10, 0.53, 0], [20, 0.125, 60])
      for (let i = 0; i < 12; i++) {
        lit.box(0xffbd3d, [1, 0.775, i * 5 - 27], [0.211, 0.308, 0.382])
        m.box(0xfffcde, [7, 0.619, i * 5 - 27], [0.357, 0.03, 2.835])
      }
      m.box(0xabc6cd, [22, 2.93, 0], [11.373, 5.381, 57])
      m.box(0x476f91, [16.196, 3.128, 0], [0.189, 3.098, 56.117])
      m.box(0xededdf, [21.496, 5.887, 0], [13.068, 0.383, 58.221])
      if (n % 2 === (side === 1 ? 0 : 1)) {
        m.cylinder(0xdcded9, [14, 6.7, -7], 1.6, 2.039, 13.068)
        m.cylinder(0x424f63, [14, 14.28, -7], 3.52, 1.91, 3.633)
        m.cylinder(0xd9e8ea, [14, 16.173, -7], 3.535, 3.649, 0.395)
        m.cylinder(0xf0f6f3, [14, 17.493, -7], 0.077, 0.134, 3.427)
        lit.orb(0xff3324, [14, 19.36, -7], [0.198, 0.246, 0.182])
      }
    } else if (k === 'bay') port(m, rand, n % 2 === (side > 0 ? 1 : 0))
    else if (k === 'canal' || k === 'rainbow') {
      const night = k === 'rainbow'
      for (let i = 0; i < 5; i++) {
        const z = i * 12 - 24
        tower(m, lit, 9 + rand() * 8, z, 8 + rand() * 29, 7 + rand() * 4, rand, night)
        tower(m, lit, 24 + rand() * 7, z, 22 + rand() * 34, 10.151, rand, night)
        if (i % 2 === 0) oak(m, 1.26, 0.447, z, 0.775, rand)
      }
      if (night) lit.box(0x60deff, [0.437, 0.841, 0], [0.346, 0.262, 59.473])
    } else if (k === 'venice') {
      for (let i = 0; i < 7; i++) venetian(m, 4.485, i * 8.569 - 25.71, rand)
      if (n % 3 === 1) {
        m.box(0xb84b31, [11, 9, 0], [4.294, 18.828, 4.481])
        m.box(0xffeed0, [11, 19.44, 0], [5.156, 2.412, 5.181])
        m.cylinder(0x397362, [11, 23.408, 0], 0.08, 3.55, 6.044, [0, PI / 4, 0], 4)
      }
    } else landscape(m, lit, k, rand, n, side)
    m.mesh(bank)
    lit.mesh(bank, 'lit')
  }
  if (k === 'pool' && n === 0) {
    const m = new Model()
    for (const s of [-1, 1]) {
      m.cylinder(0xe73019, [s * 11.135, 3.644, -7], 0.125, 0.206, 7.372)
      for (let i = 0; i < 5; i++)
        m.cylinder(0xf7f8f7, [s * 11.135, 0.62 + i * 1.393, -7], 0.212, 0.212, 0.724)
      flag(m, s * 11.135, 7.069, -7, 0xff3b1e, 1.955, 1.14)
    }
    for (let i = 0; i < 46; i++)
      m.box(i % 2 ? 0x17497b : 0xffffff, [i * 0.49 - 11.05, 0.076, -7], [0.49, 0.044, 0.34])
    m.rod(0x646d75, [-11.118, 7.45, -7], [11.118, 7.45, -7], 0.037)
    const c = [0xd31918, 0xf9e631, 0x1d9c50, 0x1289db, 0xfffaf9]
    for (let i = 0; i < 22; i++) {
      const x = i - 10.5
      m.quad(
        c[i % 5],
        [x - 0.43, 7.45, -7],
        [x + 0.43, 7.45, -7],
        [x + 0.012, 6.792, -6.908],
        [x - 0.012, 6.792, -6.908],
      )
    }
    m.mesh(root)
    sign(root, 'START', [0, 6.717, -6.811], [6.31, 1.439], [0, 0, 0], 'white', '#0952ad', true)
  }
  if (bridge(k, n)) obj.train = crossing(root, k)
  if (k === 'airport' && n % 3 === 1) obj.plane = airliner(root)
  if (['falls', 'bermuda', 'saturn', 'galaxy', 'edge', 'hole'].includes(k)) celestial(root, k, n)
  return obj
}

/** Four visible tiles plus one in reserve. No coordinate grows with kilometres on the odometer. */
export class Scenery {
  root = new T.Group()
  private active = new Map<number, Tile>()
  private cursor = -Infinity
  /** Use idle title frames to prepare one starting tile at a time. */
  prepareStart() {
    if (this.cursor >= 1) {
      for (const { root } of this.active.values()) disposeModel(root)
      this.active.clear()
      this.cursor = -Infinity
    }
    if (this.active.size >= 5) return
    this.add(this.active.size)
  }
  private add(index: number) {
    const obj = makeTile((index * TILE) % LAP_LENGTH)
    this.active.set(index, obj)
    this.root.add(obj.root)
  }
  update(flow: number, elapsed: number, low = false) {
    const current = Math.floor(flow / TILE)
    if (this.cursor !== current) {
      this.cursor = current
      for (const [index, object] of this.active) {
        if (index < current - 1 || index > current + 4) {
          disposeModel(object.root)
          this.active.delete(index)
        }
      }
      for (let n = Math.max(0, current - 1); n <= current + 4; n++) {
        if (!this.active.has(n)) this.add(n)
      }
    }
    for (const [index, tile] of this.active) {
      const z = flow - index * TILE - TILE * 0.5
      tile.root.position.z = z
      tile.root.visible = z < 49 && z > -(low ? 151 : 206)
      if (tile.train) tile.train.position.x = Math.sin(elapsed * 0.49) * 19.45
      if (tile.plane) {
        const x = -z * 0.45 - 4.8
        tile.plane.position.set(x, 10.31 + 0.009 * x, 0)
        tile.plane.rotation.z = -0.085
      }
    }
  }
}
