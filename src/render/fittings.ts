import * as T from 'three'
import type { GearId } from '../game/gear'
import { mix } from '../game/math'
import { finishModel } from './materials'
import { Model, PI, TAU, sign, surface } from './geometry'

const steel = 0x8f9698,
  dark = 0x1c2226,
  brass = 0xb48a43,
  crimson = 0x9b1d2a,
  ivory = 0xf0ede4

/** Two banners on the stern quarters. They stand at an angle, so that the chase camera sees the cloth. */
function banners(root: T.Group) {
  const metal = new Model(),
    cloth = new Model()
  for (const side of [-1, 1]) {
    const foot = [side * 0.505, 0.27, 0.985] as const
    metal.rod(steel, [...foot], [foot[0], 1.36, foot[2]], 0.011, 0.007, 10)
    metal.rod(steel, [foot[0], 1.327, foot[2]], [foot[0] + side * 0.262, 1.327, foot[2] + 0.196], 0.006)
    metal.round(dark, [foot[0], 0.29, foot[2]], [0.06, 0.05, 0.06], 0.012)
    metal.orb(brass, [foot[0], 1.368, foot[2]], [0.017, 0.022, 0.017], undefined, 10)
    // The seams are straight bands. The folds deepen towards the free edge.
    const bands = [0, 0.1, 0.13, 0.87, 0.9, 1]
    const point = (u: number, v: number, lift = 0): [number, number, number] => {
      const fold = 0.021 * u * Math.sin(7.4 * v + 3.1 * u + side)
      return [
        foot[0] + side * (0.009 + 0.25 * u) - fold * 0.6 + lift * 0.6,
        mix(1.32, 0.633, v),
        foot[2] + 0.007 + 0.187 * u + side * fold * 0.8 + lift * 0.8,
      ]
    }
    for (let i = 0; i < 5; i++)
      cloth.surface(i % 2 ? ivory : crimson, 14, 9, (u, v) => point(u, mix(bands[i], bands[i + 1], v)))
    // The lettering follows the folds and reads correctly from both faces of the cloth.
    for (const face of [-1, 1]) {
      const mark = sign(root, '協賛', [0, 0, 0], [0.2, 0.2], [0, 0, 0], '#f0ede4')
      mark.name = 'banner'
      mark.scale.setScalar(1)
      mark.geometry = surface(14, 10, (u, v) => {
        const across = side * face < 0 ? 1 - u : u
        return point(mix(0.08, 0.92, across), mix(0.62, 0.3, v), 0.004 * face)
      })
    }
  }
  finishModel(metal, root, 'alloy')
  const mesh = finishModel(cloth, root, 'textile')
  if (mesh) {
    const material = (mesh.material as T.Material).clone()
    material.side = T.DoubleSide
    mesh.material = material
  }
}

/** A pair of air horns above the rails, fed by one bottle behind the driver. */
function horns(root: T.Group) {
  const metal = new Model()
  metal.cylinder(steel, [0, 0.45, 1.03], 0.052, 0.052, 0.62, [0, 0, PI / 2], 20)
  for (const x of [-0.2, 0.2]) metal.torus(dark, [x, 0.45, 1.03], 0.054, 0.007, [0, PI / 2, 0], TAU, 20)
  for (const side of [-1, 1]) {
    for (const [dy, length, bell] of [
      [0, 0.72, 0.118],
      [0.155, 0.53, 0.092],
    ]) {
      const x = side * (0.555 - dy * 0.3),
        y = 0.585 + dy
      metal.surface(brass, 28, 24, (u, v) => {
        const r = 0.016 + 0.012 * v + (bell - 0.028) * v ** 7
        return [x + r * Math.cos(u * TAU), y + r * Math.sin(u * TAU), 0.99 - length * v]
      })
      // Seen from the front, the inside of the bell is a dark throat.
      metal.surface(0x5d4522, 28, 8, (u, v) => {
        const r = bell * (1 - 0.86 * v)
        return [x - r * Math.cos(u * TAU), y + r * Math.sin(u * TAU), 0.99 - length + 0.11 * v ** 0.5]
      })
      metal.torus(brass, [x, y, 0.99 - length], bell, 0.006, undefined, TAU, 28)
      metal.cylinder(dark, [x, y, 1.007], 0.027, 0.027, 0.047, [PI / 2, 0, 0], 14)
    }
    metal.rod(steel, [side * 0.545, 0.29, 0.83], [side * 0.52, 0.74, 0.83], 0.012, 0.012, 8)
    metal.hose(
      dark,
      [
        [side * 0.31, 0.45, 1.03],
        [side * 0.42, 0.47, 1.07],
        [side * 0.54, 0.585, 1.03],
      ],
      0.011,
      10,
    )
  }
  finishModel(metal, root, 'alloy')
}

