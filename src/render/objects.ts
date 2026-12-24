import * as T from 'three'
import { type Item, type Entity, entity, isCoin, isGold, isObstacle, isTanker } from '../game/course'
import type { Race } from '../game/race'
import { crestDistance, swellHeight } from '../game/stages'
import { clamp } from '../game/math'
import { Model, PI, TAU } from './geometry'
import { Trails } from './trails'
import { coinModel } from './token'
import { container, loads, vessel } from './vessels'

const white = 0xfff9e1
function pickup(kind: Item, wide: boolean) {
  const m = new Model()
  if (kind === 'ramp') {
    const w = wide ? 32 : 4.68
    m.box(0x103681, [0, 0.278, 0], [w, 0.47, 3.7], [0.285, 0, 0])
    m.box(0xff7810, [0, 0.549, 0], [w * 0.94, 0.094, 3.6], [0.285, 0, 0])
    for (let j = 0; j < 3; j++)
      for (const s of [-1, 1]) {
        const z = j * 1.016 - 1.04
        for (let i = wide ? -3 : 0; i <= (wide ? 3 : 0); i++) {
          m.quad(
            white,
            [i * 4.39, 1.09 - j * 0.286, z - 0.484],
            [i * 4.39 + 1.58 * s, 0.902 - j * 0.286, z + 0.162],
            [i * 4.39 + 1.58 * s, 0.783 - j * 0.286, z + 0.567],
            [i * 4.39, 0.969 - j * 0.286, z - 0.078],
          )
        }
        m.box(0xffe837, [s * w * 0.47, 0.658, 0], [0.117, 0.13, 3.77], [0.285, 0, 0])
      }
  } else if (kind === 'boost') {
    for (const s of [-1, 1]) {
      m.box(0x054fcc, [s * 2.182, 1.078, 0], [0.296, 2.27, 0.361])
      m.box(0x00f2ff, [s * 2.181, 1.09, 0.195], [0.173, 2.16, 0.062])
      m.rod(0x00efff, [s * 2.181, 2.15, 0], [s * 1.35, 3.165, 0], 0.185)
      m.box(white, [s * 2.178, 0.252, 0], [0.671, 0.501, 0.97])
      for (let j = 0; j < 3; j++)
        m.box(
          j === 2 ? 0x10efff : white,
          [s * 0.64, 0.148, j * 1.05 - 1.16],
          [1.563, 0.077, 0.387],
          [0, -s * 0.58, 0],
        )
    }
    m.box(0x00eaff, [0, 3.15, 0], [2.856, 0.317, 0.286])
    for (let i = 0; i < 2; i++)
      for (const s of [-1, 1])
        m.box(white, [s * 0.365, 3.473 - i * 0.465, 0.174], [0.921, 0.206, 0.156], [0, 0, -s * 0.562])
  } else if (kind === 'fuel') {
    m.round(0x02cd6e, [0, 0, 0], [1.016, 1.237, 0.558], 0.125)
    m.box(0x026e57, [0.267, 0.678, 0], [0.371, 0.195, 0.33], [0, 0, -0.223])
    m.round(0xe0ffe7, [-0.168, 0.621, 0], [0.571, 0.245, 0.271], 0.076)
    m.box(0x087b45, [-0.168, 0.65, 0], [0.348, 0.112, 0.28])
    m.box(0x116d56, [0, 0, 0.278], [0.784, 0.828, 0.054])
    m.box(white, [0, 0, 0.335], [0.593, 0.183, 0.051])
    m.box(white, [0, 0, 0.338], [0.185, 0.591, 0.053])
  } else {
    const doubled = kind === 'double'
    m.cylinder(doubled ? 0x9a36f3 : 0xff4721, [0, 0, 0], 0.666, 0.666, 0.19, [PI / 2, 0, 0], 8)
    m.torus(doubled ? 0xefacff : 0xffd84b, [0, 0, 0.104], 0.549, 0.054, undefined, TAU, 8)
    if (doubled) {
      for (const s of [-1, 1]) m.box(white, [-0.207, 0, 0.114], [0.41, 0.081, 0.061], [0, 0, (s * PI) / 4])
      for (let i = 0; i < 3; i++) m.box(white, [0.16, 0.234 - i * 0.234, 0.112], [0.267, 0.084, 0.042])
      for (const s of [-1, 1])
        m.box(white, [0.248 * s * 0.414 + 0.16, 0.124 * s, 0.112], [0.075, 0.269, 0.043])
    } else {
      m.rock(0xfff432, [0, -0.091, 0.15], [0.268, 0.335, 0.116])
      m.rock(white, [-0.061, 0.133, 0.159], [0.143, 0.283, 0.085], [0, 0, 0.37])
      m.rock(white, [0.123, 0.093, 0.163], [0.104, 0.222, 0.089], [0, 0, -0.487])
    }
  }
  return m.geometry()
}

