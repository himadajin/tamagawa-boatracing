import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type Vec = [number, number, number]
export const PI = Math.PI
export const TAU = PI * 2
const box = new T.BoxGeometry()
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
  private positions: number[] = []
  private colors: number[] = []
  private normals: number[] = []
  private faces: number[] = []

  add(geo: T.BufferGeometry, c: number, p: Vec, size: Vec = one, r: Vec | T.Quaternion = zero) {
    mat.compose(
      pos.set(...p),
      r instanceof T.Quaternion ? r : rot.setFromEuler(euler.set(...r)),
      scale.set(...size),
    )
    normalMat.getNormalMatrix(mat)
    const att = geo.attributes,
      tint = shade(c)
    const offset = this.positions.length / 3
    for (let i = 0; i < att.position.count; i++) {
      vector.fromBufferAttribute(att.position, i).applyMatrix4(mat)
      this.positions.push(vector.x, vector.y, vector.z)
      vector.fromBufferAttribute(att.normal, i).applyNormalMatrix(normalMat)
      this.normals.push(vector.x, vector.y, vector.z)
      if (att.color) {
        vector.fromBufferAttribute(att.color, i)
        this.colors.push(tint.r * vector.x, tint.g * vector.y, tint.b * vector.z)
      } else this.colors.push(tint.r, tint.g, tint.b)
    }
    if (geo.index) {
      for (const i of geo.index.array) this.faces.push(i + offset)
    } else {
      for (let i = 0; i < att.position.count; i++) this.faces.push(offset + i)
    }
    return this
  }

  box(c: number, p: Vec, size: Vec, r: Vec = zero) {
    return this.add(box, c, p, size, r)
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
    const off = this.positions.length / 3,
      tint = shade(c)
    pos.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    vector
      .set(e[0] - a[0], e[1] - a[1], e[2] - a[2])
      .cross(pos)
      .normalize()
      .negate()
    this.positions.push(...a, ...b, ...e, ...d)
    for (let i = 0; i < 4; i++) {
      this.colors.push(tint.r, tint.g, tint.b)
      this.normals.push(vector.x, vector.y, vector.z)
    }
    this.faces.push(off, off + 1, off + 2, off + 1, off + 3, off + 2)
    return this
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.faces)
    return g
  }
  mesh(parent: T.Object3D, finish: 'paint' | 'lit' | 'flat' = 'flat') {
    if (!this.faces.length) return
    const m = new T.Mesh(this.geometry(), finish === 'paint' ? skin : finish === 'lit' ? glow : matte)
    parent.add(m)
    return m
  }
}

export function surface(w: number, h: number, fn: (u: number, v: number) => Vec) {
  const pos: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) {
      const u = i / w,
        v = j / h
      pos.push(...fn(u, v))
      uv.push(u, v)
      const k = j * (w + 1) + i
      if (i < w && j < h) index.push(k, k + 1, k + w + 1, k + 1, k + w + 2, k + w + 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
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
