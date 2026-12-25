import * as T from 'three'
import { indexLevels } from './visibility'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type Vec = [number, number, number]
export const PI = Math.PI
export const TAU = PI * 2
const box = new T.BoxGeometry()
const boxPositions = box.attributes.position.array
const boxNormals = box.attributes.normal.array
const boxIndices = box.index!.array
const shapes = new Map<string, T.BufferGeometry>()
const shades = new Map<number, T.Color>()
const skin = new T.MeshPhongMaterial({
  vertexColors: true,
  shininess: 45,
  specular: 0x282631,
  side: T.DoubleSide,
})
const matte = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
const glow = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
const vector = new T.Vector3()
const pos = new T.Vector3()
const rot = new T.Quaternion()
const euler = new T.Euler()
const tangent = new T.Vector3(),
  bitangent = new T.Vector3()
const up = new T.Vector3(0, 1, 0)
const mat = new T.Matrix4()
const normalMat = new T.Matrix3()
const scale = new T.Vector3()
const zero: Vec = [0, 0, 0]
const one: Vec = [1, 1, 1]
function shape(key: string, make: () => T.BufferGeometry) {
  if (!shapes.has(key)) shapes.set(key, make())
  return shapes.get(key)!
}
function shade(hex: number) {
  if (!shades.has(hex)) shades.set(hex, new T.Color(hex))
  return shades.get(hex)!
}

/** Bake small rigid parts into one draw, keeping individual normals and vertex colours. */
export class Model {
  private positions = new Float32Array(0)
  private colors = new Float32Array(0)
  private normals = new Float32Array(0)
  private faces = new Uint32Array(0)
  private coordinates = 0
  private indexCount = 0
  private reduced?: number[]
  private copied = 0
  get vertexCount() {
    return this.coordinates / 3
  }

  // Reserve once per primitive. A partially built model can survive several
  // generator yields, so its buffers must stay independent of other models.
  private reserve(vertices: number, indices: number) {
    const needed = this.coordinates + vertices * 3
    if (needed > this.positions.length) {
      const capacity = Math.max(needed, this.positions.length * 2, 3 * 256)
      const grow = (old: Float32Array) => {
        const next = new Float32Array(capacity)
        next.set(old)
        return next
      }
      this.positions = grow(this.positions)
      this.normals = grow(this.normals)
      this.colors = grow(this.colors)
    }
    if (this.indexCount + indices > this.faces.length) {
      const next = new Uint32Array(Math.max(this.indexCount + indices, this.faces.length * 2, 512))
      next.set(this.faces)
      this.faces = next
    }
  }