const temp = new T.Object3D()
class Batch {
  mesh: T.InstancedMesh
  constructor(parent: T.Object3D, g: T.BufferGeometry, material: T.Material, count: number) {
    const mesh = (this.mesh = new T.InstancedMesh(g, material, count))
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.count = 0
    parent.add(mesh)
  }
  add(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    if (this.mesh.count >= this.mesh.instanceMatrix.count) return
    temp.position.set(x, y, z)
    temp.rotation.set(rx, ry, rz)
    temp.scale.set(sx, sy, sz)
    temp.updateMatrix()
    this.mesh.setMatrixAt(this.mesh.count++, temp.matrix)
  }
  flush() {
    this.mesh.visible = this.mesh.count > 0
    if (this.mesh.visible) {
      this.mesh.instanceMatrix.clearUpdateRanges()
      this.mesh.instanceMatrix.addUpdateRange(0, this.mesh.count * 16)
      this.mesh.instanceMatrix.needsUpdate = true
    }
  }
}
export class Traffic {
  root = new T.Group()
  private trails = new Trails(this.root)
  private batches = new Map<string, Batch>()
  private ships = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  private lights = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  private shadow: Batch
  private wake: Batch
  private glint: Batch
  private beams: Batch
  private cargo: Batch
  private tint = new T.Color()

