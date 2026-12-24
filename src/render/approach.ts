import * as T from 'three'
import { smooth } from '../game/math'

// Incoming bridgework becomes visible through about 160 m of haze while
// travelling toward it. The same spatial ramp is used at every speed.
export const distantLimit = 448
export const definition = (range: number, limit = distantLimit, reveal = 161) =>
  smooth((limit - range) / reveal)

// If every girder and every floor is blended separately a pile of faint
// beams becomes an opaque building immediately. Render the nearest depth
// first, then reveal exactly that surface over the already lit skyline.
// This happens inside the ordinary draw list of BOTH the mirror and the
// main camera. No second skyline image or fullscreen buffer is required.
const mask = new T.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: true,
  side: T.DoubleSide,
  transparent: true,
  forceSinglePass: true,
})

interface Surface {
  mesh: T.Mesh
  depth: T.Mesh
  original: T.Material
  fade: T.Material
  order: number
}

export class Approach {
  private materials = new WeakMap<T.Material, T.Material>()
  private surfaces: Surface[] = []
  private current?: T.Group

  private solid(mesh: T.Object3D): mesh is T.Mesh<T.BufferGeometry, T.Material> {
    if (!(mesh instanceof T.Mesh) || mesh instanceof T.InstancedMesh || Array.isArray(mesh.material))
      return false
    const mat = mesh.material
    return !mat.transparent && mat.depthWrite && mat.alphaTest === 0 && !(mat instanceof T.ShaderMaterial)
  }

  private fading(original: T.Material) {
    let copy = this.materials.get(original)
    if (!copy) {
      copy = original.clone()
      copy.onBeforeCompile = original.onBeforeCompile
      copy.customProgramCacheKey = original.customProgramCacheKey.bind(original)
      copy.transparent = true
      copy.forceSinglePass = true
      copy.depthWrite = false
      copy.blending = T.CustomBlending
      copy.blendSrc = T.ConstantAlphaFactor
      copy.blendDst = T.OneMinusConstantAlphaFactor
      copy.blendSrcAlpha = T.ZeroFactor
      copy.blendDstAlpha = T.OneFactor
      this.materials.set(original, copy)
    }
    return copy
  }

  // Transparent variants have their own GPU programs. Schedule them while
  // this area is still beyond the reveal distance. The renderer de-duplicates
  // each material and compiles at most one queued variant per frame.
  prepare(group: T.Group, provision: (packet: T.Group) => void) {
    const packet = new T.Group()
    const queued = new Set<T.Material>()
    group.traverse((child) => {
      if (!this.solid(child) || queued.has(child.material)) return
      if (!queued.size) packet.add(new T.Mesh(child.geometry, mask))
      queued.add(child.material)
      packet.add(new T.Mesh(child.geometry, this.fading(child.material)))
    })
    if (queued.size) provision(packet)
  }

  update(incoming: T.Group | undefined, coverage: number) {
    if (coverage >= 1 || coverage <= 0) incoming = undefined
    if (this.current !== incoming) {
      this.reset()
      if (!incoming) return
      this.current = incoming
      incoming.traverse((mesh) => {
        if (!this.solid(mesh)) return
        const original = mesh.material
        const fade = this.fading(original)
        const depth = new T.Mesh(mesh.geometry, mask)
        depth.layers.mask = mesh.layers.mask & ((1 << 0) | (1 << 2))
        depth.renderOrder = -12
        depth.intersectsFrustum = mesh.intersectsFrustum
        depth.onBeforeRender = mesh.onBeforeRender
        this.surfaces.push({ mesh, depth, original, fade, order: mesh.renderOrder })
      })
      for (const { mesh, depth, fade } of this.surfaces) {
        mesh.add(depth)
        mesh.renderOrder = -11
        mesh.material = fade
      }
    }
    for (const surface of this.surfaces) surface.fade.blendAlpha = coverage
  }

  reset() {
    for (const { mesh, depth, original, order } of this.surfaces) {
      depth.removeFromParent()
      mesh.material = original
      mesh.renderOrder = order
    }
    this.current = undefined
    this.surfaces.length = 0
  }
}
