import * as T from 'three'
import { Crowd } from './spectators'
import { START } from '../game/landmarks'
import { randomStream } from '../game/math'
import { Model, PI, group, panel, sign, type Vec } from './geometry'
import { masonry } from './site'

const navy = 0x37464c,
  trim = 0xd9dcd6,
  iron = 0x818582,
  dark = 0x303738

// Double glazing with a separate, fully modelled interior. At a shallow
// angle more of the opposite bank is visible and less of the room. The
// spectator glass itself is outside the boat-height probe's capture layer.
function windows(parent: T.Group, model: Model) {
  const glass = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.112,
    transparent: true,
    depthWrite: false,
  })
  glass.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    float mu=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    float fresnel=.083+.917*pow(1.-mu,5.);
    float absorption=clamp(.44+.129/max(mu,.205)+.71*fresnel,.49,.973);
    vec3 reflected=reflectedLight.indirectSpecular+reflectedLight.directSpecular;
    outgoingLight=.32*outgoingLight+reflected*(1.6/absorption);
    diffuseColor.a=absorption;
    #include <opaque_fragment>`,
    )
  }
  const panels: T.Mesh = model.mesh(parent)!
  panels.material = glass
  panels.renderOrder = -3
}

/** Fuchu grandstand. Individual structural bays follow an arc in plan.
 * The high edge is the back of the stand; the canopy cantilevers over the apron. */
