import type { Group } from 'three'
import { Model, PI, TAU, group, panel, surface, sign, type Vec } from './geometry'
import type { Region } from './region'
import { cityHorizon } from './city'
import { masonry, mineral, quay } from './site'
import { randomStream, smooth } from '../game/math'
import { WIDEBODY, TRAFFIC_LEAD } from '../game/landmarks'
import { applyDecals, finishModel } from './materials'

const surfaces = 0xb1b8b7,
  alloy = 0x777e7f,
  white = 0xdedfd9,
  glass = 0x324349,
  tyre = 0x28292b,
  oxide = 0x984431
const sides = [-1, 1]

// The gear is attached to the wing box and the forward spar. The pivot
// groups remain deployed on parked aircraft, which share all three meshes.
function gear(parent: Group) {
  const { length, noseGear, wheelbase, track, bogie, tyreSpacing } = WIDEBODY
  const station = length * 0.5 - noseGear
  const fore = group(parent, [station, -1.86, 0])
  const nose = new Model()
  nose.rod(alloy, [0, 0, 0], [0, -3.632, 0], 0.128)
  nose.rod(surfaces, [-1.33, -0.62, 0], [0, -2.69, 0], 0.079)
  const legs = sides.map((s) => {
    const pivot = group(parent, [station - wheelbase, -1.376, s * track * 0.5])
    const main = new Model()
    main.rod(alloy, [0, 0, 0], [0, -3.989, 0], 0.191)
    main.rod(surfaces, [0, -2.38, 0], [0, -3.2, 0], 0.231)
    main.rod(alloy, [1.64, 0, 0], [0, -2.36, 0], 0.104)
    for (const side of sides) {
      const z = side * tyreSpacing * 0.5
      main.rod(alloy, [-bogie * 0.5, -3.989, z * 0.22], [bogie * 0.5, -3.989, z * 0.22], 0.17)
      for (const x of [-bogie * 0.5, bogie * 0.5]) {
        main.rod(tyre, [x, -3.989, z - 0.254], [x, -3.989, z + 0.254], 0.635, 0.635, 18)
        main.rod(surfaces, [x, -3.989, z + side * 0.254], [x, -3.989, z + side * 0.277], 0.267, 0.279, 12)
      }
    }
    nose.cylinder(tyre, [0, -3.632, s * 0.36], 0.508, 0.508, 0.406, [PI / 2, 0, 0], 14)
    finishModel(main, pivot, 'alloy')
    return pivot
  })
  finishModel(nose, fore, 'alloy')
  return (seconds: number) => {
    const lift = smooth((seconds - 2.37) / 5.83)
    fore.rotation.z = 1.62 * smooth((seconds - 1.863) / 5.61)
    for (let i = 0; i < 2; i++) legs[i].rotation.x = sides[i] * lift * 1.587
  }
}

