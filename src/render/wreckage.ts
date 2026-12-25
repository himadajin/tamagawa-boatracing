import * as T from 'three'
import { SHIPS, type Obstacle } from '../game/course'
import { clamp, randomStream } from '../game/math'
import type { Race } from '../game/race'
import { asteroid, breccia } from './asteroids'
import type { WakeField } from './hydrodynamics'
import { containerPaint } from './marine'
import { surfaceMaterial } from './materials'

type Shape = 'shell' | 'splinter' | 'block' | 'rock'
interface Makeup {
  /** Relative frequencies of the fragment shapes. */
  shapes: Partial<Record<Shape, number>>
  colors: number[]
  count: number
  /** Typical fragment size in metres. */
  size: number
}
const boat = (...colors: number[]): Makeup => ({
  shapes: { shell: 4, splinter: 1 },
  colors,
  count: 20,
  size: 0.42,
})
// What each hull is made of decides what comes off it.
const makeup: Record<Obstacle, Makeup> = {
  buoy: { shapes: { shell: 1 }, colors: [0x245a3c, 0x1b2320, 0xa33a2c], count: 9, size: 0.26 },
  skiff: boat(0xd8d9d2, 0x59666b, 0xb7b9b3),
  racer: boat(0xedece5, 0x242c32, 0xd9d7cf, 0x9e8353),
  gold: boat(0xd9a53a, 0xf0cf73, 0x8a6423),
  gondola: {
    shapes: { splinter: 3, shell: 1 },
    colors: [0x1c1b19, 0x5a3d28, 0x703632],
    count: 23,
    size: 0.5,
  },
  log: { shapes: { splinter: 1 }, colors: [0x6b4c33, 0x8f6d4a, 0x4a3525], count: 27, size: 0.55 },
  container: { shapes: { shell: 1 }, colors: [0x8a4426, 0x6d3520, 0x9b5a37], count: 26, size: 0.62 },
  fishing: {
    shapes: { shell: 3, splinter: 2 },
    colors: [0xe4e4dc, 0xb9bdb9, 0x35424c, 0x7a5a3e],
    count: 30,
    size: 0.6,
  },
  treasure: {
    shapes: { splinter: 4, shell: 1 },
    colors: [0x734535, 0x9a6a3f, 0xd9b04c],
    count: 32,
    size: 0.62,
  },
  lantern: {
    shapes: { splinter: 3, shell: 2 },
    colors: [0x3b2a22, 0x6b4630, 0xd8c9a5, 0xc9472d],
    count: 35,
    size: 0.66,
  },
  probe: { shapes: { shell: 3, splinter: 1 }, colors: [0xe0a93c, 0x2b4a8a, 0xe9e7de], count: 32, size: 0.5 },
  iceberg: { shapes: { block: 1 }, colors: [0xdcebf0, 0xb5d3de, 0xf2f7f8], count: 32, size: 0.62 },
  meteor: { shapes: { rock: 1 }, colors: [], count: 32, size: 0.6 },
  barge: { shapes: { shell: 1 }, colors: [0xdedfd8, 0x8c2a22, 0x4b2b25, 0x23272a], count: 40, size: 1.05 },
  tanker: { shapes: { shell: 1 }, colors: [0x7c2f29, 0x39444b, 0xc9cbc4], count: 43, size: 1.3 },
  bullion: { shapes: { shell: 1 }, colors: [0xe0b04a, 0xb98529, 0xf3dc97], count: 49, size: 1.3 },
  pier: { shapes: { block: 1 }, colors: [0x84847c], count: 0, size: 0 },
}
// The three finishes each of these is built in, selected by its id like the model itself.
const liveries: Partial<Record<Obstacle, number[]>> = {
  container: [0, 3, 5].map((i) => containerPaint[i]),
  buoy: [0x2f6b4a, 0xd0a126, 0xb8372c],
  fishing: [0xcecfc3, 0x617e78, 0xe4e1d6],
  barge: [0x3b4d55, 0x5a3a30, 0x434a3c],
  tanker: [0x253b40, 0x464740, 0x613630],
}
/** The solid core keeps flying while the rest of a boulder breaks away around it. */
export const coreScale = (kind: string) => (kind === 'meteor' || kind === 'iceberg' ? 0.62 : 1)

