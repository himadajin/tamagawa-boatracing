import * as T from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { randomStream } from '../game/math'
import { lengthOf } from '../game/stages'
import { Drift, turbulence } from './drift'
import { Model, TAU, surveySurface, type Vec } from './geometry'
import { type Region } from './region'
import { outcrop, talus } from './rock'
import { foliageTime, mineral, pick } from './site'

const obsidian = [0x352f2e, 0x393838, 0x514645, 0x474344, 0x474342, 0x514e50]
const { sin, cos } = Math
const scoria = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
scoria.onBeforeCompile = (s) => {
  s.uniforms.pits = { value: turbulence() }
  s.uniforms.clock = foliageTime
  s.vertexShader =
    'varying vec3 localPoint;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 localPoint=position;`,
    )
  s.fragmentShader =
    `
 uniform float clock;
 varying vec3 localPoint;
 uniform sampler2D pits;
 ` +
    s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
 vec2 uv=localPoint.zy+localPoint.x*vec2(.26,.49);
 float porosity=texture2D(pits,uv*.068).r;
 float stain=texture2D(pits,uv*.018+porosity*.012).r;
 float pebble=texture2D(pits,uv*.39).r;
 float strata=texture2D(pits,uv*vec2(.0062,.139)+.0046*porosity).r;
 outgoingLight*=.13+porosity*.81+stain*.54+pebble*.46;
 float radiance=exp(-.49*max(.0,localPoint.y))*(.32+.4*porosity+.364*stain+.117*sin(clock*2.36+localPoint.z));
 outgoingLight+=vec3(.149,.018,.0027)*radiance*(strata+pebble);
 #include <opaque_fragment>`,
    )
}
const flow = new T.ShaderMaterial({
  fog: true,
  side: T.DoubleSide,
  uniforms: {
    ...T.UniformsUtils.merge([T.UniformsLib.fog]),
    pits: { value: turbulence() },
    clock: foliageTime,
  },
  vertexShader: `
 #include <fog_pars_vertex>
 varying vec3 parcel;
 void main(){
  vec4 mvPosition=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*mvPosition;
  parcel=position;
  #include <fog_vertex>
 }`,
  fragmentShader: `
 #include <fog_pars_fragment>
 varying vec3 parcel;
 uniform sampler2D pits;
 uniform float clock;
 void main(){
   vec2 uv=vec2(parcel.x*.83+parcel.z,parcel.y+clock*1.71)*vec2(.031,.0047);
   float skin=texture2D(pits,uv).r;
   float seam=texture2D(pits,uv*vec2(5.1,8.7)+.006*skin).r;
   float melt=clamp(.06+.84*skin+.49*seam,.0,1.12);
   gl_FragColor=vec4(vec3(1.61,.232,.026)*melt*melt+vec3(1.,.47,.037)*pow(melt,7.),1.);
   #include <fog_fragment>
   #include <colorspace_fragment>
 }`,
})
function hot(model: Model, g: T.Group) {
  const mesh = model.mesh(g) as T.Mesh | undefined
  if (mesh) mesh.material = flow
}
export function* lavaBanks(parent: T.Group, index: number) {
  const r = randomStream(index + 181)
  const drift = new Drift(r),
    clinker = new Model(),
    rills = new Model()
  for (const sign of [-1, 1]) {
    const width = 25 + 3 * sin(index * 0.86 + sign)
    for (let j = 0; j < 10; j++) {
      const depth = 4.91 + 5.17 * r()
      const base = sign * (width + 7.2 * r())
      const h = 2.5 + 17 * r() ** 2
      const z = (j - 4.5) * 6.55
      outcrop(
        clinker,
        r,
        [base, -1.4, z],
        [depth, h, 5 + 4.28 * r()],
        pick(r, obsidian),
        0.24 + 0.58 * r(),
        0.31,
      )
      talus(clinker, r, base - sign * depth, z, 5.7, 9.4, obsidian, 14, 2)
    }

    yield
    if (r() > 0.43) {
      const z = 23 * (r() - 0.5)
      const h = 5.7 + 13.41 * r()
      const w = 0.66 + 1.23 * r()
      const source = width - 2.7
      clinker.surface(0x3d3634, 19, 27, (u, v) => {
        const b = (u - 0.5) * 16.46
        const rock = source - 4.47 * Math.sqrt(v) - 1.45 * v - 1.43 * v ** 4
        const lip = 1.46 * Math.sin(11 * u + 3 * v) + 0.497 * Math.sin(17.1 * v + 53 * u)
        const face = 0.597 + lip * 0.63 + Math.pow(b * 0.296, 2)
        return [sign * (rock + face), h * (1 - v ** 1.76) - 0.61, z + b]
      })
      outcrop(clinker, r, [sign * (source + 6), -1, z], [8.27, h + 2.1, 7.2], 0x393738, 0.36, 0.116)
      for (let j = 0; j < 7; j++) {
        const at = z + (j - 3) * w * 0.49 + r() * 0.66
        const sw = 0.17 + w * r() * 0.81
        const lip = 0.1 + 0.14 * r()
        rills.surface(0xff8031, 3, 28, (u, v) => {
          const rock = source - 4.47 * Math.sqrt(v) - 1.45 * v - 1.43 * v ** 4
          const y = h * (1 - v ** 1.76) - 0.75
          return [
            sign * (rock + lip + 0.36 * sin(v * 19 + at)),
            y,
            at + sw * (u - 0.5) + 0.22 * sin(v * 11 + at),
          ]
        })
      }
      drift.puff([(source - 7) * sign, 0.52, z], [4, 12, 3], [6, 7.9], 4.36, 2.17, 0x887c70, 0.398, 9)
      drift.puff([(source - 6) * sign, 0.3, z], [2, 4, 1.6], [4, 5.4], 2.57, 2.16, 0xe56523, 0.437, 7)
    }
    const z = -30 + r() * 60
    drift.puff(
      [(width - 9) * sign, 0.24, z],
      [7.4, r() * 4.7 + 1.4, -2.17],
      [7.3, 2.9],
      4,
      2.51,
      0x6e6059,
      0.366,
      5,
    )
  }

  yield
  const shore = clinker.mesh(parent) as T.Mesh
  shore.material = scoria
  shore.layers.enable(3)
  hot(rills, parent)
  drift.build(parent)
}