// The local x axis is the aircraft centreline, nose forward. Envelope of a
// contemporary short-body widebody, 56.7 m overall and 60.1 m wingspan.
function* jet(root: Group) {
  const m = new Model(),
    windows = new Model(),
    hardware = new Model()
  const { length, width, span, height, fan, engineSpacing } = WIDEBODY,
    half = length * 0.5
  function skin(u: number, theta: number, dr = 0): Vec {
    const x = u * length - half
    const bow = Math.max(0, 1 - (half - x) / 6.49),
      tail = Math.max(0, 1 - (x + half) / 15.8)
    const r = Math.sqrt(Math.max(0, 1 - bow ** 2)) * (1 - 0.951 * tail ** 1.64) + dr
    return [
      x,
      Math.cos(theta) * 2.987 * r + 1.84 * tail ** 2 - 0.991 * bow ** 1.5,
      Math.sin(theta) * width * 0.5 * r,
    ]
  }
  for (const s of sides) {
    // Split the actual fuselage at the paint boundaries. A separate
    // millimetre-high overlay would fight the depth buffer at 450 m.
    const ring = [0, 1.731, 1.925, 1.96, 2.011, 2.31, PI]
    const bands = [white, 0x253c44, white, 0xa28657, white, 0x969999]
    const divisions = [13, 2, 1, 1, 3, 7]
    function boundary(i: number, u: number) {
      const t = Math.min(1, Math.max(0, (u - 0.047) / 0.901))
      return ring[i] + (i > 0 && i < 5 ? -0.89 * (1 - t) ** 6 + 0.194 * t ** 8 : 0)
    }
    for (let i = 0; i < bands.length; i++) {
      if (i === 0 || i === 3) yield
      m.surface(bands[i], 80, divisions[i], (u, v) => {
        const a = boundary(i, u)
        return skin(u, s * (a + (boundary(i + 1, u) - a) * v))
      })
    }
    yield
    // The livery follows the fuselage curvature and receives the same
    // sunlight as the enamel. The airline and its markings are fictional.
    const wordmark = panel(root, 'airline', [0, 0, 0], [1, 0.107], [0, 0, 0], (ctx, w, h) => {
      ctx.fillStyle = '#20353b'
      ctx.font = 'italic 800 ' + h + 'px Arial'
      ctx.textAlign = 'center'
      ctx.fillText('TAMAGAWA   AIR', w * 0.5, h * 0.861, w * 0.99)
    })
    wordmark.scale.setScalar(1)
    wordmark.geometry = surface(19, 6, (u, v) =>
      skin((half + 13.064 + s * 10.231 * (u - 0.5)) / length, s * (1.176 - 0.373 * v), 0.01),
    )
    for (let i = 0; i < 55; i++) {
      const x = -17.29 + i * 0.724
      if ([1, 2, 17, 18, 34, 35, 50, 51].includes(i)) continue
      const [, y, z] = skin((x + half) / length, 1.38 * s, 0.004)
      windows.orb(glass, [x, y, z], [0.147, 0.208, 0.056], undefined, 7)
    }
    for (const x of [-16.15, -4.63, 7.669, 19.22]) {
      m.surface(0x737f80, 2, 8, (u, v) =>
        skin((x + 1.19 * (u - 0.5) + half) / length, s * (1.143 + 0.748 * v), 0.004),
      )
      m.surface(white, 2, 8, (u, v) =>
        skin((x + 1.061 * (u - 0.5) + half) / length, s * (1.16 + 0.709 * v), 0.008),
      )
    }
    for (let j = 0; j < 3; j++) {
      windows.surface(0x202c32, 6, 5, (u, v) =>
        skin((51.22 + j * 0.977 + 0.949 * u + 0.43 * v) / length, s * (0.818 + v * 0.294 + j * 0.014), 0.009),
      )
    }
    yield
    const foil = (v: number, t: number): Vec => {
      const chord = 12.494 - 9.824 * v
      return [
        10.07 - 17.86 * v - 1.54 * v ** 5 - chord * (0.5 + 0.5 * Math.sin(t)),
        -1.37 + 3.64 * v ** 1.8 + 0.028 * chord * Math.sin(t) + 0.054 * chord * Math.cos(t),
        s * (1.944 + v * (span * 0.5 - 1.944)),
      ]
    }
    m.surface(0xb6b9b5, 26, 12, (u, v) => foil(u, v * TAU))
    hardware.surface(surfaces, 28, 5, (u, v) => foil(u, -PI * 0.5 + v * 0.63))
    for (let j = 0; j < 3; j++) {
      const at = 0.19 + j * 0.224,
        tip = foil(at, PI * 0.5)
      m.orb(alloy, [tip[0] + 0.37, tip[1] - 0.17, tip[2]], [1.74, 0.27, 0.216])
      hardware.rod(alloy, foil(at, PI * 0.5), foil(at + 0.206, PI * 0.5), 0.042)
    }
    m.surface(white, 13, 10, (u, v) => [
      -18.49 - u * 6.27 - (1 + Math.sin(v * TAU)) * (2.72 - 1.951 * u),
      0.918 + 1.34 * u + 0.239 * Math.cos(v * TAU),
      s * (0.66 + u * 9.21),
    ])
    m.surface(0x364b51, 9, 17, (u, v) => [
      -17.96 - 7.39 * v - (9.33 - 6.58 * v) * u,
      1.38 + (height - 7.38) * v,
      s * (0.41 - 0.337 * v) * Math.sin(u * PI),
    ])
    m.surface(0xb8ae95, 8, 4, (u, v) => [
      -18.05 - 7.39 * v - (9.33 - 6.58 * v) * (0.71 + u * 0.073),
      1.38 + (height - 7.38) * v,
      s * (0.416 - 0.333 * v) * 0.81,
    ])
    // Fan nacelle, inlet lip, bypass channel, pylon and exhaust cone.
    yield
    const z = s * engineSpacing * 0.5
    const inlet = half - fan
    m.box(alloy, [inlet - 4.453, -1.8, z], [5.771, 1.41, 0.72], [0, 0, 0.162])
    m.surface(white, 48, 18, (u, v) => {
      const r = 1.716 + 0.12 * Math.sin(PI * v) - 0.22 * v * v
      return [
        inlet - v * 5.91 + 0.118 * Math.cos(24 * TAU * u) * v ** 7,
        -3.32 + r * Math.sin(u * TAU),
        z + r * Math.cos(u * TAU),
      ]
    })
    hardware.rod(glass, [inlet + 0.01, -3.32, z], [inlet - 0.18, -3.32, z], 1.626, 1.626, 30)
    hardware.torus(surfaces, [inlet - 0.01, -3.32, z], 1.594, 0.118, [0, PI / 2, 0], TAU, 34)
    hardware.rod(0x454744, [inlet - 5.78, -3.32, z], [inlet - 7.33, -3.32, z], 1.515, 0.943, 28)
    hardware.rod(0x373b3d, [inlet - 7.33, -3.32, z], [inlet - 7.97, -3.32, z], 0.729, 0.16, 24)
    hardware.rod(alloy, [inlet, -3.32, z], [inlet + 0.077, -3.32, z], 0.37, 0.16, 16)
  }
  yield
  const retract = gear(root)
  yield
  finishModel(m, root, 'enamel')
  finishModel(windows, root, 'visor')
  finishModel(hardware, root, 'alloy')
  applyDecals(root)
  return retract
}

