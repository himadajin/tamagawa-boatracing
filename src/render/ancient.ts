import * as T from 'three'
import { flank, SHOAL, swimming } from './sounding'
import { lengthOf } from '../game/stages'
import { randomStream } from '../game/math'
import { Model, PI, TAU, group, type Vec } from './geometry'
import { palm } from './botany'
import { escarpment } from './escarpment'
import { thermals } from './glider'
import { Grove, mineral, pick } from './site'
import { limestone, outcrop, sprayLine, talus } from './rock'
import { Drift, turbulence } from './drift'
import type { Region } from './region'

const hide = 0x555645,
  back = 0x383f37,
  belly = 0x9a9576
const { cos, sin } = Math
const sides = [-1, 1]
const skin = new T.MeshStandardMaterial({
  roughness: 0.367,
  metalness: 0.017,
  side: T.DoubleSide,
  vertexColors: true,
})
skin.onBeforeCompile = (s) => {
  s.uniforms.scaleGrit = { value: turbulence() }
  s.vertexShader =
    'varying vec3 pointOnBody;\n' +
    s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npointOnBody=position;')
  s.fragmentShader =
    'varying vec3 pointOnBody;uniform sampler2D scaleGrit;\n' +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
 vec2 localBody=pointOnBody.zy+vec2(.37,-.46)*pointOnBody.x;
 float pigment=texture2D(scaleGrit,localBody*.023).r;
 float scales=texture2D(scaleGrit,localBody*.27).r;
 float marks=texture2D(scaleGrit,localBody*.059).r;
 float variation=smoothstep(.4,.81,pigment*.49+marks*.29+scales*.22);
 diffuseColor.rgb*=.71+.41*scales+.44*variation;
 diffuseColor.rgb+=vec3(.086,.076,.051)*smoothstep(.61,.81,variation);
 `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
 normal=normalize(normal+.218*vec3(dFdx(scales),dFdy(scales),0.));`,
      )
}
function coat(model: Model, parent: T.Group) {
  const mesh: T.Mesh = model.mesh(parent)!
  mesh.material = skin
  mesh.layers.enable(4)
}