export function grandstand(parent: T.Group) {
  const m = new Model(),
    r = randomStream(537),
    glazed = new Model(),
    lamps = new Model(),
    inside = new Model(),
    room = randomStream(4617)
  const roof = 0x975f43,
    fascia = 0x9e6a4b,
    glass = 0x384952
  const crowd = new Crowd()
  const count = 32,
    span = 6
  const curve = (z: number) => 4.2 - 0.00041 * z * z
  for (let i = 0; i < count; i++) {
    const z = (i - (count - 1) * 0.5) * span
    const x = curve(z)
    const slant = -z * 0.00082
    const panel = (c: number, dx: number, y: number, depth: number, h: number, tilt = 0) => {
      m.box(c, [x + dx, y, z], [depth, h, span + 0.05], [0, slant, tilt])
    }
    panel(0x747a78, 10, 0.94, 22, 2.13)
    panel(0x858986, 14, 6.9, 11.6, 11.18)
    panel(0x323837, 2, 3.5, 5, 3.49)
    panel(0x515954, -0.655, 3.21, 0.08, 1.31)
    panel(0x1e2729, -0.714, 4.46, 0.11, 0.87)
    panel(0xd2d0c6, 2.9, 5.38, 10, 0.47)
    panel(0x3a4141, 2, 5.16, 8, 0.087)
    panel(0x353939, 7.97, 8.46, 0.58, 6.27)
    // Two floors of seats behind the outer curtain wall. The lights,
    // risers and blinds shift past the mullions as the boat moves.
    for (const floor of [5.65, 8.75]) {
      panel(0x636461, 5.5, floor, 5.31, 0.25)
      const shade = room()
      for (const d of [3.9, 5.6, 7.2]) {
        const dx = x + d
        const h = floor + 2.43
        for (const s of [-1, 1]) {
          const middle = z + 1.48 * s
          if (room() > 0.11)
            lamps.box(
              room() > 0.42 ? 0xd2c5ac : 0xc0c4bb,
              [dx, h, middle],
              [0.154, 0.071, 2.32],
              [0, slant, 0],
            )
          inside.box(0x555958, [dx, h + 0.143, middle], [0.23, 0.21, 2.56], [0, slant, 0])
        }
      }
      for (let k = 0; k < 4; k++) {
        const at = z + 1.5 * k - 2.25
        if (shade > 0.63 || room() > 0.88) {
          const blind = 0.34 + shade * 0.87 + room() * 0.16
          inside.box(
            0x999990,
            [x + 3.216 + slant * (at - z), floor + 2.56 - blind * 0.5, at],
            [0.04, blind, 1.465],
            [0, slant, 0],
          )
        }
        if (i % 4 !== 0) {
          inside.box(0x444949, [x + 3.83, floor + 0.77, at], [0.21, 0.72, 1.402], [0, slant, -0.1])
          if (room() > 0.49) {
            const body: Vec = [x + 3.65, floor + 1.048, at + room() * 0.72 - 0.36]
            inside.rock(0x343636, body, [0.17, 0.32, 0.26])
            inside.rock(0x52443c, [body[0] - 0.065, body[1] + 0.376, body[2]], [0.108, 0.146, 0.103])
          }
        }
      }
      if (i % 3 === 0) inside.box(0x656764, [x + 5.51, floor + 1.44, z - 2.91], [4.55, 2.84, 0.15])
    }
    // Glazing and brise soleil.
    for (let k = 0; k < 4; k++) {
      const at = z + 1.5 * k - 2.25
      glazed.box(
        [glass, 0x44555d, 0x4c5c62, 0x445358][Math.floor(r() * 4)],
        [x + 2.86 + slant * (at - z), 8.48, at],
        [0.035, 5.87, 1.49],
        [0, slant + 0.004 * (room() - 0.5), 0.033 + 0.012 * (room() - 0.5)],
      )
      m.box(iron, [x + 2.81 + slant * (at - z - 0.72), 8.48, at - 0.72], [0.131, 6, 0.096], [0, slant, 0.033])
      m.box(iron, [x - 0.58, 3.21, at - 0.74], [0.081, 2.29, 0.069])
      if (r() > 0.31) lamps.box(0x938c77, [x - 0.814, 4.85, at], [0.041, 0.036, 1.127])
    }
    for (const h of [6.24, 8.36, 8.69, 10.69, 11.15])
      panel(h === 8.69 ? trim : iron, 2.8 - (h - 8.48) * 0.033, h, 0.3, h === 8.69 ? 0.33 : 0.082)
    panel(0xb8bab5, 4, 11.79, 7.6, 0.54)
    panel(navy, 3.18, 12.74, 3.17, 1.52)
    panel(0x645c51, 4, 13.92, 20, 0.32, -0.074)
    panel(roof, -6.04, 14.65, 0.34, 0.81, -0.074)
    panel(fascia, -6.23, 14.97, 0.14, 0.125)
    panel(dark, -5.91, 14.21, 0.28, 0.083)
    panel(0x425156, -1.15, 2.29, 0.11, 0.19)
    panel(0x3c4140, -5.46, 1.073, 0.32, 0.37)
    if (i % 4 === 0) {
      panel(0xb8b8aa, -0.96, 3.67, 0.25, 0.63)
      m.box(0x3c5650, [x - 1.14, 3.66, z], [0.22, 0.38, 2.9])
    }
    for (let j = -2; j <= 2; j++) {
      m.box(0x4b4841, [x - 2.71, 14.13, z + 1.14 * j], [6.02, 0.081, 0.076], [0, slant, -0.076])
      m.box(0xc3c7c1, [x - 5.16, 1.7, z + j * 1.14], [0.057, 1.31, 0.05])
    }
    for (const h of [1.55, 2.25]) panel(0x849093, -5.16, h, 0.073, 0.057)
    const p = z - 2.96
    m.box(iron, [x + 1.58, 9.72, p], [0.241, 8.55, 0.256], [0, 0, 0.1])
    m.rod(trim, [x + 1.47, 10.97, p], [x - 5.7, 14.24, p], 0.095, 0.058)
    m.rod(iron, [x + 1.34, 12.84, p], [x - 3.63, 13.22, p], 0.066, 0.057)
    m.box(0xbbbcb4, [x - 0.91, 3.59, p], [0.376, 3.27, 0.31])
    // Terrace and stairs.
    for (let tier = 0; tier < 5; tier++) {
      panel(tier === 0 ? 0xa6a59e : 0x8d918d, -4.71 + tier * 0.82, 1.08 + tier * 0.217, 0.844, 0.235)
      if (i % 4 !== 0)
        panel(tier % 2 ? 0x4a6065 : 0x6b7778, -4.46 + tier * 0.82, 1.316 + tier * 0.217, 0.284, 0.255)
      for (let seat = 0; seat < 8; seat++) {
        if (r() < 0.43 || i % 4 === 0) continue
        const az = z - 2.56 + 0.68 * seat,
          px = x - 4.58 + tier * 0.82,
          py = 1.198 + tier * 0.217
        crowd.add(px, py, az)
      }
    }
    if (i % 8 === 7) crowd.finishSection(parent)
  }
  for (const z of [-67, -2, 50]) m.box(0xa2a49d, [14, 14, z], [6, 2.8, 12])
  masonry(m, parent)
  inside.mesh(parent)
  lamps.mesh(parent, 'lit')
  windows(parent, glazed)
  sign(parent, 'BOAT RACE    多摩川', [3.87, 12.73, 1], [25, 1.46], [0, -PI / 2, 0], '#e6e5dc', '#27353c')
  return crowd.tick
}