function tower(m: Model, x: number, z: number) {
  m.cylinder(0xabafab, [x, 50.35, z], 5.52, 9.17, 100.71, undefined, 24)
  for (let i = 0; i < 18; i++) {
    const a = (i * PI) / 9
    m.rod(
      0x777d7b,
      [x + 9.12 * Math.cos(a), 2.61, z + 9.12 * Math.sin(a)],
      [x + 5.4 * Math.cos(a), 98.82, z + 5.4 * Math.sin(a)],
      0.17,
      0.093,
    )
  }
  for (const [y, top, bottom, h, c] of [
    [98.9, 10, 5.43, 6.78, 0x838a87],
    [102, 10.46, 10.71, 1.31, white],
    [104.67, 11.49, 10.1, 4.52, glass],
    [107.09, 11.93, 12.09, 0.76, white],
    [108.11, 5.88, 7.47, 2.21, alloy],
  ])
    m.cylinder(c, [x, y, z], top, bottom, h, undefined, 24)
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8
    m.rod(
      surfaces,
      [x + 10.16 * Math.cos(a), 102.42, z + 10.16 * Math.sin(a)],
      [x + 11.51 * Math.cos(a), 107.04, z + 11.51 * Math.sin(a)],
      0.133,
    )
  }
  m.cylinder(alloy, [x, 111.94, z], 0.12, 0.31, 7.52)
  m.box(white, [x, 113.04, z], [6.66, 0.7, 0.52])
}

export function* haneda(region: Region) {
  const { root } = region,
    m = new Model(),
    light = new Model()
  tower(m, -92, -706)

  yield
  cityHorizon(root, 988, 772, true)

  yield
  m.box(0x757a76, [-273, 1.14, -701], [427, 4.27, 291])
  m.box(0x505958, [-88, 8.3, -635], [48.4, 11.49, 50.22])
  m.box(0x999e98, [-88, 14.28, -635], [49.1, 1.031, 51.26])
  m.box(0x9a9c94, [-92, 9.73, -706], [51.02, 14.26, 43])
  for (let j = 0; j < 13; j++) {
    m.box(0x9a9c94, [-110 + j * 3.72, 7.98, -609.83], [0.54, 11.31, 0.58])
    m.box(0x6d7775, [-63.21, 5.68, -609.83 - 3.79 * j], [0.82, 6.49, 2.85])
  }
  for (let j = 0; j < 8; j++) m.box(0x3e494a, [-96 + j * 4.24, 1.32, -555.11], [1.44, 3.41, 1.81])
  for (let i = 0; i < 11; i++) {
    const x = -481 + 35 * i
    m.box(0x999c99, [x, 11.3, -701], [35.2, 23.65, 54.6])
    for (let j = 0; j < 5; j++) m.box(glass, [x, 3.54 + j * 4.18, -673.67], [35.1, 3.31, 0.58])
    for (let j = 0; j < 5; j++) m.box(surfaces, [x - 13.88 + j * 7, 12.94, -673.19], [0.36, 25.85, 1.01])
    m.surface(0xbabbaf, 14, 4, (u, v) => [
      x + 35 * (u - 0.5),
      23.56 + 2.64 * Math.sin(u * PI),
      -701 + (v - 0.5) * 69,
    ])
    m.box(surfaces, [x, 10.03, -659], [4.71, 4.41, 34.1], [0, 0.41, 0])
  }
  // Approach light trestle and service platform. It runs across the starboard
  // side of the view but terminates before the navigable channel.

  yield
  for (let i = 0; i < 18; i++) {
    const x = 24 + i * 14.98,
      z = -398 - 0.17 * i
    for (const s of sides) {
      m.cylinder(0x484f4d, [x, 3.6, z + s * 2], 0.32, 0.39, 8.12, undefined, 9)
      m.rod(0x787971, [x, 0.34, z + s * 2], [x, 6.9, z - s * 2], 0.093)
    }
    m.box(0x595d5c, [x, 7.38, z], [1, 0.51, 6.6])
    if (i < 8)
      for (let j = 0; j < 5; j++) light.box(0xffdea9, [x, 7.91, z + (j - 2) * 1.21], [0.31, 0.42, 0.31])
    if (i > 0) m.box(alloy, [x - 7.5, 6.74, z], [15, 1.04, 1.92])
  }
  for (const side of sides) {
    const x = 24 + side * 1.46
    for (let j = 0; j < 9; j++)
      m.cylinder(j % 2 ? white : oxide, [x, 0.437 + 0.96 * j, -395.74], 0.241, 0.242, 0.962, undefined, 10)
  }
  sign(root, '進入禁止', [24, 5.6, -395.41], [4.52, 1.84], [0, 0, 0], '#e2dfd8', '#842e20')
  masonry(m, root)
  light.mesh(root, 'lit')
  const plane = group(root),
    parked = group(root, [-171, 9.36, -604], [0, -0.36, 0])

  yield
  const retract = yield* jet(plane)
  for (const child of plane.children) parked.add(child.clone())
  const other = parked.clone()
  other.position.set(-254, 9.36, -597)
  root.add(other)
  let epoch = -1
  region.motion.push((time, advance) => {
    if (epoch < 0 && advance >= -TRAFFIC_LEAD.airport) epoch = time
    const t = epoch < 0 ? 0 : time - epoch
    retract(t)
    plane.position.set(284 - 78 * t, 19.37 + 7.32 * t, -476 + 7 * t)
    plane.rotation.set(0.031, -3.052, 0.112)
    plane.visible = t < 18
  })
}

