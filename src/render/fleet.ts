import * as T from 'three'
import { buildPlayer, SUITS } from './boat'
import { drawBib } from './driver'
import { drawPlate } from './engine'
import { texture } from './geometry'
import { fleetMaterial } from './materials'
import { initialLevels } from '../game/balance'

type Boat = ReturnType<typeof buildPlayer>
const colors = SUITS.map((color) => new T.Color(color))
const rows = ['bib', 'motor-plate', 'lane-number', 'helmet-number']
const span = 128,
  columns = 8
const capacity = 16

// A single sheet for every racer. Only the little printed patches sample
// it. Each instanced boat selects the column belonging to its lane.
function numbers(maps: Map<string, CanvasImageSource>) {
  return texture(span * columns, span * rows.length, (ctx) => {
    for (let lane = 0; lane < colors.length; lane++) {
      const cell = (row: number, w: number, h: number, draw: () => void) => {
        ctx.save()
        ctx.translate(span * lane + 3, span * row + 3)
        ctx.scale((span - 6) / w, (span - 6) / h)
        draw()
        ctx.restore()
      }
      cell(0, 512, 512, () => drawBib(ctx, 512, 512, lane))
      cell(1, 384, 258, () => drawPlate(ctx, 384, 258, lane))
      cell(2, 128, 104, () => {
        ctx.fillStyle = '#121519'
        ctx.textAlign = 'center'
        ctx.font = '900 94px Arial'
        ctx.fillText(String(lane + 1), 64, 88)
      })
      cell(3, 128, 76, () => {
        ctx.fillStyle = '#dadfdf'
        ctx.fillRect(0, 0, 128, 76)
        ctx.fillStyle = '#121619'
        ctx.textAlign = 'center'
        ctx.font = 'bold 62px Arial'
        ctx.fillText(String(lane + 1).padStart(2, '0'), 64, 61)
      })
    }
    for (const [i, name] of ['flag', 'brand'].entries()) {
      const image = maps.get(name)
      if (image) ctx.drawImage(image, span * 7 + 3, i * span + 3, span - 6, span - 6)
    }
  })
}

// Bake the standard boat once at a neutral racing posture. Its UVs, finish
// and normals are retained per vertex. This lets the whole field use one
// draw call and one shared set of hardware, even in a close chain reaction.
function assemble(boat: Boat) {
  const { root, head, rider, pose } = boat
  rider.rotation.x = -0.18
  head.rotation.x = 0.096
  pose(0, 0.9)
  root.updateMatrixWorld(true)
  const parts: T.Mesh[] = []
  const maps = new Map<string, CanvasImageSource>()
  let size = 0,
    triangles = 0
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    parts.push(o)
    const g = o.geometry
    size += g.attributes.position.count
    triangles += g.index?.count ?? g.attributes.position.count
    if (o.material.map) maps.set(o.name, o.material.map.image)
  })
  const position = new T.BufferAttribute(new Float32Array(size * 3), 3)
  const normal = new T.BufferAttribute(new Int16Array(size * 3), 3, true)
  const tint = new T.BufferAttribute(new Uint8Array(size * 3), 3, true)
  const finish = new T.BufferAttribute(new Uint8Array(size * 4), 4, true)
  const uv = new T.BufferAttribute(new Int16Array(size * 2), 2, true)
  const faces = size > 65535 ? new Uint32Array(triangles) : new Uint16Array(triangles)
  const nmat = new T.Matrix3(),
    v = new T.Vector3()
  let i = 0,
    k = 0
  for (const part of parts) {
    const material = part.material as T.MeshStandardMaterial
    const g = part.geometry
    const a = g.attributes
    const textile = material.name === 'textile' || part.name === 'bib'
    const rigid = material.name === 'enamel'
    const row = rows.indexOf(part.name)
    const fixed = part.name === 'brand' ? 1 : part.name === 'flag' ? 0 : -1
    const print = row >= 0 || fixed >= 0
    const roughness = material.roughness ?? 0.78
    const metalness = material.metalness ?? 0
    nmat.getNormalMatrix(part.matrixWorld)
    const count = a.position.count
    const start = i
    for (let j = 0; j < count; j++, i++) {
      v.fromBufferAttribute(a.position, j).applyMatrix4(part.matrixWorld)
      position.setXYZ(i, v.x, v.y, v.z)
      const helmet = rigid && v.y > 0.827
      const paint = rigid && v.y < 0.6
      v.fromBufferAttribute(a.normal, j).applyNormalMatrix(nmat)
      normal.setXYZ(i, v.x, v.y, v.z)
      if (a.color) v.fromBufferAttribute(a.color, j)
      else v.set(1, 1, 1)
      const dye = (textile || helmet) && !print && v.x > 0.55
      const hull = paint && v.x > 0.69
      const mask = dye ? 0.5 : hull ? 1 : 0
      if (dye) v.setScalar(Math.min(1, v.x / colors[0].r))
      tint.setXYZ(i, v.x, v.y, v.z)
      finish.setXYZW(i, roughness, metalness, textile ? 1 : material.name === 'visor' ? 0.5 : 0, mask)
      if (print)
        uv.setXY(
          i,
          ((fixed >= 0 ? 7 : 0) + (3 + 122 * a.uv.getX(j)) / span) / columns,
          1 - ((fixed >= 0 ? fixed : row) + (125 - 122 * a.uv.getY(j)) / span) / rows.length,
        )
      else uv.setXY(i, -1, -1)
    }
    const index = g.index
    if (index) for (let j = 0; j < index.count; j++) faces[k++] = start + index.getX(j)
    else for (let j = 0; j < count; j++) faces[k++] = start + j
  }
  rider.rotation.x = head.rotation.x = 0
  pose(0, 0)
  const geo = new T.BufferGeometry()
  geo.setIndex(new T.BufferAttribute(faces, 1))
  geo.setAttribute('position', position)
  geo.setAttribute('normal', normal)
  geo.setAttribute('color', tint)
  geo.setAttribute('finish', finish)
  geo.setAttribute('uv', uv)
  return { geo, atlas: numbers(maps) }
}

export class Fleet {
  get available() {
    return this.mesh.count < capacity
  }
  readonly mesh: T.InstancedMesh
  private readonly crew = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  private readonly atlas: T.Texture
  constructor(boat?: Boat) {
    const { geo, atlas } = assemble(boat ?? buildPlayer(initialLevels()))
    this.atlas = atlas
    this.crew.setUsage(T.DynamicDrawUsage)
    geo.setAttribute('crew', this.crew)
    const mesh = (this.mesh = new T.InstancedMesh(geo, fleetMaterial(atlas), capacity))
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.visible = false
    mesh.layers.set(1)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  add(lane: number, matrix: T.Matrix4) {
    const n = this.mesh.count
    if (n >= capacity) return false
    const c = colors[lane]
    this.crew.setXYZW(n, c.r, c.g, c.b, lane)
    this.mesh.setMatrixAt(n, matrix)
    this.mesh.count++
    return true
  }
  flush() {
    this.mesh.visible = !!this.mesh.count
    if (this.mesh.visible) {
      this.mesh.instanceMatrix.needsUpdate = true
      this.crew.needsUpdate = true
    }
  }
  release() {
    this.atlas.dispose()
  }
}