export function starter(parent: T.Group) {
  const m = new Model()
  const { height: y, radius } = START
  // Fixed piles and a low metal service landing. All clock parts are
  // referenced to the painted face at local z = 0.
  m.cylinder(dark, [0, y, -0.29], 1.62, 1.62, 0.54, [PI / 2, 0, 0], 64)
  m.torus(iron, [0, y, -0.026], 1.564, 0.035, [0, 0, 0], PI * 2, 64)
  m.torus(dark, [0, y, 0.019], radius, 0.028, [0, 0, 0], PI * 2, 64)
  m.box(0x434542, [0, 0.492, -0.235], [6.71, 0.324, 2.83])
  m.box(0x575d50, [0, 0.691, -0.236], [6.83, 0.087, 2.84])
  m.box(0xa99b7c, [0, 0.68, 1.184], [6.83, 0.077, 0.08])
  m.box(0x303732, [0, 0.914, -0.253], [2.442, 0.37, 0.739])
  m.box(0x3e4645, [0, 2.34, -0.661], [0.779, 3.51, 0.32])
  m.box(navy, [0, 4.379, -0.389], [3.49, 0.653, 0.46])
  for (const side of [-1, 1]) {
    for (const z of [-0.965, 0.679])
      m.cylinder(iron, [side * 2.51, -0.14, z], 0.149, 0.174, 1.32, undefined, 9)
    m.box(0x25282a, [side * 2.486, 1.651, -0.347], [1.429, 1.82, 0.652])
    m.box(0x464e4d, [side * 2.486, 2.603, -0.338], [1.577, 0.116, 0.82])
    for (let j = 0; j < 6; j++) m.box(iron, [side * 2.486, 0.96 + 0.076 * j, 0.018], [1.18, 0.024, 0.094])
    // Three dormant signals behind deep black visors.
    for (let j = -1; j <= 1; j++) {
      const a = side * 2.486 + j * 0.426
      m.cylinder(0x141616, [a, 2.136, 0.047], 0.194, 0.194, 0.231, [PI / 2, 0, 0], 12)
      m.cylinder(j === 1 ? 0x52312d : 0x404a47, [a, 2.136, 0.17], 0.146, 0.152, 0.03, [PI / 2, 0, 0], 12)
      m.box(0x1e2224, [a, 2.342, 0.214], [0.427, 0.027, 0.412])
    }
    for (let j = 0; j < 4; j++)
      m.cylinder(iron, [side * (0.08 + j * 1.048), 1.174, -1.507], 0.028, 0.028, 1.021, undefined, 6)
    for (const h of [1.15, 1.67]) m.rod(iron, [side * 3.23, h, -1.507], [0, h, -1.507], 0.03)
    m.rod(iron, [side * 0.831, 0.841, -1.22], [side * 0.302, 3.68, -0.667], 0.046)
    m.box(0x212728, [side * 1.35, 4.725, -0.44], [0.187, 0.082, 0.288])
  }
  // The wide, matte-black rim carries the twelve marks of a flying
  // start clock. '10' and '5' count down to zero on the fast hand.
  panel(parent, 'start-clock', [0, y, 0], [2 * radius, 2 * radius], [0, 0, 0], (ctx, w, h) => {
    ctx.translate(w / 2, h / 2)
    ctx.fillStyle = '#121617'
    ctx.beginPath()
    ctx.arc(0, 0, w / 2, 0, 2 * PI)
    ctx.fill()
    for (let n = 0; n < 12; n++) {
      const broad = [0, 2, 5, 8, 10].includes(n)
      ctx.fillStyle = '#f19738'
      ctx.beginPath()
      ctx.moveTo(0, -198)
      ctx.lineTo(broad ? -31 : -18, -247)
      ctx.lineTo(broad ? 31 : 18, -247)
      ctx.fill()
      ctx.rotate(PI / 6)
    }
    ctx.fillStyle = '#f1f1e8'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 63px Arial,sans-serif'
    ctx.fillText('10', 129, -77)
    ctx.fillText('5', -78, 133)
  })
  const hands = [0xf4f0e2, 0xffaa32].map((color, i) => {
    const needle = new Model()
    needle.box(color, [0, 0.476, 0], [i ? 0.123 : 0.081, 1.428, 0.032])
    needle.cylinder(iron, [0, 0, 0], 0.105, 0.105, 0.051, [PI / 2, 0, 0], 16)
    const mount = group(parent, [0, y, 0.046 + i * 0.056])
    needle.mesh(mount, 'lit')
    return mount
  })
  sign(parent, '多 摩 川', [0, 4.379, -0.146], [3.11, 0.541], [0, 0, 0])
  masonry(m, parent)
  return (seconds: number) => {
    hands[0].rotation.z = -seconds * ((2 * PI) / 60)
    hands[1].rotation.z = -seconds * ((2 * PI) / 12)
  }
}