  private vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    r: number,
    g: number,
    b: number,
  ) {
    const i = this.coordinates
    this.positions[i] = x
    this.positions[i + 1] = y
    this.positions[i + 2] = z
    this.normals[i] = nx
    this.normals[i + 1] = ny
    this.normals[i + 2] = nz
    this.colors[i] = r
    this.colors[i + 1] = g
    this.colors[i + 2] = b
    this.coordinates += 3
  }

  private triangle(a: number, b: number, c: number) {
    this.faces[this.indexCount++] = a
    this.faces[this.indexCount++] = b
    this.faces[this.indexCount++] = c
  }

  // The high-detail mesh owns all attributes. A level only replaces the
  // named section of its index list, leaving adjoining parts unchanged.
  private through(end: number) {
    const indices = (this.reduced ??= [])
    for (let i = this.copied; i < end; i++) indices.push(this.faces[i])
    this.copied = end
    return indices
  }
  detail(build: () => void) {
    this.through(this.indexCount)
    build()
    this.copied = this.indexCount
  }
  section(build: () => void, coarse: (indices: number[], first: number, count: number) => void) {
    const start = this.vertexCount
    const indices = this.through(this.indexCount)
    build()
    coarse(indices, start, this.vertexCount - start)
    this.copied = this.indexCount
  }
  terrain(c: number, w: number, h: number, step: number, fn: (u: number, v: number) => Vec) {
    this.section(
      () => this.surface(c, w, h, fn),
      (indices, start) => {
        for (let j = 0; j < h; j += step)
          for (let i = 0; i < w; i += step) {
            const a = start + j * (w + 1) + i,
              b = a + Math.min(step, w - i)
            const next = Math.min(step, h - j) * (w + 1)
            indices.push(a, b, a + next, b, b + next, a + next)
          }
      },
    )
  }

  add(geo: T.BufferGeometry, c: number, p: Vec, size: Vec = one, r: Vec | T.Quaternion = zero) {
    mat.compose(
      pos.set(...p),
      r instanceof T.Quaternion ? r : rot.setFromEuler(euler.set(...r)),
      scale.set(...size),
    )
    normalMat.getNormalMatrix(mat)
    const att = geo.attributes,
      tint = shade(c)
    const offset = this.vertexCount
    const count = att.position.count
    this.reserve(count, geo.index?.count ?? count)
    for (let i = 0; i < count; i++) {
      pos.fromBufferAttribute(att.position, i).applyMatrix4(mat)
      vector.fromBufferAttribute(att.normal, i).applyNormalMatrix(normalMat)
      const color = att.color
      this.vertex(
        pos.x,
        pos.y,
        pos.z,
        vector.x,
        vector.y,
        vector.z,
        color ? tint.r * color.getX(i) : tint.r,
        color ? tint.g * color.getY(i) : tint.g,
        color ? tint.b * color.getZ(i) : tint.b,
      )
    }
    if (geo.index) {
      const indices = geo.index.array
      for (let i = 0; i < indices.length; i++) this.faces[this.indexCount++] = offset + indices[i]
    } else {
      for (let i = 0; i < count; i++) this.faces[this.indexCount++] = offset + i
    }
    return this
  }

  box(c: number, p: Vec, size: Vec, r: Vec = zero) {
    // Positive axis scales leave the six unit normals unchanged. Keep the
    // same vertex and index order as BoxGeometry, including for detail cuts.
    if (r !== zero || size[0] <= 0 || size[1] <= 0 || size[2] <= 0) return this.add(box, c, p, size, r)
    const offset = this.vertexCount
    const tint = shade(c)
    this.reserve(boxPositions.length / 3, boxIndices.length)
    for (let i = 0; i < boxPositions.length; i += 3) {
      this.vertex(
        boxPositions[i] * size[0] + p[0],
        boxPositions[i + 1] * size[1] + p[1],
        boxPositions[i + 2] * size[2] + p[2],
        boxNormals[i],
        boxNormals[i + 1],
        boxNormals[i + 2],
        tint.r,
        tint.g,
        tint.b,
      )
    }
    for (let i = 0; i < boxIndices.length; i++) this.faces[this.indexCount++] = offset + boxIndices[i]
    return this
  }
  round(c: number, p: Vec, size: Vec, bevel = 0.03, r: Vec = zero, detail = 1) {
    const g = shape(
      'r' + size.join(',') + '-' + bevel + '-' + detail,
      () => new RoundedBoxGeometry(...size, detail, bevel),
    )
    return this.add(g, c, p, one, r)
  }
  orb(c: number, p: Vec, radii: Vec, r: Vec = zero, segments = 14) {
    return this.add(
      shape('s' + segments, () => new T.SphereGeometry(1, segments, Math.ceil(segments * 0.65))),
      c,
      p,
      radii,
      r,
    )
  }
  rock(c: number, p: Vec, radii: Vec, r: Vec = zero, detail = 0) {
    return this.add(
      shape('i' + detail, () => new T.IcosahedronGeometry(1, detail)),
      c,
      p,
      radii,
      r,
    )
  }
  cylinder(c: number, p: Vec, top: number, bottom: number, height: number, r: Vec = zero, sides = 12) {
    const ratio = Math.round((top / bottom) * 1000) / 1000
    const g = shape('c' + sides + '-' + ratio, () => new T.CylinderGeometry(ratio, 1, 1, sides))
    return this.add(g, c, p, [bottom, height, bottom], r)
  }
  /** Open, smooth tapered branch. No cap vertices are needed where stems
   * meet the trunk or terminate under foliage. Both ends share the ring. */
  branch(c: number, a: Vec, b: Vec, r: number, end: number, sides = 4) {
    const normal = vector.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    tangent.set(normal.y, -normal.x, 0)
    if (tangent.lengthSq() < 1e-7) tangent.set(1, 0, 0)
    else tangent.normalize()
    bitangent.crossVectors(normal, tangent)
    const color = shade(c),
      base = this.vertexCount
    this.reserve(sides * 2, sides * 6)
    for (let i = 0; i < sides; i++) {
      const theta = (i * TAU) / sides,
        u = Math.cos(theta),
        v = Math.sin(theta)
      const x = tangent.x * u + bitangent.x * v,
        y = tangent.y * u + bitangent.y * v,
        z = tangent.z * u + bitangent.z * v
      this.vertex(a[0] + x * r, a[1] + y * r, a[2] + z * r, x, y, z, color.r, color.g, color.b)
      this.vertex(b[0] + x * end, b[1] + y * end, b[2] + z * end, x, y, z, color.r, color.g, color.b)
      const lo = base + i * 2,
        hi = base + ((i + 1) % sides) * 2
      this.triangle(lo, hi, lo + 1)
      this.triangle(lo + 1, hi, hi + 1)
    }
    return this
  }
  rod(c: number, a: Vec, b: Vec, radius: number, end = radius, sides = 8) {
    const v = new T.Vector3(...b).sub(pos.set(...a))
    const length = v.length()
    const rotation = new T.Quaternion().setFromUnitVectors(up, v.normalize())
    const ratio = Math.round((end / radius) * 1000) / 1000
    const g = shape('c' + sides + '-' + ratio, () => new T.CylinderGeometry(ratio, 1, 1, sides))
    return this.add(
      g,
      c,
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      [radius, length, radius],
      rotation,
    )
  }
  torus(c: number, p: Vec, radius: number, tube: number, r: Vec = zero, arc = TAU, steps = 24) {
    const g = shape(
      't' + [radius, tube, arc, steps].join('/'),
      () => new T.TorusGeometry(radius, tube, 7, steps, arc),
    )
    return this.add(g, c, p, one, r)
  }
  hose(c: number, pts: Vec[], radius: number, segments = 14) {
    const curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)))
    return this.add(new T.TubeGeometry(curve, segments, radius, 6), c, zero)
  }

  surface(c: number, w: number, h: number, fn: (u: number, v: number) => Vec) {
    const g = surface(w, h, fn)
    return this.add(g, c, zero)
  }
  quad(c: number, a: Vec, b: Vec, d: Vec, e: Vec) {
    // Flat quads are common in crowds, lights and windows. Write them directly.
    const off = this.vertexCount,
      tint = shade(c)
    // Cross the diagonals (area-weighted sum of both face normals).
    // An arch or tapered sill can close to a triangle, with a == e.
    // Normalizing that zero edge would poison the entire HDR light probe.
    pos.set(e[0] - b[0], e[1] - b[1], e[2] - b[2])
    vector.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]).cross(pos)
    if (vector.lengthSq() < 1e-22) return this
    vector.normalize()
    this.reserve(4, 6)
    for (const p of [a, b, e, d])
      this.vertex(p[0], p[1], p[2], vector.x, vector.y, vector.z, tint.r, tint.g, tint.b)
    this.triangle(off, off + 1, off + 2)
    this.triangle(off + 1, off + 3, off + 2)
    return this
  }
  geometry() {
    // Only upload the populated prefix. The attribute constructors copy it
    // so edits to a finished mesh cannot affect the builder or later meshes.
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions.subarray(0, this.coordinates), 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals.subarray(0, this.coordinates), 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors.subarray(0, this.coordinates), 3))
    const indices = this.faces.subarray(0, this.indexCount)
    // WebGL reserves 0xffff for primitive restart. Match Three's setIndex.
    const wide = this.vertexCount >= 65536 && indices.some((i) => i >= 65535)
    g.setIndex(wide ? new T.Uint32BufferAttribute(indices, 1) : new T.Uint16BufferAttribute(indices, 1))
    return g
  }
  mesh(parent: T.Object3D, finish: 'paint' | 'lit' | 'flat' = 'flat') {
    if (!this.indexCount) return
    const m = new T.Mesh(this.geometry(), finish === 'paint' ? skin : finish === 'lit' ? glow : matte)
    if (this.reduced) indexLevels(m, this.through(this.indexCount))
    parent.add(m)
    return m
  }
}

