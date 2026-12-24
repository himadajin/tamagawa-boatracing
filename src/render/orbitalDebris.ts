import * as T from 'three'
import { randomStream } from '../game/math'
import { Model, PI, TAU, group, type Vec } from './geometry'
import { turbulence } from './drift'
import { finishModel } from './materials'
import type { Region } from './region'
import { pick } from './site'

const { cos, sin } = Math
const dust = [0x6a6258, 0x4b4841, 0x534d49, 0x433f3a, 0x76695d, 0x655d55]
const frost = [0xd4cdbd, 0xaba397, 0xf2eadd, 0x837f76, 0x9b9282]
export const breccia = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
breccia.onBeforeCompile = (s) => {
  s.uniforms.regolith = { value: turbulence() }
  s.vertexShader =
    'varying vec3 localRock,rockNormal;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 localRock=position;
 rockNormal=normal;`,
    )
  s.fragmentShader =
    `
 uniform sampler2D regolith;
 varying vec3 localRock,rockNormal;
 ` +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
   #include <color_fragment>
   vec2 p=localRock.xy+vec2(.53,-.43)*localRock.z;
   float f=texture2D(regolith,p*.011).r;
   float m=texture2D(regolith,p*.038).r;
   float r=texture2D(regolith,p*.181).r;
   float gaps=1.-smoothstep(.004,.041,abs(f-.41+.12*r));
   diffuseColor.rgb*=clamp(.16+.45*f+.67*m+.54*r-.3*gaps,.21,1.39);
 `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
   outgoingLight+=diffuseColor.rgb*(.073+.113*abs(rockNormal.y));
   #include <opaque_fragment>
 `,
      )
}
export function meteoroid(m: Model, variant: number, icy = false) {
  const random = randomStream(1942 + variant)
  const colors = icy ? frost : dust
  const phase = random() * TAU
  const scars = Array.from({ length: 17 }, () => {
    const a = random() * TAU,
      b = (random() - 0.5) * PI
    return { x: cos(a) * cos(b), y: sin(b), z: sin(a) * cos(b), width: 0.003 + random() ** 3 * 0.097 }
  })
  const point = (u: number, v: number): Vec => {
    const a = u * TAU,
      b = (v - 0.5) * PI
    const x = cos(a) * cos(b),
      y = sin(b),
      z = sin(a) * cos(b)
    let r =
      1.45 +
      0.13 * cos(y * 7 + x * 4 + phase) +
      0.172 * sin(z * 8 - y * 7 + phase) +
      0.054 * cos(x * 16 - y * 27 + phase) +
      0.084 * sin(y * 34 + z * 19)
    for (const crater of scars) {
      const h = (1 - x * crater.x - y * crater.y - z * crater.z) / crater.width
      if (h > 1.7) continue
      r += Math.sqrt(crater.width) * (0.213 * Math.exp(-((h - 1) ** 2) * 22) - 0.91 * Math.max(0, 1 - h))
    }
    return [r * x + 0.32 * y * sin(phase), y * r * (0.952 + 0.273 * cos(phase)) + 0.376, z * r - 0.173 * x]
  }
  m.surface(pick(random, colors), 42, 23, point)
  for (let j = 0; j < 76; j++) {
    const u = random(),
      v = 0.09 + random() * 0.83
    const a = 0.027 + random() ** 4 * 0.171
    m.rock(pick(random, colors), point(u, v), [a, 0.61 * a, a * 0.85], [v, PI * u, phase])
  }
}

function reflector(model: Model, x: number, y: number, z: number, r: number) {
  model.surface(0xd6d7c7, 24, 5, (u, v) => {
    const a = u * TAU
    return [x + r * cos(a) * v, y + r * sin(a) * v, z + 0.34 * v * v]
  })
  model.torus(0x484546, [x, y, z + 0.34], r, 0.027)
  for (let j = 0; j < 3; j++) {
    const a = (TAU * j) / 3
    model.rod(0x575751, [x + r * cos(a), y + r * sin(a), z + 0.337], [x, y, z + 0.87], 0.017)
  }
  model.cylinder(0xd4b07b, [x, y, z + 0.87], 0.089, 0.126, 0.225, [PI / 2, 0, 0])
}
// Independent communications bus, with a 21.5 m deployed span (WINDS class).
// The forward reflectors, radiators, thrusters and cell strings are separate
// solid parts. A modest drift gives a near parallax cue against the Moon.
export function geostationary(region: Region) {
  const root = group(region.root, [39, 17.6, -281], [0.126, -0.448, -0.412])
  const m = new Model(),
    gold = new Model(),
    panels = new Model(),
    foil = new Model()
  const r = randomStream(2601)
  m.round(0x43433c, [0, 0, 0], [2.58, 3.27, 2.78], 0.07)
  m.box(0xb2b7b5, [0, 1.64, 0], [2.77, 0.131, 2.87])
  m.cylinder(0x3f4346, [0, -1.92, 0], 0.471, 0.713, 0.843)
  m.torus(0x858983, [0, -2.34, 0], 0.713, 0.043, [PI / 2, 0, 0])
  for (let i = 0; i < 9; i++) {
    const x = ((i % 3) - 1) * 0.831,
      y = (Math.floor(i / 3) - 1) * 1.04
    const folds = Array.from({ length: 130 }, () => r())
    gold.surface(i % 2 ? 0xa57c3b : 0xb08a48, 9, 12, (u, v) => [
      x + (u - 0.5) * 0.811,
      y + (v - 0.5) * 1.011,
      1.417 + folds[Math.round(u * 9) + Math.round(v * 12) * 10] * 0.12,
    ])
  }
  for (const s of [-1, 1]) {
    m.rod(0xb0a689, [s * 1.17, 0.1, 0], [s * 2.37, 0.1, 0], 0.13, 0.073)
    for (let k = 0; k < 3; k++) {
      const x = s * (3.621 + 2.847 * k)
      m.box(0x7b807f, [x, 0.081, 0], [2.837, 2.42, 0.084])
      panels.box(0x171d26, [x, 0.081, 0.051], [2.741, 2.354, 0.067])
      for (let i = 0; i < 7; i++)
        for (let j = 0; j < 12; j++) {
          panels.box(
            (i + j) % 3 === 0 ? 0x414f5b : 0x2d394a,
            [x + (i - 3) * 0.389, 0.081 + (j - 5.5) * 0.193, 0.088],
            [0.37, 0.176, 0.022],
          )
        }
      m.box(0xb6b8ae, [x, 0.081, 0.101], [0.018, 2.361, 0.019])
      for (const t of [-1, 1]) m.box(0x737466, [x, 0.081 + t * 1.19, 0.042], [2.79, 0.026, 0.074])
    }
    for (let j = 0; j < 6; j++) foil.box(0xd3c8a6, [1.332 * s, 1.28 - 0.342 * j, 0.17], [0.037, 0.291, 2.15])
    m.rod(0xb4ae9d, [1.22 * s, -1.54, 1.04], [1.49 * s, -2.01, 1.35], 0.084, 0.142)
    m.rod(0xab9c81, [s * 0.84, 1.52, 0.1], [s * 2.17, 2.71, 0.64], 0.057)
    m.rod(0xe7e1cd, [s * 0.64, 1.56, -0.4], [s * 0.64, 3.33, -0.4], 0.034, 0.019)
    reflector(foil, s * 0.73, 1.4, 1.945, 0.86)
  }
  reflector(foil, 0.132, -0.69, 1.56, 1.026)
  finishModel(m, root, 'alloy')
  finishModel(gold, root, 'steel')
  finishModel(panels, root, 'visor')
  finishModel(foil, root, 'enamel')
  region.motion.push((time, advance) => {
    root.visible = advance < 302
    root.rotation.set(
      0.126 + 0.021 * sin(0.19 * time),
      0.583 + 0.244 * cos(0.12 * time),
      -0.452 + 0.13 * sin(0.163 * time),
    )
  })
}

// Fragments of water ice and regolith, the nearest ones outside the playable
// width. Depths are local to this passage, unrelated to the rings' radius.
export function* debris(region: Region) {
  const r = randomStream(3289)
  const fine = new Model()
  for (let i = 0; i < 59; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (32 + r() * 140)
    const z = -r() * 939
    const y = 6 + r() ** 3 * 41
    const count = 5 + Math.floor(r() * 12)
    for (let j = 0; j < count; j++) {
      const a = 0.042 + r() ** 3 * 1.16
      fine.rock(
        pick(r, frost),
        [x + (r() - 0.5) * 17, y + r() * 3.4, z + (r() - 0.5) * 25],
        [a, a * 0.651, a * 0.83],
        [r(), r() * PI, r() * TAU],
      )
    }
  }

  yield
  const tail = fine.mesh(region.root) as T.Mesh
  tail.material = breccia
  for (let j = 0; j < 7; j++) {
    yield
    const m = new Model()
    meteoroid(m, 33 + 15 * j, true)
    const piece = m.mesh(region.root) as T.Mesh
    piece.material = breccia
    piece.position.set((j % 2 ? -1 : 1) * (28 + r() * 12), 8.57 + r() * 11.3, -141 - j * 106)
    piece.scale.setScalar(0.64 + 1.24 * r())
    const rate = 0.12 * r() + 0.06
    region.motion.push((time, advance) => {
      piece.visible = piece.position.z + advance < 18
      piece.rotation.set(0.031 * time + j, rate * time + j * 12.9, rate * time * 0.533)
    })
  }
}
