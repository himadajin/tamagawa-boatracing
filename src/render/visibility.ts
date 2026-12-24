import { Box3, BufferAttribute, InstancedMesh, Mesh, type Object3D } from 'three'

/** The chase lens and planar camera share a horizon but have different
 * frusta. A box is much tighter than a sphere around a long strip of
 * riverbank. Test the actual pass instead of toggling object.visible,
 * which would also remove off-screen shadows and probe contributions. */
const frame = new Box3()
const intersects: Mesh['intersectsFrustum'] = function (this: Mesh, frustum) {
  return frustum.intersectsBox(frame.copy(this.geometry.boundingBox!).applyMatrix4(this.matrixWorld))
}
export function fitShore(root: Object3D) {
  root.traverse((o) => {
    if (!(o instanceof Mesh) || o instanceof InstancedMesh || !o.frustumCulled) return
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    o.intersectsFrustum = intersects
  })
}

// Keep small secondary passes separate from the main camera. The shadow
// camera has its own mask and never inherits the current refraction pass.
export const PROXY = 5
export const PLAYER = 6

// On the light preset use only the atmospheric radiance for the 6-face
// enamel probe. Shorelines still have a live planar reflection.
export const ATMOSPHERE = 7
export const REFLECTED_RACER = 8
const simplified = new WeakSet<Object3D>()
export const coarsePass = (camera: Object3D) => simplified.has(camera)
export function coarseView(camera: Object3D, active: boolean) {
  if (active) simplified.add(camera)
  else simplified.delete(camera)
}

/** A second index range references the same positions, normals, colours
 * and UVs. The draw callback selects a range per camera, keeping quality
 * switches and secondary views independent without a second vertex upload. */
export function indexLevels(mesh: Mesh, coarse: number[]) {
  const geo = mesh.geometry
  const original = geo.index!
  const full = original.count
  if (coarse.length >= full) return
  const combined = new (original.array instanceof Uint32Array ? Uint32Array : Uint16Array)(
    full + coarse.length,
  )
  combined.set(original.array)
  combined.set(coarse, full)
  geo.setIndex(new BufferAttribute(combined, 1))
  const reduced = coarse.length
  geo.setDrawRange(0, full)
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (coarsePass(camera)) geo.setDrawRange(full, reduced)
    else geo.setDrawRange(0, full)
  }
}
