import * as T from 'three'
import { distantRacer } from './boat'
import { Fleet } from './fleet'
import { REFLECTED_RACER } from './visibility'
import { breccia } from './orbitalDebris'
import { iceSkin } from './ice'
import {
  GATE_OFFSET,
  type Item,
  type Entity,
  entity,
  isCoin,
  isObstacle,
  isTanker,
  SHIPS,
} from '../game/course'
import type { Race } from '../game/race'
import { driftAngle, type WakeField } from './hydrodynamics'
import { smooth } from '../game/math'
import { Model, PI, TAU } from './geometry'
import { surfaceMaterial } from './materials'
import { trainingRamp, fuelCan } from './equipment'
import { coinModel } from './token'
import { container, deckLoad, liquidTank } from './marine'
import { vessel } from './vessels'

const white = 0xfff9e1
function pickup(kind: Item) {
  const m = new Model()
  if (kind === 'ramp') {
    trainingRamp(m)
  } else if (kind === 'boost') {
    // A paired timing gate. Breakaway illuminated arrows sit outside the driving line.
    for (const s of [-1, 1]) {
      const x = s * GATE_OFFSET
      m.cylinder(0x222a2e, [x, 0.074, 0], 0.293, 0.34, 0.274, undefined, 14)
      m.torus(0xd6dfd8, [x, 0.23, 0], 0.216, 0.048, [PI / 2, 0, 0], TAU, 16)
    }
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) {
        m.box(
          i === 2 ? 0x327888 : 0x9fafab,
          [s * 0.61, 0.022, i * 0.86 - 0.91],
          [1.464, 0.034, 0.193],
          [0, -s * 0.58, 0],
        )
      }
  } else if (kind === 'fuel') {
    fuelCan(m)
  } else {
    const doubled = kind === 'double'
    m.cylinder(doubled ? 0x4b475b : 0x833a21, [0, 0, 0], 0.666, 0.666, 0.19, [PI / 2, 0, 0], 8)
    m.torus(doubled ? 0xa49bb8 : 0xb18e57, [0, 0, 0.104], 0.549, 0.054, undefined, TAU, 8)
    if (doubled) {
      for (const s of [-1, 1]) m.box(white, [-0.207, 0, 0.114], [0.41, 0.081, 0.061], [0, 0, (s * PI) / 4])
      for (let i = 0; i < 3; i++) m.box(white, [0.16, 0.234 - i * 0.234, 0.112], [0.267, 0.084, 0.042])
      for (const s of [-1, 1])
        m.box(white, [0.248 * s * 0.414 + 0.16, 0.124 * s, 0.112], [0.075, 0.269, 0.043])
    } else {
      m.box(white, [-0.08, 0.162, 0.141], [0.084, 0.405, 0.073], [0, 0, -0.62])
      m.box(white, [0.082, -0.161, 0.141], [0.084, 0.405, 0.073], [0, 0, -0.62])
      m.box(white, [0, 0, 0.147], [0.377, 0.087, 0.068])
      for (let j = 0; j < 9; j++) {
        const a = (j * TAU) / 9
        m.rod(
          0xdecdac,
          [0.44 * Math.cos(a), 0.44 * Math.sin(a), 0.094],
          [0.44 * Math.cos(a), 0.44 * Math.sin(a), 0.133],
          0.031,
          0.031,
          6,
        )
      }
    }
  }
  return m.geometry()
}

