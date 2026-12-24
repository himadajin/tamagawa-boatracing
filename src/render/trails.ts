import * as T from 'three'
import { pullPoint, type Entity } from '../game/course'
import type { Boat } from '../game/boat'

const capacity = 80,
  segments = 7
const vertices = capacity * (segments + 1) * 2

/** One streaming buffer for all the arcing streaks of an entire coin shower. */
export class Trails {
  private positions = new T.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(T.DynamicDrawUsage)
  private geometry = new T.BufferGeometry()
  private temp = new T.Vector3()
  private size = 0
  private mesh: T.Mesh

  constructor(root: T.Group) {
    const colors = new T.BufferAttribute(new Float32Array(vertices * 4), 4)
    const indices: number[] = []
    for (let i = 0; i < capacity; i++) {
      for (let j = 0; j <= segments; j++) {
        const t = j / segments,
          a = (i * (segments + 1) + j) * 2
        colors.setXYZW(a, 1, 0.49 + t * 0.31, 0.05, t * t * 0.59)
        colors.setXYZW(a + 1, 1, 0.86, 0.39, t * t * 0.81)
        if (j < segments) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    this.geometry.setIndex(indices)
    this.geometry.setAttribute('position', this.positions)
    this.geometry.setAttribute('color', colors)
    this.mesh = new T.Mesh(
      this.geometry,
      new T.MeshBasicMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    this.mesh.layers.set(1)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 4
    root.add(this.mesh)
  }

  add(e: Entity, b: Boat, extraY: number) {
    if (this.size >= capacity || e.pull < 0.056) return
    const p = this.temp
    const len = Math.min(0.39, e.pull)
    const scale = e.kind === 'crown' ? 0.119 : 0.073
    for (let j = 0; j <= segments; j++) {
      const t = j / segments,
        a = (this.size * (segments + 1) + j) * 2
      pullPoint(e, b.x, b.height, e.pull - len * (1 - t), p)
      const w = scale * (0.15 + t)
      this.positions.setXYZ(a, p.x - w, p.y + extraY, -p.z)
      this.positions.setXYZ(a + 1, p.x + w, p.y + extraY + w, -p.z)
    }
    this.size++
  }
  flush() {
    this.mesh.visible = this.size > 0
    if (!this.size) return
    this.geometry.setDrawRange(0, this.size * segments * 6)
    this.positions.clearUpdateRanges()
    this.positions.addUpdateRange(0, this.size * (segments + 1) * 6)
    this.positions.needsUpdate = true
    this.size = 0
  }
}