/**
 * Sample a continuous, indexed sheet in strips. The generator only retains
 * its own typed arrays between tasks, so other modellers can safely share
 * the scratch vectors above. Normals are evaluated across strip boundaries.
 */
export function* surveySurface(w: number, h: number, fn: (u: number, v: number) => Vec, budget = 1400) {
  const points = (w + 1) * (h + 1)
  const pos = new Float32Array(3 * points),
    uv = new Float32Array(2 * points)
  const index = points >= 65536 ? new Uint32Array(6 * w * h) : new Uint16Array(6 * w * h)
  let offset = 0,
    last = 0
  for (let j = 0; j <= h; j++) {
    const v = j / h
    for (let i = 0; i <= w; i++) {
      const u = i / w
      const k = j * (w + 1) + i
      const p = fn(u, v)
      pos[k * 3] = p[0]
      pos[k * 3 + 1] = p[1]
      pos[k * 3 + 2] = p[2]
      uv[k * 2] = u
      uv[k * 2 + 1] = v
      if (i === w || j === h) continue
      index[offset++] = k
      index[offset++] = k + 1
      index[offset++] = k + w + 1
      index[offset++] = k + 1
      index[offset++] = k + w + 2
      index[offset++] = k + w + 1
    }
    if ((j + 1 - last) * (w + 1) >= budget) {
      last = j + 1
      yield
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  g.setIndex(new T.BufferAttribute(index, 1))
  g.computeVertexNormals()
  return g
}

export function surface(w: number, h: number, fn: (u: number, v: number) => Vec) {
  const scan = surveySurface(w, h, fn, Infinity)
  const result = scan.next()
  if (!result.done) throw Error('Synchronous survey interrupted')
  return result.value
}

export function group(parent: T.Object3D, p: Vec = zero, r: Vec = zero) {
  const g = new T.Group()
  g.position.set(...p)
  g.rotation.set(...r)
  parent.add(g)
  return g
}
export function texture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!, w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

const panels = new Map<string, T.MeshBasicMaterial>()
export function panel(
  parent: T.Object3D,
  id: string,
  p: Vec,
  size: [number, number],
  r: Vec,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  res = 512,
) {
  if (!panels.has(id)) {
    const h = Math.max(32, Math.round((res * size[1]) / size[0]))
    const map = texture(res, h, (ctx) => draw(ctx, res, h))
    panels.set(
      id,
      new T.MeshBasicMaterial({
        map,
        alphaTest: 0.15,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    )
  }
  const m = new T.Mesh(
    shape('plane', () => new T.PlaneGeometry(1, 1)),
    panels.get(id),
  )
  m.scale.set(...size, 1)
  m.position.set(...p)
  m.rotation.set(...r)
  parent.add(m)
  return m
}

export function sign(
  parent: T.Object3D,
  text: string,
  p: Vec,
  size: [number, number],
  r: Vec,
  fg = 'white',
  bg = '',
  italic = false,
) {
  return panel(
    parent,
    [text, fg, bg, italic, size[0] / size[1]].join('-'),
    p,
    size,
    r,
    (ctx, w, h) => {
      if (bg) {
        ctx.fillStyle = bg
        ctx.fillRect(0, 0, w, h)
      }
      ctx.fillStyle = fg
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font =
        (italic ? 'italic ' : '') +
        '1000 ' +
        Math.round(h * 0.87) +
        'px "Arial Black","Hiragino Sans",sans-serif'
      ctx.fillText(text, w / 2, h * 0.54, w * 0.94)
    },
    text.length > 8 || text === 'START' ? 1024 : 256,
  )
}

export function disposeModel(obj: T.Object3D) {
  obj.traverse((child) => {
    if (child instanceof T.Mesh && child.geometry !== shapes.get('plane')) child.geometry.dispose()
  })
  obj.removeFromParent()
}