function gatePost() {
  const m = new Model()
  m.cylinder(0x4a5557, [0, 1.034, 0], 0.051, 0.083, 2.13)
  m.box(0x183540, [0, 1.23, 0], [0.39, 1.64, 0.124])
  for (const side of [-1, 1]) {
    m.box(0x75bdd1, [side * 0.19, 1.23, 0.067], [0.028, 1.64, 0.023])
    for (let j = 0; j < 3; j++)
      m.box(0xcfeded, [0.083 * side, 0.783 + j * 0.382, 0.073], [0.217, 0.056, 0.017], [0, 0, -side * 0.668])
  }
  m.box(0x96a4a3, [0, 2.09, 0], [0.41, 0.081, 0.162])
  m.box(0xbac4bd, [0, 0.297, 0.001], [0.206, 0.071, 0.178])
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
    return temp.matrix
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
  private close?: Fleet
  prepareFleet(boat?: ConstructorParameters<typeof Fleet>[0]) {
    if (this.close) return
    this.close = new Fleet(boat)
    this.root.add(this.close.mesh)
    this.provision(this.close.mesh)
  }
  releaseContext() {
    this.close?.release()
  }

  private batches = new Map<string, Batch>()
  private ships = surfaceMaterial('hull')
  private lights = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.28,
    roughness: 0.39,
    side: T.DoubleSide,
    emissive: 0x0c1010,
  })
  private posts = new Batch(this.root, gatePost(), this.lights, 64)
  private cargo: Batch
  private tanks: Batch
  private tint = new T.Color()
  private offset = new T.Matrix4()
  private placement = new T.Matrix4()

  private prepared = new WeakSet<T.Material>()
  private sighted = new WeakSet<Entity>()
  constructor(private provision: (mesh: T.InstancedMesh) => void) {
    this.cargo = new Batch(this.root, container(), this.ships, 160)
    // Enable instanced tinting before precompilation, even with an empty hold.
    this.tanks = new Batch(this.root, liquidTank(), this.ships, 160)
    for (const batch of [this.cargo, this.tanks]) {
      batch.mesh.setColorAt(0, this.tint)
      batch.mesh.layers.enable(4)
    }
  }

  prepareStart() {
    this.batch(entity('coin', 0, 0))
    this.batch(entity('boost', 0, 0))
    for (let lane = 1; lane <= 5; lane++) this.batch(entity('racer', 0, 0, lane, lane))
  }

  private batch(e: Entity, far = false, secondary = false) {
    const varied =
      isTanker(e.kind) ||
      e.kind === 'fishing' ||
      e.kind === 'lantern' ||
      e.kind === 'gondola' ||
      e.kind === 'log'
    const style = varied ? e.id % 3 : 0
    const compact = far && (isCoin(e.kind) || e.kind === 'racer' || e.kind === 'gold')
    const name = varied
      ? e.kind + style
      : e.kind === 'racer' || e.kind === 'meteor' || e.kind === 'iceberg'
        ? e.kind + e.lane
        : e.kind
    const key = secondary ? name + '-reflection' : compact ? name + '-far' : name
    if (!this.batches.has(key)) {
      if (secondary) {
        const proxy = new Batch(this.root, this.batch(e).mesh.geometry, this.ships, 16)
        proxy.mesh.layers.set(REFLECTED_RACER)
        proxy.mesh.layers.enable(4)
        this.batches.set(key, proxy)
        return proxy
      }
      if (isCoin(e.kind)) {
        const { near, far: distant, material } = coinModel(e.kind === 'crown')
        this.batches.set(name, new Batch(this.root, near, material, 460))
        this.batches.set(name + '-far', new Batch(this.root, distant, material, 460))
        return this.batches.get(key)!
      }
      const ship = isObstacle(e.kind)
      const geo = compact
        ? distantRacer(e.kind === 'gold' ? 6 : e.lane)
        : isObstacle(e.kind)
          ? vessel(e.kind, e.lane, style)
          : pickup(e.kind)
      this.batches.set(
        key,
        new Batch(
          this.root,
          geo,
          e.kind === 'lantern'
            ? surfaceMaterial('cabin')
            : e.kind === 'iceberg'
              ? iceSkin
              : e.kind === 'meteor'
                ? breccia
                : e.kind === 'log'
                  ? surfaceMaterial('timber')
                  : ship
                    ? this.ships
                    : this.lights,
          48,
        ),
      )
      if (ship) this.batches.get(key)!.mesh.layers.enable(4)
    }
    return this.batches.get(key)!
  }
  // Use one instanced hold for all carriers. The ship transform includes
  // its wave-induced pitch and roll. Keep it until the moment of impact.
  private stowCargo(e: Entity, ship: T.Matrix4) {
    for (const item of deckLoad(e.id, e.kind === 'bullion')) {
      const mesh = (item.tank ? this.tanks : this.cargo).mesh
      if (mesh.count >= mesh.instanceMatrix.count) continue
      this.offset.makeTranslation(item.x, item.y, item.z)
      mesh.setColorAt(mesh.count, this.tint.setHex(item.color))
      mesh.setMatrixAt(mesh.count++, this.placement.multiplyMatrices(ship, this.offset))
    }
  }
  private throwCargo(e: Entity, field: WakeField) {
    const loads = field.impacts.cargo.released(e)
    if (!loads) return
    for (const item of loads) {
      const mesh = (item.tank ? this.tanks : this.cargo).mesh
      const p = item.transform.elements
      if (p[13] < -4 || p[14] > 10 || mesh.count >= mesh.instanceMatrix.count) continue
      mesh.setColorAt(mesh.count, this.tint.setHex(item.color))
      mesh.setMatrixAt(mesh.count++, item.transform)
    }
  }
  update(r: Race, low: boolean, field: WakeField, camera: T.PerspectiveCamera, pixels: number) {
    for (const b of this.batches.values()) b.mesh.count = 0
    if (this.close) this.close.mesh.count = 0
    this.cargo.mesh.count = this.tanks.mesh.count = this.posts.mesh.count = 0
    const t = r.elapsed
    const frustum = 1 / camera.projectionMatrix.elements[0]
    const focal = 0.5 * pixels * camera.projectionMatrix.elements[5]
    const nearHull = low ? 17 : Math.max(31, focal * 0.032)
    const nearCoin = low ? 7 : Math.max(10, focal * 0.012)
    const cockpit = low ? 0 : Math.max(10, focal * 0.0107)
    let provisioned = false
    for (const e of r.course.entities) {
      const k = e.kind,
        x = e.x,
        z = -e.z,
        phase = t * 3.2 + e.id * 4.6
      const coin = isCoin(k)
      if (z < -(low ? 116 : 173)) {
        // The course generator sees at least 37 m beyond the render limit.
        // Provision at most one new hull per frame, then warm its instanced
        // shader independently of the matching non-instanced dockside ship.
        if (!provisioned && k !== 'racer' && k !== 'pier' && isObstacle(k) && !this.sighted.has(e)) {
          this.sighted.add(e)
          const mesh = this.batch(e, true).mesh
          const material = mesh.material
          if (!Array.isArray(material) && !this.prepared.has(material)) {
            this.prepared.add(material)
            this.provision(mesh)
          }
          provisioned = true
        }
        continue
      }
      if (z > (isTanker(k) ? 23 : 11) || (coin && z < -(low ? 58 : 92))) continue
      if (k === 'ramp' && e.lane > 1) continue
      if (k === 'pier') continue
      // An InstancedMesh has a single bounding volume. Cull individual
      // instances conservatively, allowing for a rolling hull and its reflection.
      const extent = isObstacle(k) ? Math.hypot(SHIPS[k].length, SHIPS[k].width) : coin ? 0.25 : 3.1
      const tangent = Math.max(0, camera.position.z - z + camera.position.y + extent) * frustum
      if (!e.flight && Math.abs(x - camera.position.x) > tangent + extent + 1.15) continue
      const ocean =
        coin && e.lane === 4 && field.drop.active ? field.drop.reward(z, r.pace) : field.height(x, z)
      // Main, reflection and below-water passes may see the same racer.
      // Only pay for the detailed rig once, when the cockpit is large enough.
      const detailed =
        (k === 'racer' || k === 'gold') &&
        this.close?.available &&
        Math.hypot(x - camera.position.x, camera.position.z - z, e.y - camera.position.y) < cockpit
      const b = this.batch(e, -z > (coin ? nearCoin : nearHull), detailed)
      if (isObstacle(k)) {
        const air = e.flight
        if (air && isTanker(k)) {
          this.throwCargo(e, field)
          // Roll away from the impact, lift the transom and keep yaw small.
          // A large yaw rate sweeps a 30 m keel back across the chase lens.
          const arc = Math.sin((Math.PI * air) / 1.26)
          const sink = smooth((air - 1.03) / 0.23) * 3.75
          b.add(
            x,
            e.y + ocean - sink,
            z,
            -0.236 * arc,
            air * e.vx * 0.013,
            -Math.sign(e.vx || 1) * air * 2.54,
          )
        } else if (air) {
          b.add(x, e.y + ocean, z, air * 0.894, air * e.vx * 0.142, air * Math.PI * 1.99)
        } else {
          const waterline = SHIPS[k]
          const { level, pitch, roll } = field.support(x, z, ocean, waterline.width, waterline.length, e)
          const ship = b.add(x, e.y + level, z, pitch, -driftAngle(e), roll)
          if (ship && isTanker(k)) {
            field.impacts.cargo.stowed(e, ship)
            this.stowCargo(e, ship)
          }
        }
        if (detailed) this.close!.add(k === 'gold' ? 6 : e.lane, temp.matrix)
      } else if (k === 'boost') {
        b.add(x, 0.091 + ocean, z)
        for (const side of [-1, 1]) {
          const flex = Math.max(0, side * (e.gateFlex ?? 0))
          this.posts.add(x + side * GATE_OFFSET, 0.321 + ocean - 0.18 * flex, z, -1.59 * flex)
        }
      } else if (k === 'ramp') b.add(x, 0.091 + ocean, z)
      else {
        const y = e.y + ocean + (coin ? 0.443 : k === 'fuel' ? 0.346 : 0.577) + 0.052 * Math.sin(phase)
        const size = k === 'crown' ? 1.12 : coin ? 0.846 : k === 'fuel' ? 1 : 0.513
        const angle = coin ? 0.67 * Math.sin(t * 2.27 + e.id * 0.67) + e.pull * 3.6 : 0.12 * Math.sin(phase)
        b.add(x, y, z, -0.15, angle, 0.045 * Math.sin(phase), size)
      }
    }
    this.posts.flush()
    this.close?.flush()
    for (const b of this.batches.values()) b.flush()
    for (const batch of [this.cargo, this.tanks]) {
      if (batch.mesh.count) {
        const color = batch.mesh.instanceColor!
        color.clearUpdateRanges()
        color.addUpdateRange(0, batch.mesh.count * 3)
        color.needsUpdate = true
      }
      batch.flush()
    }
  }
}
