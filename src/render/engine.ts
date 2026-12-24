import * as T from 'three'
import { Model, PI, TAU, group, panel, type Vec } from './geometry'
import { finishModel } from './materials'
import { powerhead } from './powerhead'

const alloy = 0xa4a7a4,
  casting = 0x6e7272,
  black = 0x161a1d,
  graphite = 0x32373c,
  brass = 0xba9654,
  steel = 0xc7c6bf

function fastener(m: Model, p: Vec, r = 0.009) {
  const [x, y, z] = p
  m.cylinder(casting, [x, y, z], r * 1.28, r * 1.28, 0.003, [PI / 2, 0, 0], 12)
  m.cylinder(steel, [x, y, z + 0.005], r, r, 0.009, [PI / 2, 0, 0], 6)
  m.cylinder(black, [x, y, z + 0.01], r * 0.43, r * 0.43, 0.001, [PI / 2, 0, 0], 6)
}

export function clampBracket(m: Model, steer: number, detail: boolean) {
  m.round(casting, [0, 0.237, 1.219], [0.29, 0.25, 0.106], 0.013)
  m.round(graphite, [0, 0.044, 1.338], [0.128, 0.495, 0.179], 0.045, [-0.127, 0, 0])
  m.round(alloy, [0, 0.177, 1.33], [0.18, 0.108, 0.204], 0.017)
  // The trailing edge of the spray plate wraps around the drive shaft;
  // a curved casting leaves the prop wash an unobstructed exit on both sides.
  m.surface(casting, 16, 10, (u, v) => {
    const w = 0.109 - 0.027 * Math.cos(v * PI * 2)
    const t = 2 * u - 1
    return [w * t, 0.029 - 0.012 * t * t, 1.209 + v * (0.31 - 0.043 * t * t)]
  })
  for (const s of [-1, 1]) {
    m.rod(alloy, [s * 0.047, 0.036, 1.385], [s * 0.095, 0.018, 1.466], 0.009)
    if (detail) fastener(m, [s * 0.064, 0.132, 1.433], 0.009)
  }
  for (const s of [-1, 1]) {
    m.box(black, [s * 0.134, 0.244, 1.176], [0.06, 0.204, 0.13])
    m.rod(casting, [s * 0.115, 0.136, 1.204], [s * 0.089, 0.32, 1.365], 0.026, 0.019)
    m.rod(alloy, [s * 0.17, 0.28, 1.238], [s * 0.114, 0.27, 1.388], 0.016)
    if (detail) {
      for (const y of [0.16, 0.29]) fastener(m, [s * 0.133, y, 1.245])
      m.rod(alloy, [s * 0.159, 0.319, 1.23], [s * 0.225, 0.319, 1.235], 0.012, 0.012, 10)
      m.rod(graphite, [s * 0.225, 0.302, 1.234], [s * 0.225, 0.338, 1.234], 0.007)
      for (let j = 0; j < 4; j++) m.box(casting, [s * 0.071, 0.079 + j * 0.018, 1.373], [0.015, 0.007, 0.096])
    }
    if (steer) {
      const span = 0.222 + 0.017 * Math.min(steer, 9)
      m.rod(alloy, [s * 0.085, 0.177, 1.39], [s * span, 0.164, 1.47], 0.015)
      m.round(steer >= 3 ? graphite : casting, [s * span, 0.041, 1.454], [0.019, 0.31, 0.198], 0.009, [
        -0.31,
        0,
        s * 0.1,
      ])
      if (steer >= 2) m.rod(brass, [s * 0.16, 0.22, 1.204], [s * span, 0.188, 1.445], 0.009)
      if (steer >= 4)
        for (let i = 0; i < 3; i++)
          m.box(alloy, [s * span, 0.11 - i * 0.046, 1.519], [0.058, 0.006, 0.127], [-0.2, 0, 0])
    }
  }
}

/** Two-bladed racing propeller. Reference dimensions in metres. The blade
 * surface follows a helix of constant pitch and a radially varying chord. */