// Distances from the starting line, measured along the inside and outside
// edges respectively. Only the outer end of the blue line is at 85 m.
export function approachMarks(m: Model) {
  const white = 0xe4e1d6
  const from = START.inside,
    to = 29.5
  for (const [near, far, colour] of [
    [5, 5, 0xab352c],
    [45, 45, 0xd4aa45],
    [80, 85, 0x365e80],
  ]) {
    const wire = (t: number): Vec => [
      from + (to - from) * t,
      3.958 - 0.39 * t * (1 - t),
      near - START.at + (far - near) * t,
    ]
    for (const t of [0, 1]) {
      const [x, , z] = wire(t)
      for (let band = 0; band < 14; band++)
        m.cylinder(band % 2 ? colour : white, [x, 0.15 + band * 0.3, z], 0.075, 0.075, 0.3, undefined, 8)
      m.cylinder(iron, [x, 0.31, z], 0.157, 0.187, 0.691, undefined, 8)
    }
    // Twelve pairs of 45 cm pennants, held on a taut line below 4 m.
    for (let k = 0; k < 12; k++) {
      m.rod(0x737573, wire(k / 12), wire((k + 1) / 12), 0.009, 0.009, 4)
      for (const side of [-1, 1]) {
        const [x, y, z] = wire((k + 0.5) / 12 + (0.246 * side) / (to - from))
        const wind = 0.52 + 0.197 * Math.sin(k * 1.78 + near + 0.23 * side)
        m.surface(side > 0 ? colour : white, 3, 3, (u, v) => [
          x + (u - 0.5) * (1 - v) * 0.45 + 0.026 * v,
          y - 0.39 * v * Math.cos(wind),
          z + 0.39 * v * Math.sin(wind) + 0.049 * Math.sin(3.14 * v + 0.88 * u) * v * (1 - v),
        ])
      }
    }
  }
}