/** A forged plough in front of the bow. The number on the deck stays readable. */
function ram(root: T.Group) {
  const metal = new Model()
  for (const side of [-1, 1]) {
    const edge = (u: number, v: number, out = 0): [number, number, number] => {
      // From the point to the shoulders, leaning outwards at the top.
      const height = mix(0.31, 0.215, u)
      return [
        side * (0.012 + 0.535 * u ** 0.78 + (0.055 * v + 0.026 * Math.sin(v * PI)) * u + out),
        0.17 + 0.05 * u + height * v,
        -2.13 + 1.03 * u + 0.07 * (1 - v) * (1 - u),
      ]
    }
    metal.surface(steel, 26, 8, (u, v) => edge(u, side > 0 ? v : 1 - v, 0.014))
    metal.surface(dark, 26, 8, (u, v) => edge(u, side > 0 ? 1 - v : v))
    metal.surface(0xc6cbcb, 26, 2, (u, v) => {
      const p = edge(u, 1)
      return [p[0] + side * 0.014 * (side > 0 ? v : 1 - v), p[1] + 0.004, p[2]]
    })
    // Hazard stripes, then bolted ribs that carry the load into the rails.
    for (let i = 0; i < 4; i++)
      metal.surface(0xc79a2b, 3, 5, (u, v) => {
        const s = side > 0 ? v : 1 - v
        return edge(0.23 + i * 0.155 + 0.068 * u + 0.06 * s, 0.24 + 0.5 * s, 0.018)
      })
    for (const u of [0.42, 0.72, 0.96]) {
      const p = edge(u, 0.6)
      metal.rod(dark, p, [p[0] * 0.72, 0.31, p[2] + 0.2], 0.018, 0.014, 8)
      metal.rod(steel, edge(u, 0.88, 0.012), edge(u, 0.88, 0.026), 0.012, 0.012, 6)
      metal.rod(steel, edge(u, 0.12, 0.012), edge(u, 0.12, 0.026), 0.012, 0.012, 6)
    }
  }
  metal.rod(0xc6cbcb, [0, 0.165, -2.06], [0, 0.492, -2.142], 0.02, 0.016, 10)
  finishModel(metal, root, 'alloy')
}

/** Two compressors on outriggers. The hot rings face the chase camera. */
function turbo(root: T.Group) {
  const metal = new Model(),
    glow = new Model()
  for (const side of [-1, 1]) {
    const x = side * 0.755,
      y = 0.36
    metal.surface(steel, 30, 18, (u, v) => {
      const r = 0.082 + 0.042 * Math.sin(PI * Math.min(1, v * 1.25)) ** 0.7
      return [x + r * Math.cos(u * TAU), y + r * Math.sin(u * TAU), 1.27 - 0.66 * v]
    })
    metal.torus(dark, [x, y, 0.61], 0.085, 0.014, undefined, TAU, 28)
    metal.torus(crimson, [x, y, 0.9], 0.121, 0.009, undefined, TAU, 28)
    metal.cylinder(dark, [x, y, 0.63], 0.08, 0.08, 0.01, [PI / 2, 0, 0], 24)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU
      metal.box(
        0xb7bcbb,
        [x + 0.045 * Math.cos(a), y + 0.045 * Math.sin(a), 0.614],
        [0.062, 0.012, 0.012],
        [0.5, 0, a],
      )
    }
    metal.cylinder(0x110f0f, [x, y, 1.268], 0.08, 0.08, 0.008, [PI / 2, 0, 0], 24)
    glow.torus(0xff5a26, [x, y, 1.277], 0.069, 0.0085, undefined, TAU, 30)
    glow.torus(0xc92a12, [x, y, 1.275], 0.041, 0.006, undefined, TAU, 24)
    for (const z of [0.77, 1.08]) {
      metal.rod(dark, [side * 0.52, 0.27, z], [x - side * 0.09, y - 0.03, z], 0.018, 0.015, 8)
      metal.rod(steel, [side * 0.52, 0.2, z], [x - side * 0.07, y - 0.075, z], 0.011, 0.011, 8)
    }
    metal.hose(
      brass,
      [
        [x, y + 0.1, 0.98],
        [side * 0.66, 0.56, 1.06],
        [side * 0.42, 0.57, 1.2],
        [side * 0.17, 0.53, 1.3],
      ],
      0.024,
      18,
    )
  }
  finishModel(metal, root, 'alloy')
  glow.mesh(root, 'flat')
}

export const fittings: Record<GearId, (root: T.Group) => void> = { sponsor: banners, horn: horns, ram, turbo }