// Eroded cone with a breached summit. Channels run down the actual flank.
function* crater(
  r: () => number,
  rocks: Model,
  rills: Model,
  drift: Drift,
  [x, height, z]: Vec,
  /** Bearing of the channels, facing the arriving boat. */
  breach: number,
) {
  const erosion = new ImprovedNoise()
  function flank(a: number, t: number): Vec {
    const radius = 31 + 377 * Math.pow(t, 1.27)
    const fold = sin(9 * a + 11 * t) * 0.032 + sin(32 * a - 1.6 * t) * 0.028 + cos(55 * a + t * 3.4) * 0.023
    const y = height * (1 - t) ** 1.413 * (0.976 + fold + 0.048 * sin(5 * a + 0.72 * t))
    const dx = radius * cos(a),
      dz = radius * sin(a)
    const ravine =
      erosion.noise(dx * 0.032, dz * 0.032, 4.76) * 9.07 +
      erosion.noise(dx * 0.11, dz * 0.11, 6.1) * 4.61 +
      erosion.noise(dx * 0.27, dz * 0.27, 3.54) * 1.76
    return [x + dx, y + ravine - 1.8, z + dz]
  }
  const cone = yield* surveySurface(205, 83, (u, v) => flank(u * TAU, v))
  yield
  rocks.add(cone, 0x473e3a, [0, 0, 0])

  yield
  for (let j = 0; j < 22; j++) {
    if (j % 8 === 0) yield
    const angle = breach + r() * 1.15,
      width = 0.27 + r() ** 2 * 2.1,
      run = 0.19 + r() * 0.72
    rills.surface(0xd87e49, 1, 64, (u, v) => {
      const a =
        angle +
        0.048 * sin(v * 7.1 + angle * 29) +
        0.011 * sin(v * 27 + angle * 14) +
        0.006 * sin(v * 86 + angle)
      const p = flank(a, run * v)
      p[0] += (u - 0.5) * width
      p[1] += 0.27
      return p
    })
  }
  for (let i = 0; i < 23; i++) {
    const y = height - 9 + r() * 12
    drift.puff(
      [x - 18 + r() * 36, y, z + 6 + r() * 25],
      [169, +165 + r() * 98, 47],
      [49 + r() * 36, 57 + r() * 42],
      16.3,
      3.12,
      0x343339,
      0.58,
      4,
    )
    drift.puff(
      [x - 18 + r() * 36, y - 6, z + 19],
      [6, 33 + r() * 11, 11],
      [37, 32],
      6.6,
      1.83,
      0xf47534,
      0.35,
      2,
    )
  }
}
export function* fissure(region: Region) {
  const r = randomStream(48612)
  const drift = new Drift(r),
    rocks = new Model(),
    rills = new Model()
  const end = lengthOf('lava')
  // One volcano to pass, the other closes the view at the end of the river.
  yield* crater(r, rocks, rills, drift, [436, 171, -807], 1.92)
  yield* crater(r, rocks, rills, drift, [-78, 147, -446 - end], 1.056)

  yield
  for (const side of [-1, 1])
    for (let j = 0; j < (end + 270) / 58; j++) {
      if (j % 7 === 0) yield
      const h = 25 + r() ** 2 * 64
      const w = 34 + r() * 57
      const at = -j * 58 - 91 * r()
      outcrop(
        rocks,
        r,
        [side * (56 + w), -7, at],
        [w, h, 52 + r() * 67],
        pick(r, obsidian),
        0.23 + r() * 0.71,
        0.21,
      )
      if (r() < 0.64)
        drift.puff([side * 47, 0.8, at], [28, h * 0.83, 13], [24, 21], 11.54, 2.41, 0x786455, 0.364, 7)
    }

  yield
  mineral(rocks, region.root)
  hot(rills, region.root)
  drift.build(region.root)
}
