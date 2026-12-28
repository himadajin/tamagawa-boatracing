import * as T from 'three'
import { distantRacer } from './boat'
import { Fleet } from './fleet'
import { REFLECTED_RACER } from './visibility'
import { breccia } from './asteroids'
import { iceSkin } from './ice'
import {
  GATE_OFFSET,
  type Item,
  type Kind,
  type Entity,
  entity,
  isObstacle,
  isTanker,
  SHIPS,
} from '../game/course'
import type { Race } from '../game/race'
import { driftAngle, type WakeField } from './hydrodynamics'
import { smooth } from '../game/math'
import { Model, PI, TAU } from './geometry'
import { surfaceMaterial } from './materials'
import { Beacons } from './beacon'
import { trainingRamp } from './equipment'
import { container, deckLoad, liquidTank } from './marine'
import { coreScale } from './wreckage'
import { vessel } from './vessels'

const styled: Kind[] = ['fishing', 'lantern', 'gondola', 'log', 'buoy', 'skiff', 'container', 'barge']
/** A hull that was run into without breaking rolls from side to side for a while. */
function rocking(e: Entity) {
  const t = e.age - e.jolt
  return t > 2.5 ? 0 : 0.34 * Math.sin(t * 7.4) * Math.exp(-1.7 * t) * (e.id % 2 ? 1 : -1)
}
function installation(kind: Item) {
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
  private beacons = new Beacons()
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
    this.root.add(this.beacons.root)
    this.cargo = new Batch(this.root, container(), this.ships, 160)
    // Enable instanced tinting before precompilation, even with an empty hold.
    this.tanks = new Batch(this.root, liquidTank(), this.ships, 160)
    for (const batch of [this.cargo, this.tanks]) {
      batch.mesh.setColorAt(0, this.tint)
      batch.mesh.layers.enable(4)
    }
  }

  prepareStart() {
    this.batch(entity('boost', 0, 0))
    for (let lane = 1; lane <= 5; lane++) this.batch(entity('racer', 0, 0, lane, lane))
  }

  private batch(e: Entity, far = false, secondary = false) {
    const varied = isTanker(e.kind) || styled.includes(e.kind)
    const style = varied ? e.id % 3 : 0
    const compact = far && (e.kind === 'racer' || e.kind === 'gold')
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
      const ship = isObstacle(e.kind)
      const geo = compact
        ? distantRacer(e.kind === 'gold' ? 6 : e.lane)
        : isObstacle(e.kind)
          ? vessel(e.kind, e.lane, style)
          : installation(e.kind)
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
  update(
    r: Race,
    low: boolean,
    field: WakeField,
    camera: T.PerspectiveCamera,
    pixels: number,
    reduced: boolean,
  ) {
    this.beacons.begin(pixels)
    for (const b of this.batches.values()) b.mesh.count = 0
    if (this.close) this.close.mesh.count = 0
    this.cargo.mesh.count = this.tanks.mesh.count = this.posts.mesh.count = 0
    const frustum = 1 / camera.projectionMatrix.elements[0]
    const focal = 0.5 * pixels * camera.projectionMatrix.elements[5]
    const nearHull = low ? 17 : Math.max(31, focal * 0.032)
    const cockpit = low ? 0 : Math.max(10, focal * 0.0107)
    // New hulls are provisioned between the placement and the render limit.
    // Haze hides small hulls long before the furthest ones that a fast boat needs to have placed.
    const horizon = (Math.min(r.sight, 700) - 37) * (low ? 0.67 : 1)
    let provisioned = false
    for (const e of r.course.entities) {
      const k = e.kind,
        x = e.x,
        z = -e.z
      if (z < -horizon) {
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
      if (z > (isTanker(k) ? 23 : k === 'barge' ? 15 : 11)) continue
      if (k === 'ramp' && e.lane > 1) continue
      if (k === 'pier') continue
      // An InstancedMesh has a single bounding volume. Cull individual
      // instances conservatively, allowing for a rolling hull and its reflection.
      const extent = isObstacle(k) ? Math.hypot(SHIPS[k].length, SHIPS[k].width) : 3.1
      const tangent = Math.max(0, camera.position.z - z + camera.position.y + extent) * frustum
      if (!e.flight && Math.abs(x - camera.position.x) > tangent + extent + 1.15) continue
      const ocean = field.height(x, z)
      // Main, reflection and below-water passes may see the same racer.
      // Only pay for the detailed rig once, when the cockpit is large enough.
      const detailed =
        (k === 'racer' || k === 'gold') &&
        this.close?.available &&
        Math.hypot(x - camera.position.x, camera.position.z - z, e.y - camera.position.y) < cockpit
      const b = this.batch(e, -z > nearHull, detailed)
      if (isObstacle(k)) {
        const air = e.flight
        // Nothing stops a wreck in space. It tumbles away and is lost to sight.
        const adrift = air && field.afloat(e.z) < 0.5
        const lift = adrift && air > 0.63 ? Math.max(e.y, 3.86 * e.lift + (air - 0.63) * 1.7) : e.y
        const fade = adrift ? 1 - 0.97 * smooth((air - 0.72) / 0.52) : 1
        if (air && isTanker(k)) {
          this.throwCargo(e, field)
          // Roll away from the impact, lift the transom and keep yaw small.
          // A large yaw rate sweeps a 30 m keel back across the chase lens.
          const arc = Math.sin((Math.PI * air) / 1.26)
          const sink = adrift ? 0 : smooth((air - 1.03) / 0.23) * 3.75
          b.add(
            x,
            e.y + ocean - sink,
            z,
            -0.236 * arc,
            air * e.vx * 0.013,
            -Math.sign(e.vx || 1) * air * 2.54,
            fade,
          )
        } else if (air) {
          b.add(
            x,
            lift + ocean,
            z,
            air * 0.894,
            air * e.vx * 0.142,
            air * Math.PI * 1.99,
            fade * coreScale(k),
          )
        } else {
          const waterline = SHIPS[k]
          const { level, pitch, roll } = field.support(x, z, ocean, waterline.width, waterline.length, e)
          const ship = b.add(
            x,
            e.y + level,
            z,
            pitch,
            -driftAngle(e),
            roll + (1 - e.wear) * 0.42 + rocking(e),
          )
          if (ship && e.warned) this.beacons.add(e, ship, r, reduced)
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
    }
    this.beacons.end()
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