export const PROP = { diameter: 0.187, pitch: 0.215 }
function gearcase(gear: Model, detail: boolean) {
  const segments = detail ? 16 : 7
  // Underwater skeg, torpedo-shaped gearcase and anti-ventilation plate.
  gear.rod(casting, [0, -0.127, 1.183], [0, -0.127, 1.308], 0.012, 0.055, segments)
  gear.rod(alloy, [0, -0.127, 1.308], [0, -0.127, 1.447], 0.055, 0.041, segments)
  gear.rod(steel, [0, -0.127, 1.447], [0, -0.127, 1.538], 0.016, 0.016, 12)
  gear.surface(graphite, detail ? 18 : 7, detail ? 4 : 2, (u, v) => {
    const a = u * TAU
    return [
      0.023 * Math.sin(a) * (1 - 0.61 * v),
      -0.145 - v * 0.129,
      1.355 + 0.083 * Math.cos(a) * (1 - 0.659 * v) + 0.048 * v,
    ]
  })
  if (!detail) {
    gear.box(casting, [0, -0.019, 1.391], [0.196, 0.016, 0.285])
    return
  }
  gear.round(casting, [0, -0.019, 1.391], [0.196, 0.016, 0.285], 0.007)
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++) {
      gear.box(black, [side * 0.064, -0.057 + i * 0.01, 1.307], [0.004, 0.005, 0.028], [-0.21, 0, 0])
    }
}

const driveAxis: Vec = [0, -0.127, 1.497]
function vane(side: number, face: number, u: number, v: number): Vec {
  const r = 0.017 + (PROP.diameter * 0.5 - 0.017) * v
  const edge = Math.sqrt(1 - (2 * v - 1) ** 2)
  const chord = (u - 0.5) * (0.019 * (1 - v) + edge * 0.058)
  const angle = chord / r
  const a = angle + 0.33 * v * v
  const depth = 0.0032 * face * Math.sin(u * PI) * (1 - 0.93 * v) + 0.009 * v
  return [side * r * Math.cos(a), side * r * Math.sin(a), depth + (PROP.pitch * angle) / TAU]
}

export function rivalDrive(m: Model) {
  gearcase(m, false)
  m.rod(casting, [0, -0.127, 1.461], [0, -0.127, 1.533], 0.026, 0.018, 8)
  for (const side of [-1, 1])
    m.surface(steel, 4, 6, (u, v) => {
      const [x, y, z] = vane(side, 1, u, v)
      return [x, y + driveAxis[1], z + driveAxis[2]]
    })
}

function lowerUnit(parent: T.Group, gear: Model) {
  gearcase(gear, true)
  const axis = group(parent, driveAxis)
  const blades = new Model()
  blades.rod(casting, [0, 0, -0.036], [0, 0, 0.023], 0.026, 0.021, 20)
  blades.rod(steel, [0, 0, 0.023], [0, 0, 0.038], 0.018, 0.018, 6)
  blades.rod(graphite, [0, 0, 0.038], [0, 0, 0.045], 0.011, 0.009, 12)
  for (const side of [-1, 1])
    for (const face of [-1, 1]) {
      blades.surface(face === 1 ? steel : alloy, 18, 22, (u, v) => vane(side, face, u, v))
    }
  finishModel(blades, axis, 'steel')?.layers.enable(4)
  return axis
}

/** Exposed power head, flywheel shroud, cylinder cooling jacket and steering
 * linkages. Kept separate by finish, not by bolt, for a constant draw count. */
