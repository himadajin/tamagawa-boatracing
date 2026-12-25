import * as T from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp, mix, randomStream } from '../game/math'
import type { Race } from '../game/race'
import { locate, type StageId } from '../game/stages'
import { turbulence } from './drift'
import type { WakeField } from './hydrodynamics'
import { nightfall } from './orbits'
import { rockScan } from './substrate'

const field = new ImprovedNoise()

/** A collisional fragment: an ellipsoid split along fracture planes, weathered by
 * ridged noise and craters. The vertex colour holds the light lost in hollows. */
export function asteroid(seed: number, detail: number, tint = new T.Color(1, 1, 1)) {
  const r = randomStream(5119 + seed * 131)
  const ball = () => {
    const y = r() * 2 - 1,
      a = r() * Math.PI * 2,
      s = Math.sqrt(1 - y * y)
    return new T.Vector3(s * Math.cos(a), y, s * Math.sin(a))
  }
  const stretch = new T.Vector3(1.12, 0.74 + 0.2 * r(), 0.84 + 0.22 * r())
  const cuts = Array.from({ length: 13 }, () => ({ axis: ball(), depth: 0.7 + 0.24 * r() }))
  const craters = Array.from({ length: 9 }, () => ({ axis: ball(), width: 0.12 + 0.34 * r() ** 2 }))
  const phase = r() * 90
  const raw = new T.IcosahedronGeometry(1, detail)
  raw.deleteAttribute('normal')
  raw.deleteAttribute('uv')
  const geometry = mergeVertices(raw, 1e-4)
  const position = geometry.getAttribute('position')
  const shade = new Float32Array(position.count * 3)
  const n = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(position, i).normalize()
    // Soft minimum of the sphere and all fracture planes.
    let sum = Math.exp(-1 / 0.03)
    for (const { axis, depth } of cuts) {
      const facing = n.dot(axis)
      if (facing > 0.2) sum += Math.exp(-depth / facing / 0.03)
    }
    const body = -0.03 * Math.log(sum)
    let relief = 0,
      amplitude = 0.085,
      f = 1.9
    for (let k = 0; k < 5; k++) {
      const v = field.noise(n.x * f + phase, n.y * f, n.z * f - phase)
      relief += amplitude * (k < 2 ? v * 1.3 : 0.32 - Math.abs(v) * 1.6)
      amplitude *= 0.52
      f *= 2.07
    }
    for (const { axis, width } of craters) {
      const h = n.distanceTo(axis) / width
      if (h < 1.6) relief += width * (0.09 * Math.exp(-((h - 1) ** 2) * 18) - 0.21 * Math.max(0, 1 - h * h))
    }
    const radius = body + relief
    position.setXYZ(i, n.x * radius * stretch.x, n.y * radius * stretch.y, n.z * radius * stretch.z)
    const open = clamp(0.86 + relief * 4.6, 0.34, 1.12)
    shade.set([tint.r * open, tint.g * open, tint.b * open], i * 3)
  }
  geometry.setAttribute('color', new T.BufferAttribute(shade, 3))
  geometry.computeVertexNormals()
  raw.dispose()
  return geometry
}

const shine = { value: new T.Color() }
const shineAxis = { value: new T.Vector3(0, -1, 0) }

/** Bare rock in hard sunlight. Its night side only receives what the nearest
 * planet, disc or galaxy reflects, instead of an even studio ambient. */