const capacity = 160
/** A torn plate, creased once across. */
export function torn(seed: number) {
  const rand = randomStream(907 + seed * 71)
  const jag = (amount: number) => (rand() - 0.5) * amount
  // An uneven plate. Only the right edge is ripped open, in a few shallow steps.
  const rim: [number, number][] = [
    [-0.52, -0.27],
    [-0.1, -0.34 + jag(0.05)],
    [0.34, -0.25],
    [0.47, -0.14 + jag(0.04)],
    [0.38, -0.03],
    [0.44, 0.07 + jag(0.04)],
    [0.27, 0.16],
    [0.3, 0.29],
    [-0.02, 0.24 + jag(0.05)],
    [-0.31, 0.33],
    [-0.44, 0.09 + jag(0.06)],
  ]
  const n = rim.length
  // A sharp crease, like sheet metal or laminate folded by the impact.
  const fold = (x: number, y: number, side: number): [number, number, number] => [
    x,
    y,
    side * 0.012 + 0.62 * Math.max(0, x - 0.04 + 0.3 * y) + 0.2 * Math.max(0, -0.2 - x),
  ]
  const position: number[] = []
  const add = (...points: [number, number, number][]) => points.forEach((p) => position.push(...p))
  for (let i = 0; i < n; i++) {
    const a = rim[i],
      b = rim[(i + 1) % n]
    add(fold(0, 0, 1), fold(a[0], a[1], 1), fold(b[0], b[1], 1))
    add(fold(0, 0, -1), fold(b[0], b[1], -1), fold(a[0], a[1], -1))
    add(fold(a[0], a[1], 1), fold(a[0], a[1], -1), fold(b[0], b[1], 1))
    add(fold(b[0], b[1], 1), fold(a[0], a[1], -1), fold(b[0], b[1], -1))
  }
  return solid(position)
}
/** A split plank with pointed ends. */
export function splinter(seed: number) {
  const rand = randomStream(311 + seed * 53)
  const position: number[] = []
  const end = (s: number) => {
    const tip = s * (0.42 + 0.16 * rand())
    return [
      [s * 0.28, -0.06, -0.022],
      [tip, 0.05 - 0.1 * rand(), -0.022],
      [s * 0.31, 0.06, -0.022],
    ] as const
  }
  const left = end(-1),
    right = end(1)
  const outline = [...left, ...[...right].reverse()]
  const n = outline.length
  for (let i = 0; i < n; i++) {
    const a = outline[i],
      b = outline[(i + 1) % n]
    for (const [p, q, r] of [
      [a, b, [a[0], a[1], 0.022]],
      [b, [b[0], b[1], 0.022], [a[0], a[1], 0.022]],
    ])
      position.push(...(p as number[]), ...(q as number[]), ...(r as number[]))
    if (i > 0 && i < n - 1)
      for (const z of [-0.022, 0.022]) {
        const fan = [outline[0], a, b].map((p) => [p[0], p[1], z])
        position.push(...(z < 0 ? fan.reverse() : fan).flat())
      }
  }
  return solid(position)
}
function solid(position: number[]) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(position.length).fill(1), 3))
  g.computeVertexNormals()
  return g
}

interface Fragment {
  shape: Shape
  x: number
  y: number
  z: number
  vx: number
  vy: number
  /** Speed over the course, in the direction of travel. */
  ahead: number
  size: number
  stretch: number
  axis: T.Vector3
  angle: number
  spin: number
  age: number
  life: number
  color: number
  wet: boolean
}

/** Pieces torn off by a collision. On water they splash down and drift astern.
 * In space nothing holds them back. */