export function engine(parent: T.Group, motor: number, steer: number) {
  const m = new Model(),
    rubber = new Model(),
    cover = new Model(),
    bolts = new Model()
  const bracket = new Model()
  clampBracket(bracket, steer, true)
  finishModel(bracket, parent, 'alloy')?.layers.enable(4)
  // The steering pivot and clamps remain attached to the transom.
  const leg = group(parent, [0, 0.21, 1.303])
  parent = group(leg, [0, -0.21, -1.303])
  const prop = lowerUnit(parent, m)
  const hue = [0x22282c, 0x46515b, 0x383d40, 0x3b4649, 0x25292a, 0x564e46, 0x1e282b, 0x3f4347][motor % 8]
  m.round(casting, [0, 0.323, 1.355], [0.357, 0.078, 0.323], 0.017)
  m.round(graphite, [0, 0.39, 1.389], [0.305, 0.104, 0.279], 0.011)
  m.round(alloy, [0, 0.501, 1.344], [0.302, 0.235, 0.247], 0.024)
  for (let i = 0; i < 10; i++) {
    const y = 0.381 + i * 0.0227
    m.round(i % 3 ? casting : alloy, [0, y, 1.377], [0.337, 0.008, 0.294], 0.003)
  }
  // Circular rope starter has its axis vertical.
  cover.cylinder(hue, [0, 0.635, 1.327], 0.181, 0.186, 0.108, undefined, 48)
  rubber.torus(black, [0, 0.596, 1.327], 0.184, 0.006, [PI / 2, 0, 0], TAU, 46)
  m.torus(alloy, [0, 0.684, 1.327], 0.176, 0.004, [PI / 2, 0, 0], TAU, 46)
  cover.cylinder(graphite, [0, 0.697, 1.327], 0.137, 0.18, 0.023, undefined, 44)
  cover.cylinder(hue, [0, 0.714, 1.327], 0.079, 0.137, 0.012, undefined, 36)
  m.cylinder(casting, [0, 0.725, 1.327], 0.037, 0.046, 0.013, undefined, 24)
  bolts.cylinder(steel, [0, 0.737, 1.327], 0.017, 0.017, 0.012, undefined, 6)
  for (let i = 0; i < 14; i++) {
    const a = (i * TAU) / 14
    bolts.cylinder(
      steel,
      [0.156 * Math.cos(a), 0.697, 1.327 + 0.156 * Math.sin(a)],
      0.005,
      0.005,
      0.008,
      undefined,
      6,
    )
  }
  for (const s of [-1, 1]) {
    const x = s * 0.153
    rubber.box(black, [x, 0.467, 1.448], [0.065, 0.183, 0.127])
    m.cylinder(casting, [x, 0.403, 1.379], 0.038, 0.049, 0.129, undefined, 14)
    m.rod(brass, [x, 0.508, 1.474], [s * 0.191, 0.508, 1.505], 0.017, 0.017, 6)
    rubber.hose(
      black,
      [
        [s * 0.129, 0.52, 1.455],
        [s * 0.215, 0.493, 1.527],
        [s * 0.21, 0.399, 1.482],
        [s * 0.13, 0.378, 1.359],
      ],
      0.011,
    )
    rubber.hose(
      0x2e3133,
      [
        [s * 0.092, 0.56, 1.49],
        [s * 0.217, 0.578, 1.414],
        [s * 0.247, 0.394, 1.265],
        [s * 0.32, 0.302, 1.033],
        [s * 0.419, 0.297, 0.615],
      ],
      0.012,
    )
    m.hose(
      casting,
      [
        [s * 0.18, 0.509, 1.38],
        [s * 0.222, 0.39, 1.367],
        [s * 0.181, 0.318, 1.241],
      ],
      0.005,
    )
    for (let i = 0; i < 4; i++) fastener(bolts, [s * 0.139, 0.363 + i * 0.063, 1.529], 0.007)
    for (let i = 0; i < 3; i++) {
      const z = 1.244 + i * 0.059
      m.rod(alloy, [s * 0.178, 0.392, z], [s * 0.178, 0.569, z], 0.005)
    }
  }
  powerhead({ metal: m, steel: bolts, rubber, jacket: cover }, motor, hue)
  // Tilt pin, exhaust and inspection plate.
  m.rod(steel, [-0.208, 0.327, 1.32], [0.208, 0.327, 1.32], 0.013)
  m.rod(casting, [0, 0.256, 1.362], [0, 0.256, 1.566], 0.051, 0.058, 24)
  rubber.rod(black, [0, 0.256, 1.559], [0, 0.256, 1.57], 0.049, 0.049, 20)
  m.torus(steel, [0, 0.256, 1.564], 0.055, 0.005)
  cover.round(hue, [0, 0.486, 1.537], [0.235, 0.153, 0.036], 0.014)
  for (const x of [-0.101, 0.101]) for (const y of [0.43, 0.542]) fastener(bolts, [x, y, 1.555], 0.005)
  panel(
    parent,
    'motor-plate',
    [0, 0.489, 1.556],
    [0.177, 0.119],
    [0, 0, 0],
    (ctx, w, h) => drawPlate(ctx, w, h, 0),
    384,
  ).name = 'motor-plate'
  finishModel(m, parent, 'alloy')?.layers.enable(4)
  finishModel(bolts, parent, 'steel')
  finishModel(rubber, parent, 'rubber')
  finishModel(cover, parent, 'enamel')
  return { prop, leg }
}

export function drawPlate(ctx: CanvasRenderingContext2D, w: number, h: number, lane: number) {
  ctx.fillStyle = '#202325'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#dadcd6'
  ctx.textAlign = 'center'
  ctx.font = 'bold 28px Arial'
  ctx.fillText('T A M A G A W A', w / 2, 40)
  ctx.font = 'bold 240px Arial'
  ctx.fillText(String(lane + 1).padStart(2, '0'), w / 2, h - 44)
  ctx.fillStyle = '#a59470'
  ctx.fillRect(24, h - 21, w - 48, 5)
}