// The neck lies close to the surface, extending forward of a deep, streamlined
// rib cage. The animal does not hold its neck vertically like a swan.
function elasmosaur(region: Region, at: number, s: number) {
  const pod = group(region.root, [s * 23.62, -0.419, -at], [0, s * 0.94, 0])
  const m = new Model()
  const sections = [
    [-2.104, 0.261, 0.278, 0.049],
    [-1.716, 0.633, 0.571, 0.008],
    [-1.14, 0.867, 0.703, -0.011],
    [-0.12, 1.029, 0.846, -0.006],
    [0.93, 0.897, 0.76, -0.06],
    [1.71, 0.631, 0.527, -0.065],
    [2.29, 0.37, 0.34, 0.011],
    [2.94, 0.217, 0.226, 0.049],
    [3.646, 0.119, 0.112, 0.035],
    [4.21, 0.013, 0.021, 0.009],
  ]
  function point(u: number, a: number): Vec {
    const k = u * (sections.length - 1),
      idx = Math.min(Math.floor(k), sections.length - 2)
    const q = (j: number) => sections[idx][j] + (sections[idx + 1][j] - sections[idx][j]) * (k - idx)
    return [q(1) * sin(a), q(3) + q(2) * cos(a), q(0)]
  }
  m.surface(hide, 36, 27, (u, v) => point(u, (v - 0.5) * 4.064))
  m.surface(belly, 36, 15, (u, v) => point(u, 2.032 + v * (TAU - 4.064)))
  for (let j = 0; j < 23; j++) {
    const a = (j + 0.61) / 26
    const p = point(a, 0.154 * sin(j * 2.18))
    m.orb(back, p, [0.18 * sin(PI * a), 0.046, 0.087], undefined, 7)
  }
  coat(m, pod)
  const neck = group(pod, [0, 0.028, -1.957])
  const n = new Model()
  const curve = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0.1),
    new T.Vector3(0.021, 0.096, -1.03),
    new T.Vector3(-0.231, 0.32, -2.74),
    new T.Vector3(-0.206, 0.78, -4.08),
    new T.Vector3(0.342, 1.469, -5.218),
    new T.Vector3(0.718, 1.567, -5.773),
  ])
  function longNeck(u: number, a: number): Vec {
    const p = curve.getPoint(u),
      t = curve.getTangent(u)
    const width = 0.135 + 0.164 * (1 - u) ** 1.51 + 0.006 * sin(119 * u)
    const radial = new T.Vector3(0, 1, 0).cross(t).normalize()
    const dorsal = t.clone().cross(radial)
    p.addScaledVector(dorsal, 1.044 * width * cos(a)).addScaledVector(radial, width * sin(a))
    return [p.x, p.y, p.z]
  }
  n.surface(hide, 85, 19, (u, v) => longNeck(u, (v - 0.5) * 4.53))
  n.surface(belly, 73, 8, (u, v) => longNeck(u, 2.265 + v * (TAU - 4.53)))
  coat(n, neck)
  const head = group(neck, [0.73, 1.56, -5.826], [0.11, -0.573, 0])
  const skull = new Model()
  skull.orb(hide, [0, 0.011, -0.084], [0.19, 0.173, 0.288], undefined, 18)
  skull.orb(hide, [0, 0.028, -0.302], [0.138, 0.099, 0.251], [0.07, 0, 0], 16)
  skull.orb(0x3b2f26, [0, -0.055, -0.318], [0.119, 0.038, 0.213])
  skull.orb(belly, [0, -0.109, -0.264], [0.139, 0.047, 0.293], [0.091, 0, 0])
  for (const q of sides) {
    skull.orb(0x997e36, [q * 0.173, 0.062, -0.139], [0.032, 0.037, 0.041])
    skull.orb(0x101311, [q * 0.195, 0.058, -0.144], [0.016, 0.026, 0.021])
    skull.orb(back, [q * 0.079, 0.11, -0.364], [0.031, 0.012, 0.029])
    for (let j = 0; j < 13; j++) {
      const a = j / 13
      const x = q * (0.136 - 0.07 * a * a)
      const z = -0.207 - 0.314 * a
      skull.rod(0xc3b99c, [x, -0.039, z], [x * 0.968, -0.077 - 0.009 * cos(j), z - 0.014], 0.009, 0.0011, 5)
    }
  }
  coat(skull, head)
  for (const q of sides)
    for (const end of sides) {
      const pivot = group(pod, [q * 0.79, -0.147, end * 0.997])
      const wing = new Model()
      wing.surface(hide, 34, 14, (u, v) => {
        const edge = 0.082 * (1 - u) + 0.318 * sin(PI * u ** 0.86) ** 0.72
        return [
          q * (1.832 * u - 0.04),
          0.337 * u * u + edge * 0.271 * sin(TAU * v),
          0.231 * u + u * u * 0.512 + edge * cos(TAU * v),
        ]
      })
      coat(wing, pivot)
      region.motion.push((t) => {
        const stroke = 2.63 * t + end * 0.894 + at
        pivot.rotation.z = q * (-0.27 + 0.5 * sin(stroke))
        pivot.rotation.y = q * (0.115 + 0.162 * cos(stroke))
        pivot.rotation.x = 0.257 * cos(stroke)
      })
    }
  const bubbles = new Drift(randomStream(8564 + at))
  for (let j = 0; j < 6; j++)
    bubbles.puff(
      [0, 0.489, -0.69 + j * 0.576],
      [s * 0.33, 0.224, 0.72],
      [1.48, 0.33],
      1.15,
      2.36,
      0xc9d7cb,
      0.167,
      3,
    )
  bubbles.build(pod)
  region.motion.push((t, travel) => {
    const dist = at - travel
    pod.visible = dist > -21 && dist < 451
    if (!pod.visible) return
    const { x, z, rise, depth: dive } = swimming(at, t, dist)
    pod.position.y = -0.354 + 0.137 * sin(1.35 * t + at) - 1.88 * (1 - rise) - dive * 2.19
    pod.position.z = -at + z
    pod.position.x = x
    pod.rotation.z = 0.089 * cos(t * 1.28)
    pod.rotation.x = -0.023 + 0.067 * sin(t * 0.948 + at)
    neck.rotation.x = 0.081 * sin(t * 0.925 + at) - 0.216 * dive
    neck.rotation.y = 0.119 * s * sin(0.813 * t)
    head.rotation.y = -0.573 - 0.261 * sin(t * 0.976)
  })
}
export function* lostCoast(region: Region) {
  const end = lengthOf('ancient')
  const r = randomStream(564897),
    m = new Model(),
    green = new Model(),
    grove = new Grove(r),
    spray = new Drift(r)
  for (const [x, z, w, h, d] of [
    [124, -176, 82, 46, 132],
    [-112, -353, 78, 87, 171],
    [122, -516, 79, 117, 149],
    [-137, -742, 96, 142, 158],
    [118, -905, 74, 58, 124],
    [-109, -1097, 71, 74, 139],
    [141, -1262, 103, 168, 171],
    [-126, -1466, 84, 103, 147],
    [117, -1655, 76, 64, 138],
    [122, -1836, 79, 117, 149],
    [-157, -42 - end, 109, 81, 127],
    [-57, -181 - end, 67, 36, 69],
    [183, -285 - end, 168, 179, 245],
    [-384, -510 - end, 298, 227, 256],
    [46, -617 - end, 318, 137, 332],
  ]) {
    yield
    const s = Math.sign(x)
    outcrop(m, r, [x, -1.8, z], [w, h, d], pick(r, limestone), 0.52, 0.26, true)
    yield
    for (let j = 0; j < 11; j++) {
      const a = (TAU * j) / 11
      const width = w * (0.137 + 0.217 * r())
      const side = x + w * cos(a) * 0.51
      const depth = z + d * sin(a) * 0.63
      const crown = h * (0.36 + r() * 0.39)
      outcrop(m, r, [side, -0.41, depth], [width, crown, width * 1.26], pick(r, limestone), 0.37, 0.23)
    }
    if (z < -140 - end) continue
    yield
    const bx = x - s * w * 1.035
    for (let j = 0; j < 27; j++) {
      const f = r() - 0.5,
        px = s * Math.max(23, Math.abs(bx) + (-5.9 + 15 * r() + f * f * w)),
        pz = z + f * d * 1.21
      const height = 7 + r() * 19
      grove.tree(px, -0.191, pz, height, false, pick(r, [0x3c4f35, 0x434d2e, 0x687441, 0x526036]))
      if (j % 3 === 0) palm(green, r, px - 3 * s, -0.24, pz, 5 + r() * 6, true, true)
    }

    yield
    talus(m, r, bx, z, 21, d * 1.911, limestone, 85, 4.7)
    for (let j = 0; j < 18; j++) {
      const v = j / 18,
        a = v * TAU
      const px = x + 0.412 * w * cos(a),
        pz = z + 0.39 * d * sin(a)
      grove.tree(px, 0.461 * h, pz, 12.14 + r() * 31, false, pick(r, [0x334324, 0x424a26, 0x4b5834]))
    }
    yield
    const forest = 0x444a35
    outcrop(m, r, [x - s * w * 0.064, h * 0.667, z], [w * 0.346, h * 0.286, d * 0.362], forest, 0.85, 0.17)
    sprayLine(spray, r, bx - s * 5, z, d * 1.86, 2.7, 17)
  }

  yield
  mineral(m, region.root)
  green.mesh(region.root)
  yield
  grove.build(region.root)
  spray.build(region.root)

  for (const [i, at] of SHOAL.entries()) {
    yield
    elasmosaur(region, at, flank(i))
  }
  yield
  yield* escarpment(group(region.root, [0, 0, 660 - end]))
  yield
  thermals(region)
}