  constructor() {
    this.cargo = new Batch(this.root, container(), this.ships, 92)
    this.shadow = new Batch(
      this.root,
      new T.CircleGeometry(1, 16).rotateX(-PI / 2),
      new T.MeshBasicMaterial({
        color: 0x002445,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
      192,
    )
    const water = new Model()
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        water.quad(
          0xe8fcff,
          [s * 0.5, 0.06, 0],
          [s * (0.7 + i * 0.092), 0.069, 0.74],
          [s * (1.32 + i * 0.24), 0.067, 3.9 - i * 0.35],
          [s * 0.65, 0.07, 0.813],
        )
      }
    this.wake = new Batch(
      this.root,
      water.geometry(),
      new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
        side: T.DoubleSide,
      }),
      90,
    )
    const star = new Model()
    for (let i = 0; i < 4; i++) {
      const a = (PI * i) / 2
      star.quad(
        0xfff9c8,
        [Math.sin(a) * 0.46, Math.cos(a) * 0.46, 0],
        [Math.cos(a) * 0.07, -Math.sin(a) * 0.07, 0],
        [-Math.sin(a) * 0.065, -Math.cos(a) * 0.065, 0],
        [-Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0],
      )
    }
    this.glint = new Batch(this.root, star.geometry(), this.lights, 206)
    const flame = new T.CylinderGeometry(0.28, 1, 1, 12, 1, true)
    this.beams = new Batch(
      this.root,
      flame,
      new T.MeshBasicMaterial({
        color: 0xffd215,
        transparent: true,
        opacity: 0.32,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
      5,
    )
  }

  prepareStart() {
    this.batch(entity('coin', 0, 0))
    for (let lane = 1; lane <= 5; lane++) this.batch(entity('racer', 0, 0, lane, lane))
  }

  private batch(e: Entity) {
    const empty = !!e.flight && isTanker(e.kind)
    const key = empty ? e.kind + '-empty' : e.kind === 'racer' || e.kind === 'ramp' ? e.kind + e.lane : e.kind
    if (!this.batches.has(key)) {
      if (isCoin(e.kind)) {
        const { geo, material } = coinModel(e.kind === 'crown')
        const batch = new Batch(this.root, geo, material, 460)
        this.batches.set(key, batch)
        return batch
      }
      const ship = isObstacle(e.kind)
      const geo = isObstacle(e.kind) ? vessel(e.kind, e.lane, empty) : pickup(e.kind, e.lane === 2)
      this.batches.set(key, new Batch(this.root, geo, ship ? this.ships : this.lights, 48))
    }
    return this.batches.get(key)!
  }
  private throwCargo(e: Entity, low: boolean) {
    const stack = loads[e.kind === 'bullion' ? 'bullion' : 'tanker']
    const f = e.flight,
      mesh = this.cargo.mesh
    for (let j = 0; j < stack.length; j += low ? 2 : 1) {
      if (mesh.count >= mesh.instanceMatrix.count) break
      const item = stack[j],
        angle = j * 2.4 + e.id
      const x = e.x + item.x + f * (item.x * 2 + Math.cos(angle) * 10 - e.vx * 0.53)
      const y = item.y + f * (8 + 5 * Math.sin(angle + 0.49) - 14 * f)
      const z = -e.z + item.z + f * (Math.sin(angle) * 12.5 - 2)
      if (y < 0 || z > 3) continue
      mesh.setColorAt(mesh.count, this.tint.setHex(item.color))
      this.cargo.add(
        x,
        y,
        z,
        f * Math.sin(j * 7) * 6.7,
        f * ((j % 8) - 4),
        f * Math.cos(angle) * 6.2,
        1 - clamp(f - 0.86) * 1.36,
      )
    }
  }
  update(r: Race, low: boolean) {
    for (const b of this.batches.values()) b.mesh.count = 0
    this.cargo.mesh.count =
      this.shadow.mesh.count =
      this.wake.mesh.count =
      this.glint.mesh.count =
      this.beams.mesh.count =
        0
    const t = r.elapsed,
      crest = crestDistance(r.place)
    for (const e of r.course.entities) {
      const k = e.kind,
        x = e.x,
        z = -e.z,
        phase = t * 3.2 + e.id * 4.6
      const coin = isCoin(k)
      if (z < -(low ? 116 : 173) || z > (isTanker(k) ? 17 : 10) || (coin && z < -(low ? 58 : 92))) continue
      if (k === 'ramp' && e.lane === 3) continue
      const ocean = swellHeight(crest, e.z, x)
      const b = this.batch(e)
      if (isObstacle(k)) {
        const ship = e.velocity > 0
        const tilt = ship ? 0.026 * Math.sin(phase) : 0
        const air = e.flight
        if (air && isTanker(k)) this.throwCargo(e, low)
        const spin = air * Math.PI * (isTanker(k) ? 0.94 : 1.99)
        b.add(x, e.y + tilt + ocean, z, air * 0.894, air ? air * e.vx * 0.142 : -e.vx * 0.029, spin + tilt)
        if (k !== 'pier') {
          const s = isTanker(k) ? 3.14 : k === 'racer' || k === 'gold' ? 0.86 : 1.45
          this.shadow.add(x, 0.074 + ocean, z, 0, 0, 0, s, 1, s * 2.18)
          if (ship && !air && !low) this.wake.add(x, 0.01 + ocean, z + s * 0.94, 0, 0, 0, s, 1, s)
        }
        if (isGold(k)) {
          this.beams.add(x, 5, z, 0, 0, 0, 2, 10, 2)
          for (let j = 0; j < 6; j++)
            this.glint.add(
              x + Math.sin(j + t) * 2,
              1 + ((j * 0.69 + t) % 3.74),
              z + Math.sin(j * 37),
              0,
              0,
              phase * 0.3,
              0.45 + 0.65 * Math.sin(phase + j) ** 2,
            )
        }
      } else if (k === 'boost' || k === 'ramp') b.add(x, 0.091 + ocean, z)
      else {
        const y = e.y + ocean + (coin ? 0.81 : 1.08) + 0.11 * Math.sin(phase)
        if (coin && e.pull && !low) this.trails.add(e, r.boat, y - e.y)
        const size = k === 'crown' ? 1.43 : coin ? 1 : 1.04
        const angle = coin ? 1.124 * Math.sin(t * 3.48 + e.id * 0.67) : 0.23 * Math.sin(phase)
        b.add(x, y, z, -0.16, angle, 0.09 * Math.sin(phase), size)
        if (!e.pull && z > -45) this.shadow.add(x, 0.079 + ocean, z, 0, 0, 0, size * 0.418, 1, size * 0.366)
        const flash = clamp((Math.sin(phase) - 0.67) * 3)
        if ((flash > 0 || k === 'crown') && z > -55)
          this.glint.add(
            x + 0.18 * size,
            y + 0.247 * size,
            z + 0.15,
            0,
            0,
            t * 0.66,
            (flash * 0.52 + (k === 'crown' ? 0.39 : 0)) * size,
          )
      }
    }
    for (const b of this.batches.values()) b.flush()
    if (this.cargo.mesh.count) this.cargo.mesh.instanceColor!.needsUpdate = true
    this.trails.flush()
    this.cargo.flush()
    this.shadow.flush()
    this.wake.flush()
    this.glint.flush()
    this.beams.flush()
  }
}
