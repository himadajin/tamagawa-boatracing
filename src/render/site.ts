import * as T from 'three'
import { indexLevels } from './visibility'
import { dress, type Wall } from './substrate'
import { receiveLight } from './daylight'
import { Model, PI, TAU, texture, type Vec } from './geometry'
import { randomStream } from '../game/math'

export type Rand = () => number
const steel = 0x787e7c,
  zinc = 0xb2b5b0,
  concrete = 0x989890,
  iron = 0x414548
const palette = [0x383e3c, 0x424b45, 0x434935, 0x454734, 0x4a503b, 0x5e5d47]
export const pick = (r: Rand, colors: number[]) => colors[Math.floor(r() * colors.length)]
const building = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
let grain: T.DataTexture
function grit() {
  if (grain) return grain
  const rand = randomStream(934)
  const data = Uint8Array.from({ length: 256 * 256 }, () => rand() * 256)
  grain = new T.DataTexture(data, 256, 256, T.RedFormat)
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.magFilter = T.LinearFilter
  grain.minFilter = T.LinearMipmapLinearFilter
  grain.generateMipmaps = true
  grain.needsUpdate = true
  return grain
}
building.onBeforeCompile = (shader) => {
  shader.uniforms.grit = { value: grit() }
  shader.vertexShader =
    'varying vec3 sitePoint,siteNormal;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 sitePoint=position; siteNormal=normal;`,
    )
  shader.fragmentShader =
    'varying vec3 sitePoint,siteNormal; uniform sampler2D grit;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
 vec2 mapUV=vec2(sitePoint.x+sitePoint.z,sitePoint.y+sitePoint.x*.023);
 float weather=texture2D(grit,mapUV*vec2(.032,.004)).r;
 float aggregate=texture2D(grit,mapUV*.23).r;
 float stain=texture2D(grit,mapUV*vec2(.14,.007)).r;
 float waterline=1.-smoothstep(-.08,.44,sitePoint.y+.16*weather);
 float occluded=1.-smoothstep(.0,1.75,sitePoint.y);
 diffuseColor.rgb*=.83+weather*.141+aggregate*.131+stain*.048;
 diffuseColor.rgb*=vec3(1.)-vec3(.51,.43,.58)*waterline-.15*occluded;
 diffuseColor.rgb*=.9+.1*abs(siteNormal.y);`,
    )
}
const wallsByType = {
  concrete: building,
  plaster: building.clone(),
  ashlar: building.clone(),
  limestone: building.clone(),
}
for (const k of ['plaster', 'ashlar', 'limestone', 'concrete'] as const) {
  wallsByType[k].onBeforeCompile = building.onBeforeCompile
  dress(wallsByType[k], k)
}
export function masonry(m: Model, parent: T.Object3D, type: Wall = 'concrete') {
  const mesh: T.Mesh | undefined = m.mesh(parent)
  if (mesh) {
    mesh.material = wallsByType[type]
    mesh.layers.enable(3)
    mesh.layers.enable(2)
  }
  return mesh
}

/** Structural wall, surveyed sheet lengths, expansion seams, tide band and bollards. */
export function quay(m: Model, x: number, y: number, z: number, length: number, side: number, rail = true) {
  const s = side
  m.box(concrete, [x + s * 1.5, (y - 0.65) / 2, z], [3, y + 0.65, length + 0.01])
  m.box(0xb8b7ae, [x + s * 0.15, y + 0.062, z], [0.62, 0.126, length + 0.01])
  const count = Math.ceil(length / 4)
  for (let i = 0; i < count; i++) {
    const at = z + length * ((i + 0.5) / count - 0.5)
    m.box(iron, [x - s * 0.011, y * 0.46, at], [0.027, y * 1.1, 0.025])
    if (i % 3 === 0) {
      m.cylinder(iron, [x + s * 0.39, y + 0.25, at], 0.12, 0.154, 0.4, undefined, 7)
      m.box(iron, [x + s * 0.35, y + 0.43, at], [0.39, 0.075, 0.25])
    }
    if (rail) m.box(zinc, [x + s * 0.49, y + 0.57, at], [0.055, 1.11, 0.054])
  }
  if (rail) for (const h of [0.48, 0.86, 1.12]) m.box(steel, [x + s * 0.49, y + h, z], [0.046, 0.043, length])
}

export function pole(m: Model, x: number, y: number, z: number, dz: number, h = 10.2) {
  m.cylinder(0x888781, [x, y + h / 2, z], 0.119, 0.183, h, undefined, 7)
  m.box(iron, [x, y + h - 0.41, z], [2.43, 0.063, 0.129])
  m.cylinder(steel, [x + 0.33, y + h - 1.6, z], 0.23, 0.22, 0.82, undefined, 8)
  for (let i = -1; i <= 1; i++) {
    const px = x + i * 1.04
    m.cylinder(0xbac1ba, [px, y + h - 0.235, z], 0.078, 0.055, 0.27, undefined, 6)
    if (dz)
      for (let j = 0; j < 6; j++) {
        const point = (t: number): Vec => [px, y + h - 0.14 - 1.8 * t * (1 - t), z + dz * t]
        const a = point(j / 6),
          b = point((j + 1) / 6)
        m.quad(iron, a, b, [px, b[1] - 0.031, b[2]], [px, a[1] - 0.031, a[2]])
      }
  }
}
// Leaves grow on radial branches, with a cut-out atlas for the smallest
// twigs. Every tree has a 3D trunk and a unique skeleton, never a rotating card.
function twigMap(bare: boolean) {
  return texture(512, 512, (ctx) => {
    const r = randomStream(bare ? 881 : 571)
    function sprig(x: number, y: number, a: number, len: number, n: number) {
      const dx = Math.cos(a) * len,
        dy = Math.sin(a) * len
      ctx.strokeStyle = bare ? '#f2f1ee' : '#73756a'
      ctx.lineWidth = bare ? 0.69 + 5.2 * (n / 5) ** 2 : 1.2 + 7.3 * (n / 5) ** 1.8
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + dx, y + dy)
      ctx.stroke()
      if (n === 0) {
        if (bare) return
        for (let j = 0; j < 9; j++) {
          ctx.fillStyle = ['#d0d0c8', '#fafaf5', '#9b9f93', '#b8bbb3'][j % 4]
          ctx.beginPath()
          ctx.ellipse(
            x + dx + (r() - 0.5) * 65,
            y + dy + (r() - 0.5) * 59,
            4 + r() * 6,
            2 + r() * 4,
            r() * PI,
            0,
            TAU,
          )
          ctx.fill()
        }
        return
      }
      const branches = bare ? (n % 2 === 0 ? 3 : 2) : n === 4 ? 4 : 3
      for (let i = 0; i < branches; i++) {
        const v = 0.53 + 0.47 * r()
        sprig(
          x + dx * v,
          y + dy * v,
          a + (i / (branches - 1) - 0.5) * 1.91 + (r() - 0.5) * 0.73,
          len * (0.55 + r() * 0.24),
          n - 1,
        )
      }
    }
    sprig(253, 505, -PI / 2, 162, 5)
  })
}
export const foliageTime = { value: 0 }
// Alpha-to-coverage only on the multisampled colour target. Reflections,
// light probes and non-MSAA devices keep the conventional binary cutout.
export const foliageCoverage = { value: false }
type Tips = boolean | 'conifer'
function needles() {
  return texture(512, 512, (ctx) => {
    const r = randomStream(6143)
    ctx.lineCap = 'round'
    const shoot = (x: number, y: number, u: number, v: number, w: number, col: string) => {
      ctx.lineWidth = w
      ctx.strokeStyle = col
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(u, v)
      ctx.stroke()
    }
    // Side shoots densely overlap around the frond's central axis. Their
    // spread narrows near the tip, with a few gaps where a branch broke.
    for (let i = 0; i < 35; i++) {
      const t = i / 35,
        x = 251 + 19 * t + 8 * Math.sin(t * 6),
        y = 509 - 478 * t
      shoot(x, y, 252 + 19 * t + 8 * Math.sin((t + 0.03) * 6), y - 19, 18 - 12 * t, '#687160')
      for (const side of [-1, 1]) {
        if (r() < 0.084) continue
        const span =
          (0.78 + 0.32 * r()) *
          188 *
          (0.33 + 0.67 * Math.sin(PI * (0.134 + t * 0.865)) ** 0.91) *
          (1 - 0.43 * t)
        const endX = x + side * span,
          up = (r() * 0.4 + 0.34) * span
        shoot(x, y, endX, y - up, 10 - 4 * t, '#839075')
        for (let j = 0; j < 18; j++) {
          const v = j / 18
          const px = x + side * span * v,
            py = y - v * up
          const size = (0.6 + r() * 0.64) * (21 + 29 * (1 - v))
          const tint = ['#a2aa96', '#aeb79d', '#cad0b8', '#dae0ca', '#e5e6d4'][Math.floor(r() * 5)]
          shoot(px, py, px + side * size * (0.52 + r()), py - size * (0.14 + r()), 6 + r() * 5, tint)
          if (j % 2 === 0)
            shoot(px, py, px + side * size * 0.784, py + size * r() * 0.52, 7 + r() * 3, '#8d957c')
        }
      }
    }
  })
}
const foliageMats = new Map<Tips, T.MeshLambertMaterial>()
function leaves(bare: Tips) {
  let mat = foliageMats.get(bare)
  if (mat) return mat
  mat = new T.MeshLambertMaterial({
    map: bare === 'conifer' ? needles() : twigMap(bare),
    side: T.DoubleSide,
    vertexColors: true,
    alphaTest: bare === 'conifer' ? 0.339 : bare ? 0.156 : 0.49,
    alphaToCoverage: true,
    forceSinglePass: true,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = foliageTime
    shader.uniforms.leafCoverage = foliageCoverage
    shader.fragmentShader =
      'uniform bool leafCoverage;\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `
     if(leafCoverage){
       float aa=max(fwidth(diffuseColor.a)*.74,.043);
       diffuseColor.a=smoothstep(alphaTest-aa,alphaTest+aa,diffuseColor.a);
       if(diffuseColor.a<.025)discard;
     }else{
       if(diffuseColor.a<alphaTest)discard;
       diffuseColor.a=1.;
     }
   `,
      )
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      float wave=windTime+position.x*.57+position.z*.21;
      transformed.xz+=vec2(.071*sin(wave)+.044*cos(wave*1.9),.033*cos(wave))*uv.y*uv.y;
   `,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      outgoingLight+=diffuseColor.rgb*(.183+.35*max(0.,normal.y));
      #include <opaque_fragment>
   `,
    )
  }
  receiveLight(mat, bare ? 'winter' : 'leaves')
  foliageMats.set(bare, mat)
  return mat
}
export class Grove {
  private wood = new Model()
  private foliage = new Map<Tips, { p: number[]; c: number[]; uv: number[]; faces: number[] }>()
  constructor(private r: Rand) {}
  conifer(x: number, y: number, z: number, h: number, young = false) {
    const r = this.r,
      a = r() * TAU,
      bend = h * (0.012 + 0.061 * r())
    const get = (t: number): Vec => [x + bend * t * t * sinA, y + h * t, z + bend * t * t * cosA]
    const sinA = Math.sin(a),
      cosA = Math.cos(a)
    this.wood.branch(0x534b3d, get(0), get(0.63), h * 0.0174, h * 0.009, 6)
    this.wood.branch(0x62594a, get(0.63), get(1), h * 0.009, h * 0.0018, 5)
    let g = this.foliage.get('conifer')
    if (!g) {
      g = { p: [], c: [], uv: [], faces: [] }
      this.foliage.set('conifer', g)
    }
    const pigment = new T.Color(pick(r, [0x42503a, 0x536147, 0x3e513e, 0x475645, 0x3c4d39]))
    const base = young ? 0.089 + r() * 0.18 : 0.23 + r() * 0.283
    const levels = young ? 7 : 11 + Math.floor(4 * r())
    const spread = (young ? 0.17 : 0.11) + r() * 0.064
    for (let i = 0; i < levels; i++) {
      const t = i / levels
      const b = base + t * (1 - base)
      const n = 5 + Math.floor(r() * 2)
      const phase = a + i * 2.451 + 0.729 * r()
      const span = spread * h * (1 - 0.731 * t ** 1.97) * (0.81 + r() * 0.37)
      for (let j = 0; j < n; j++) {
        if (r() < 0.12 * (1 - t)) continue
        const [x0, y0, z0] = get(b + 0.038 * (r() - 0.5))
        const a = phase + (TAU * j) / n + 0.44 * r(),
          dx = Math.cos(a),
          dz = Math.sin(a)
        const size = span * (0.74 + r() * 0.43)
        const lift = (0.51 * t - 0.25 + 0.365 * (r() - 0.5)) * size
        const w = size * (0.42 + 0.22 * r()),
          slope = 0.72 * (r() - 0.5)
        const at = g.p.length / 3
        for (let k = 0; k < 6; k++) {
          const v = Math.floor(k * 0.5) * 0.5
          const side = k % 2 ? 1 : -1
          const beta = v * 0.391
          const span = side * w * (0.67 + 0.456 * v)
          const xx = x0 + size * dx * v + span * dz
          const zz = z0 + size * dz * v - span * dx
          const yy = y0 + lift * v - 0.096 * size * Math.sin(PI * v) + span * (beta + slope)
          g.p.push(xx, yy, zz)
          g.uv.push(k % 2, v)
          const f = (0.45 + 0.88 * v) * (0.65 + 0.54 * t)
          g.c.push(pigment.r * f, pigment.g * f, pigment.b * f)
        }
        for (let row = 0; row < 2; row++) {
          const q = at + row * 2
          g.faces.push(q, q + 1, q + 2, q + 1, q + 3, q + 2)
        }
      }
    }
  }
  // A tuft is an outward facing group of sprays around a real branch end.
  // The bases meet at the twig. It can fill an open crotch without growing
  // an entire vertical tree from the tip of a limb.
  tuft(base: Vec, length: number, bearing: number, tint: number, count = 5) {
    let g = this.foliage.get(false)
    if (!g) {
      g = { p: [], c: [], uv: [], faces: [] }
      this.foliage.set(false, g)
    }
    const pigment = new T.Color(tint),
      r = this.r
    for (let j = 0; j < count; j++) {
      const a = bearing + 2.39996 * j + r() * 0.78
      const l = length * (0.62 + 0.67 * r())
      const w = l * (0.49 + 0.35 * r())
      const tilt = 0.36 + 0.98 * r()
      const end: Vec = [
        base[0] + l * (Math.cos(a) * 0.53 + 0.35 * Math.cos(bearing)),
        base[1] + l * tilt * 0.74,
        base[2] + l * (Math.sin(a) * 0.53 + 0.35 * Math.sin(bearing)),
      ]
      const nx = -Math.sin(a) * w,
        nz = Math.cos(a) * w,
        dy = w * (r() - 0.5) * 0.79
      const i = g.p.length / 3
      for (const [point, side] of [
        [base, -1],
        [base, 1],
        [end, 1],
        [end, -1],
      ] as const) {
        g.p.push(point[0] + side * nx, point[1] + side * dy, point[2] + side * nz)
        const f = point === base ? 0.49 : 0.82 + 0.62 * r()
        g.c.push(pigment.r * f, pigment.g * f, pigment.b * f)
      }
      g.uv.push(0, 0, 1, 0, 1, 1, 0, 1)
      g.faces.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
  }
  tree(x: number, y: number, z: number, h: number, bare = false, color?: number) {
    const r = this.r,
      trunk = bare ? 0x4d4841 : 0x494539
    const leaf = new T.Color(color ?? (bare ? 0x544f49 : pick(r, palette)))
    const width = (0.196 + r() * 0.206) * h
    const count = bare ? 10 : 11
    const base: Vec = [x, y, z]
    const crown: Vec = [x + (r() - 0.5) * h * 0.063, y + h * 0.65, z + (r() - 0.5) * h * 0.073]
    this.wood.branch(trunk, base, crown, h * 0.023, h * 0.008, 5)
    let g = this.foliage.get(bare)
    if (!g) {
      g = { p: [], c: [], uv: [], faces: [] }
      this.foliage.set(bare, g)
    }
    for (let b = 0; b < count; b++) {
      const a = b * 2.39996 + x
      const t = b / count
      const span = width * (0.57 + 0.46 * r()) * (1 - t * 0.65)
      // The trunk leans with the canopy. Anchor each crotch on its actual
      // centreline, even where the branch springs from a tall, narrow bole.
      const f = (0.25 + t * 0.34 + 0.046 * Math.sin(1.67 * a)) / 0.65
      const start: Vec = [mixPoint(x, crown[0], f), y + h * 0.65 * f, mixPoint(z, crown[2], f)]
      const tip: Vec = [
        x + Math.cos(a) * span * 0.8,
        y + h * (0.419 + t * 0.39),
        z + Math.sin(a) * span * 0.8,
      ]
      const offset = 0.111 * span * Math.cos(a * 2.86)
      const fork: Vec = [
        mixPoint(start[0], tip[0], 0.467) + Math.sin(a) * offset,
        mixPoint(start[1], tip[1], 0.51) + 0.033 * h * Math.sin(3.61 * a),
        mixPoint(start[2], tip[2], 0.467) - Math.cos(a) * offset,
      ]
      this.wood.branch(trunk, start, fork, h * 0.009, h * 0.004, 4)
      const twig = () => this.wood.branch(trunk, fork, tip, h * 0.004, h * 0.0016, 4)
      if (bare) twig()
      else this.wood.detail(twig)
      const length = h * (bare ? 0.375 : 0.354) * (0.77 + r() * 0.52)
      for (let j = 0; j < 2; j++) {
        const theta = a + j * PI * 0.54
        const nx = Math.cos(theta) * length * 0.71,
          nz = Math.sin(theta) * length * 0.71
        const top: Vec = [
          tip[0] + Math.cos(a) * length * 0.54,
          tip[1] + length * 0.67,
          tip[2] + Math.sin(a) * length * 0.54,
        ]
        const i = g.p.length / 3
        g.p.push(
          tip[0] - nx,
          tip[1],
          tip[2] - nz,
          tip[0] + nx,
          tip[1],
          tip[2] + nz,
          top[0] + nx,
          top[1],
          top[2] + nz,
          top[0] - nx,
          top[1],
          top[2] - nz,
        )
        g.uv.push(0, 0, 1, 0, 1, 1, 0, 1)
        g.faces.push(i, i + 1, i + 2, i, i + 2, i + 3)
        for (let k = 0; k < 4; k++) {
          const f = (k < 2 ? 0.49 : 1.18) * (0.6 + t * 0.68)
          g.c.push(leaf.r * f, leaf.g * f, leaf.b * f)
        }
      }
    }
  }
  build(parent: T.Object3D) {
    this.wood.mesh(parent)
    for (const [bare, g] of this.foliage) {
      const geo = new T.BufferGeometry()
      geo.setIndex(g.faces)
      geo.setAttribute('position', new T.Float32BufferAttribute(g.p, 3))
      geo.setAttribute('color', new T.Float32BufferAttribute(g.c, 3))
      geo.setAttribute('uv', new T.Float32BufferAttribute(g.uv, 2))
      geo.computeVertexNormals()
      const canopy = new T.Mesh(geo, leaves(bare))
      if (bare === 'conifer') {
        const reduced: number[] = []
        for (let j = 0; j < g.p.length / 3; j += 6) {
          if (j % 18 === 6) continue
          reduced.push(j, j + 1, j + 4, j + 1, j + 5, j + 4)
        }
        indexLevels(canopy, reduced)
      }
      parent.add(canopy)
    }
  }
}
function mixPoint(a: number, b: number, v: number) {
  return a + (b - a) * v
}

/** Mottled, directionally eroded soil, rock, and sand. Coordinates are in metres;
 * noise follows each surface into the reflection pass. */
const field = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
field.onBeforeCompile = (shader) => {
  shader.uniforms.grit = { value: grit() }
  shader.vertexShader =
    'varying vec3 sitePos,siteNorm;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
   sitePos=position;siteNorm=normal;
 `,
    )
  shader.fragmentShader =
    'varying vec3 sitePos,siteNorm;uniform sampler2D grit;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
   vec2 p=sitePos.xz+vec2(-.137,.87)*sitePos.y;
   float rubble=texture2D(grit,p*.074).r;
   float bed=texture2D(grit,p*.0031).r;
   float seams=texture2D(grit,p*.015+(bed-.5)*.004).r;
   float fine=texture2D(grit,p*.226).r;
   float tide=smoothstep(.03,.6,sitePos.y+.16*seams);
   float ledge=1.-abs(siteNorm.y);
   float band=texture2D(grit,vec2(dot(p,vec2(.004,.002)),sitePos.y*.061+bed*.004)).r;
   diffuseColor.rgb*=clamp(.34+.52*bed+.44*seams+.28*rubble+.1*fine+ledge*.53*(band-.61),.37,1.46);
   diffuseColor.rgb*=mix(vec3(.48,.55,.53),vec3(1.),tide);
   // Decametre-scale joints and iron staining break up exposed headlands
   // beyond the useful range of the scanned surface normals.
   float high=smoothstep(2.,21.,sitePos.y);
   if(high>.0){
      vec2 plane=vec2(sitePos.x+sitePos.z*.67,sitePos.y-.178*sitePos.x-.034*sitePos.z);
      float layer=texture2D(grit,plane*vec2(.000104,.0012)).r;
      float scar=texture2D(grit,plane*vec2(.00171,.00016)+.0006*bed).r;
      float rift=texture2D(grit,plane*vec2(.000537,.00029)).r;
      float cut=smoothstep(.47,.77,scar*.38+seams*.12+rift*.32+layer*.18);
      diffuseColor.rgb*=mix(vec3(1.),mix(vec3(1.63,1.41,1.18),vec3(.34,.37,.41),cut)*(.69+.59*layer),high);
      float strata=layer*.59+.39*scar+.32*seams;
      diffuseColor.rgb*=.79+.24*strata;
   }
 `,
    )
}
dress(field, 'stone')
export function mineral(model: Model, parent: T.Object3D) {
  const mesh: T.Mesh | undefined = model.mesh(parent)
  if (mesh) {
    mesh.material = field
    mesh.layers.enable(3)
    mesh.layers.enable(2)
  }
  return mesh
}
