import { randomStream } from '../game/math'
import { Model, PI, TAU, group } from './geometry'
import { finishModel } from './materials'
import type { Region } from './region'

const { cos, sin } = Math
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