export class Wreckage {
  readonly root = new T.Group()
  readonly meshes: Record<Shape, T.InstancedMesh>
  readonly fragments: Fragment[] = []
  private tint = new T.Color()
  private matrix = new T.Matrix4()
  private place = new T.Vector3()
  private turn = new T.Quaternion()
  private scale = new T.Vector3()
  constructor() {
    const hull = surfaceMaterial('hull')
    const make = (g: T.BufferGeometry, material: T.Material, tinted: boolean) => {
      const mesh = new T.InstancedMesh(g, material, capacity)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled = false
      mesh.count = 0
      mesh.visible = false
      if (tinted) mesh.setColorAt(0, this.tint)
      this.root.add(mesh)
      return mesh
    }
    this.meshes = {
      shell: make(torn(1), hull, true),
      splinter: make(splinter(2), hull, true),
      block: make(asteroid(5, 2), hull, true),
      rock: make(asteroid(3, 3, new T.Color(0.25, 0.22, 0.19)), breccia, false),
    }
  }
  reset() {
    this.fragments.length = 0
    for (const mesh of Object.values(this.meshes)) {
      mesh.count = 0
      mesh.visible = false
    }
  }
  burst(kind: Obstacle, x: number, z: number, speed: number, low: boolean, id = 0, rand = Math.random) {
    const { shapes, colors, count, size } = makeup[kind]
    const { width, length, height } = SHIPS[kind]
    const own = liveries[kind]?.[id % 3]
    const paint = own === undefined ? colors : kind === 'container' ? [own] : [own, own, own, ...colors]
    const total = Object.values(shapes).reduce((n, w) => n + w, 0)
    for (let i = 0; i < (low ? Math.ceil(count * 0.5) : count); i++) {
      let r = rand() * total
      const shape = (Object.keys(shapes) as Shape[]).find((s) => (r -= shapes[s]!) <= 0) ?? 'shell'
      const side = rand() * 2 - 1
      const force = 0.55 + 0.45 * rand()
      this.fragments.push({
        shape,
        x: x + side * width * 0.8,
        y: 0.2 + rand() * height * 0.8,
        // Most of the damage is at the stern, where the boat struck.
        z: z - length * (0.85 - 0.8 * rand() ** 1.6),
        vx: side * (3 + 6 * rand()) * force + (rand() - 0.5) * 3,
        vy: (2.4 + 6.4 * rand()) * force,
        ahead: speed * (0.72 + 0.34 * rand()) + 3 + 7 * rand(),
        size: size * (0.22 + 0.85 * rand() ** 2.6),
        stretch: 0.6 + 0.8 * rand(),
        axis: new T.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
        angle: rand() * 6.3,
        spin: (rand() < 0.5 ? -1 : 1) * (3 + 13 * rand()),
        age: 0,
        life: 1.5 + 0.9 * rand(),
        color: paint.length ? paint[Math.floor(rand() * paint.length)] : 0xffffff,
        wet: false,
      })
    }
    // Under a long chain, the oldest pieces give way to the fresh ones.
    const limit = low ? 100 : 300
    if (this.fragments.length > limit) this.fragments.splice(0, this.fragments.length - limit)
  }
  update(dt: number, r: Race, field: WakeField) {
    for (const mesh of Object.values(this.meshes)) mesh.count = 0
    let kept = 0
    for (const p of this.fragments) {
      p.age += dt
      const dry = field.afloat(p.z) < 0.5
      if (p.wet) {
        const drag = Math.exp(-3.4 * dt)
        p.vx *= drag
        p.ahead *= drag
        p.spin *= Math.exp(-5 * dt)
      } else if (!dry) p.vy -= 9.81 * 1.25 * dt
      p.x += p.vx * dt
      p.z += (p.ahead - r.boat.speed) * dt
      p.y += p.vy * dt
      p.angle += p.spin * dt
      if (!dry && p.y < 0.7) {
        const level = field.height(p.x, -p.z)
        if (p.wet) p.y = level + 0.02 - 0.34 * clamp((p.age / p.life - 0.6) / 0.4)
        else if (p.y < level) {
          p.wet = true
          p.vy = 0
          p.y = level
        }
      }
      if (p.age >= p.life || p.z < -1.6) continue
      this.fragments[kept++] = p
      const mesh = this.meshes[p.shape]
      if (mesh.count >= capacity) continue
      // Shrink on the way past the camera, so that no sheet ever fills the picture.
      const near = clamp((p.z + 1.6) / 4.6)
      const size = p.size * near * clamp((p.life - p.age) * 4)
      const solid = p.shape === 'rock' || p.shape === 'block' ? 0.6 : 1.25
      this.matrix.compose(
        this.place.set(p.x, p.y, -p.z),
        this.turn.setFromAxisAngle(p.axis, p.angle),
        this.scale.set(size * solid * p.stretch, size * solid, size * solid),
      )
      mesh.setMatrixAt(mesh.count, this.matrix)
      if (mesh.instanceColor) mesh.setColorAt(mesh.count, this.tint.setHex(p.color))
      mesh.count++
    }
    this.fragments.length = kept
    for (const mesh of Object.values(this.meshes)) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      for (const [attribute, width] of [
        [mesh.instanceMatrix, 16],
        [mesh.instanceColor, 3],
      ] as const) {
        if (!attribute) continue
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, mesh.count * width)
        attribute.needsUpdate = true
      }
    }
  }
}