export function airportTile(root: Group, n: number) {
  const m = new Model(),
    rock = new Model(),
    lamp = new Model()
  const r = randomStream(7721 + n)
  // The D runway is on steel pipe jackets where it meets the mouth of the Tama.
  for (let j = 0; j < 4; j++) {
    const z = j * 15 - 22.5,
      x = 89
    for (let i = 0; i < 3; i++) {
      m.cylinder(0x676966, [x + 16 * i, 4.7, z], 0.768, 0.801, 12.46, undefined, 12)
      m.cylinder(0x3c4240, [x + 16 * i, 0.47, z], 0.865, 0.863, 1.53, undefined, 12)
      m.box(0x575a59, [x + 16 * i, 10.8, z], [3.46, 2.49, 15])
      if (i < 2) m.rod(alloy, [x + 16 * i, 1.15, z], [x + 16 * (i + 1), 10.06, z], 0.26)
    }
    m.box(0x555a58, [110, 10.144, z], [44, 1.18, 2.7])
    m.rod(0x525956, [x, 1.83, z], [x, 9.53, z + 15], 0.224)
    m.rod(0x606560, [x, 9.53, z], [x, 1.83, z + 15], 0.224)
    lamp.box(0xffcd79, [87, 14.59, z], [0.266, 0.36, 0.26])
  }
  m.box(0x898c87, [344, 12.04, 0], [514, 2.35, 60])
  m.box(0xc2c0b4, [87.5, 13.56, 0], [0.5, 1.13, 60])
  m.box(0x616663, [87.04, 13.78, 0], [0.64, 0.13, 60])
  for (let j = 0; j < 16; j++)
    m.box(j % 2 ? white : oxide, [87.094, 13.13, j * 3.75 - 28.125], [0.187, 0.48, 3.75])
  if (n === 3 || n === 6) {
    sign(root, '制限区域　立入禁止', [86.934, 12.21, 0], [18.44, 2.33], [0, -PI / 2, 0], '#efede3', '#8b3b28')
  }
  if (n >= 2) {
    quay(m, -121, 3.4, 0, 60, -1, false)
    m.box(0x767b79, [-318, 1.14, 0], [390, 4.26, 60.01])
    for (let i = 0; i < 78; i++) {
      const y = 0.41 + r() * 1.341
      rock.rock(0x797a74, [-117 - y * 2.3, y, i * 0.768 - 29.5], [2.7, 1.66, 1.81], [r(), r(), r()])
    }
    if (n % 2 === 1)
      for (let i = 0; i < 7; i++)
        m.cylinder(i % 2 ? white : oxide, [-125, 4.93 + i * 2.65, 0], 0.198, 0.24, 2.65)
  }
  masonry(m, root)
  mineral(rock, root)
  lamp.mesh(root, 'lit')
}