export const breccia = new T.MeshLambertMaterial({ vertexColors: true })
breccia.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, rockScan, { regolith: { value: turbulence() }, shine, shineAxis })
  s.vertexShader =
    'varying vec3 rockP,rockN;varying float rockScale;varying mat3 rockTurn;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 rockP=position;rockN=normal;rockTurn=normalMatrix;rockScale=1.;
 #ifdef USE_INSTANCING
 rockScale=length(instanceMatrix[0].xyz);
 rockTurn=normalMatrix*mat3(instanceMatrix)/max(.0001,rockScale);
 #endif`,
    )
  s.fragmentShader =
    `
 uniform sampler2D siteAlbedo,siteRelief,regolith;
 uniform vec2 strength;
 uniform vec3 shine,shineAxis;
 varying vec3 rockP,rockN;varying float rockScale;varying mat3 rockTurn;
 vec3 facing;
 vec3 scan(sampler2D map,vec3 p){
   return facing.x*texture2D(map,p.zy).rgb+facing.y*texture2D(map,p.xz).rgb+facing.z*texture2D(map,p.xy).rgb;
 }
 vec3 slope(vec3 p){
   vec2 a=texture2D(siteRelief,p.zy).xy*2.-1.,b=texture2D(siteRelief,p.xz).xy*2.-1.,c=texture2D(siteRelief,p.xy).xy*2.-1.;
   return facing.x*vec3(0.,a.y,a.x)+facing.y*vec3(b.x,0.,b.y)+facing.z*vec3(c.x,c.y,0.);
 }
 ` +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
   facing=pow(abs(normalize(rockN)),vec3(5.));
   facing/=facing.x+facing.y+facing.z;
   // One scan spans the whole fragment, a second one keeps its size in metres.
   vec3 whole=rockP*.47,close=rockP*rockScale*.39;
   float tone=scan(regolith,rockP*.021).r;
   float grain=scan(regolith,close*.17).r;
   if(strength.x>.0){
     float a=dot(scan(siteAlbedo,whole),vec3(.25,.67,.08))/.423;
     float b=dot(scan(siteAlbedo,close),vec3(.25,.67,.08))/.423;
     diffuseColor.rgb*=clamp(a*a*(.38+.62*b*b),.16,1.9);
   }else diffuseColor.rgb*=.45+1.1*grain;
   diffuseColor.rgb*=mix(vec3(.82,.87,.95),vec3(1.16,1.02,.86),tone);
 `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
   if(strength.y>.0){
     vec3 bent=normalize(rockN)+strength.y*(1.25*slope(whole)+.9*slope(close));
     normal=normalize(rockTurn*bent);
   }
 `,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
   reflectedLight.indirectDiffuse*=.16;
   float toward=dot(normal,normalize((viewMatrix*vec4(shineAxis,0.)).xyz));
   reflectedLight.indirectDiffuse+=diffuseColor.rgb*shine*pow(max(0.,.5+.5*toward),2.);
 `,
      )
}

interface Belt {
  /** Light reflected onto the rocks and where it comes from. */
  shine: T.Color
  from: T.Vector3
  rock: T.Color
}
const belt = (glow: T.Color, from: [number, number, number], rock: number): Belt => ({
  shine: glow,
  from: new T.Vector3(...from).normalize(),
  rock: new T.Color(rock),
})
const belts: Partial<Record<StageId, Belt>> = {
  galaxy: belt(new T.Color(0.2, 0.34, 0.6), [0, -1, -0.35], 0x8d8479),
  saturn: belt(new T.Color(0.42, 0.35, 0.25), [0.45, 0.1, -0.9], 0xd9d2c4),
  hole: belt(new T.Color(1.3, 0.52, 0.19), [0, -0.25, -1], 0x6d625a),
  edge: belt(new T.Color(0.72, 0.62, 0.62), [0, -0.8, -0.6], 0x8d8888),
}

type Drift = [progress: number, density: number, size: number]
// Dense belts and open stretches alternate, so that a long passage keeps changing.
const drifts: Partial<Record<StageId, Drift[]>> = {
  galaxy: [
    [0, 0.34, 1],
    [0.2, 0.1, 1],
    [0.4, 0.62, 1.35],
    [0.56, 0.24, 1],
    [0.76, 0.08, 1],
    [1, 0.3, 1],
  ],
  // Little floats outside of the rings and in the gap between them.
  saturn: [
    [0, 0.2, 1.2],
    [0.27, 0.14, 1],
    [0.38, 1, 0.8],
    [0.56, 1, 1.15],
    [0.62, 0.16, 1],
    [0.7, 0.16, 1],
    [0.77, 1, 1.3],
    [0.95, 1, 1],
    [1, 0.5, 1],
  ],
  hole: [
    [0, 0.4, 1],
    [0.24, 0.9, 1.6],
    [0.45, 0.24, 1],
    [0.7, 1, 0.75],
    [1, 0.36, 1],
  ],
  edge: [
    [0, 0.34, 1],
    [0.18, 0.74, 1.7],
    [0.4, 0.12, 1],
    [0.66, 0.6, 1.2],
    [0.84, 0.08, 1],
    [1, 0.2, 1],
  ],
}
/** Share of the rocks that exist at one point of the route, and their size. */
export function drift(flow: number) {
  const { stage, offset } = locate(flow)
  const points = drifts[stage.id]
  if (!points) return { density: 0.34, size: 1 }
  const progress = offset / stage.length
  const i = Math.max(
    1,
    points.findIndex(([at]) => at >= progress),
  )
  const [a, density, size] = points[i - 1],
    [b, nextDensity, nextSize] = points[i]
  const t = clamp((progress - a) / (b - a))
  return { density: mix(density, nextDensity, t), size: mix(size, nextSize, t) }
}
// Moonlets worth looking at. Station in the waterway, then position and radius in metres.
const moonlets: [StageId, number, number, number, number][] = [
  ['galaxy', 1290, -168, -34, 74],
  ['saturn', 420, 236, 31, 118],
  ['saturn', 1610, -141, -58, 61],
  ['saturn', 2790, 197, 12, 92],
  ['hole', 640, -214, 22, 109],
  ['hole', 1730, 133, -47, 58],
  ['edge', 730, 252, -19, 131],
  ['edge', 2420, -186, 41, 83],
]

const reach = 760,
  total = 190,
  shapes = 4
const hash = (a: number, b: number, c: number) => {
  let h = (Math.imul(a + 11, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b) ^ Math.imul(c + 3, 0xc2b2ae35)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/** Rocks beside and below the route, never on it. They have no collisions. Their
 * parallax against the distant scenery shows the speed and the height of the flight. */
export class AsteroidField {
  readonly root = new T.Group()
  private moons: { mesh: T.Mesh; stage: StageId; at: number; radius: number }[] = []
  private near: T.InstancedMesh[] = []
  private far: T.InstancedMesh[] = []
  private matrix = new T.Matrix4()
  private position = new T.Vector3()
  private size = new T.Vector3()
  private turn = new T.Quaternion()
  private axis = new T.Vector3()
  private tint = new T.Color()
  constructor() {
    for (let i = 0; i < shapes; i++)
      for (const [list, detail, count] of [
        [this.near, 15, 40],
        [this.far, 5, total],
      ] as const) {
        const mesh = new T.InstancedMesh(asteroid(40 + i, detail), breccia, count)
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.setColorAt(0, this.tint)
        mesh.frustumCulled = false
        mesh.count = 0
        list.push(mesh)
        this.root.add(mesh)
      }
    const shapeOf = [asteroid(61, 26), asteroid(62, 26)]
    const pale = new T.Color(0.62, 0.59, 0.56)
    for (const geometry of shapeOf) {
      const shade = geometry.getAttribute('color')
      for (let i = 0; i < shade.count * 3; i++) shade.array[i] *= pale.toArray()[i % 3]
    }
    for (const [i, [stage, at, x, y, radius]] of moonlets.entries()) {
      const mesh = new T.Mesh(shapeOf[i % 2], breccia)
      mesh.position.set(x, y, 0)
      mesh.rotation.set(i * 1.7, i * 2.3, 0)
      this.moons.push({ mesh, stage, at, radius })
      this.root.add(mesh)
    }
    this.root.visible = false
  }
  get meshes() {
    return [...this.near, ...this.far]
  }
  update(run: Race, camera: T.PerspectiveCamera, height: number, low: boolean, sea: WakeField) {
    const { gap } = sea
    this.root.visible = gap.x < reach && gap.y > -9
    if (!this.root.visible) return
    const { stage, next, blend } = run.place
    const from = belts[stage.id] ?? belts[next.id] ?? belts.edge!
    const to = belts[next.id] ?? from
    shine.value
      .copy(from.shine)
      .lerp(to.shine, blend)
      .multiplyScalar(1 - 0.85 * nightfall(run.place))
    shineAxis.value.copy(from.from).lerp(to.from, blend).normalize()
    for (const mesh of this.meshes) mesh.count = 0
    const focal = height * 0.5 * camera.projectionMatrix.elements[5]
    for (let i = 0; i < total; i++) {
      const travel = run.flow + hash(i, 0, 1) * reach
      const lap = Math.floor(travel / reach)
      const z = travel - lap * reach - reach + 25
      // Every rock belongs to its own place, so none appears or vanishes in view.
      const { density, size } = drift(Math.max(0, run.flow - z))
      if (hash(i, lap, 2) > density * (low ? 0.5 : 1)) continue
      const h = (k: number) => hash(i, lap, k)
      const side = h(3) < 0.5 ? -1 : 1
      let radius, x, y
      if (i < 12) {
        // A few mountains far to either side.
        radius = (8 + 21 * h(4) ** 2) * size
        x = side * (62 + radius + 120 * h(5))
        y = -52 + 92 * h(6)
      } else if (i < 62) {
        radius = (0.7 + 3.9 * h(4) ** 3) * size
        x = side * (29 + radius + 62 * h(5))
        y = -24 + 45 * h(6)
      } else {
        radius = 0.12 + 1.9 * h(4) ** 4
        x = run.boat.x * 0.3 + (h(5) - 0.5) * 96
        y = -3.2 - radius * 1.6 - 25 * h(6) ** 1.6
      }
      if (-z - radius < gap.x || -z + radius > gap.y) continue
      const grow = clamp((reach - 25 + z) / 150)
      const distance = Math.max(4, camera.position.z - z)
      const pixels = (radius * focal) / distance
      if (pixels * grow < 0.7) continue
      this.axis.set(h(7) - 0.5, h(8) - 0.5, h(9) - 0.5).normalize()
      this.turn.setFromAxisAngle(
        this.axis,
        h(10) * 6.28 + (run.elapsed * (0.08 + 0.5 * h(11))) / Math.max(0.6, radius),
      )
      this.position.set(x, y, z)
      this.matrix.compose(this.position, this.turn, this.size.setScalar(radius * grow))
      const near = this.near[i % shapes],
        far = this.far[i % shapes]
      const mesh = !low && pixels > 26 && near.count < near.instanceMatrix.count ? near : far
      this.tint
        .copy(from.rock)
        .lerp(to.rock, blend)
        .multiplyScalar(0.62 + 0.6 * h(12))
      mesh.setColorAt(mesh.count, this.tint)
      mesh.setMatrixAt(mesh.count++, this.matrix)
    }
    for (const { mesh, stage: home, at, radius } of this.moons) {
      const distance =
        stage.id === home
          ? at - run.place.offset
          : next.id === home
            ? stage.length - run.place.offset + at
            : Infinity
      mesh.visible = distance < 2500 && distance > -radius - 40
      mesh.position.z = -distance
      mesh.scale.setScalar(radius * clamp((2500 - distance) / 600))
      mesh.rotation.y += 0.00035
    }
    for (const mesh of this.meshes) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = mesh.count > 0
    }
  }
}
