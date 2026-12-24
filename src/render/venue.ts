import { grandstand, starter, approachMarks } from './stands'
import { fuchuQuay } from './shore'
import { moorings, bridgeHardware } from './moorings'
import { dwelling, apartment } from './district'
import * as T from 'three'
import { ACCESS, START, clockSite } from '../game/landmarks'
import { randomStream } from '../game/math'
import { Model, PI, group, panel, type Vec } from './geometry'
import { SUITS } from './driver'
import { Grove, masonry, pole, quay } from './site'

const navy = 0x37464c,
  trim = 0xd9dcd6,
  iron = 0x818582,
  dark = 0x303738
export function lightTower(m: Model, p: Vec, scale = 1) {
  const [x, y, z] = p
  m.cylinder(iron, [x, y + 5.6 * scale, z], 0.106 * scale, 0.199 * scale, 11.2 * scale)
  m.box(dark, [x, y + 11.4 * scale, z], [0.32 * scale, 1.17 * scale, 2.7 * scale], [0, 0, 0.22])
  for (let i = -3; i <= 3; i++)
    for (let j = 0; j < 3; j++)
      m.box(
        0xfffee3,
        [x - (0.243 + 0.07 * j) * scale, y + (11.06 + j * 0.342) * scale, z + i * 0.365 * scale],
        [0.135 * scale, 0.29 * scale, 0.302 * scale],
        [0, 0, 0.22],
      )
  m.box(iron, [x, y + 10.7 * scale, z], [0.78 * scale, 0.09 * scale, 2.95 * scale])
}
export function flag(m: Model, x: number, y: number, z: number, c: number, h = 2.8, len = 1.32) {
  m.cylinder(trim, [x, y + h * 0.5, z], 0.019, 0.023, h, undefined, 6)
  m.orb(0xffba10, [x, y + h, z], [0.047, 0.047, 0.047], undefined, 6)
  m.surface(c, 8, 1, (u, v) => [
    x + len * 0.136 * Math.sin(u * 5.6),
    y + h - 0.07 - len * (0.11 * u + 0.57 * v - 0.06 * Math.sin(6 * u)),
    z + len * u,
  ])
}

export function turnBuoy(m: Model, p: Vec, scale = 1, detail = true) {
  const [x, y, z] = p
  const red = 0xbe342b
  for (let i = 0; i < 3; i++)
    m.cylinder(
      [red, trim, red][i],
      [x, y + (0.225 + i * 0.291) * scale, z],
      (0.385 - 0.138 * i) * scale,
      (0.52 - 0.138 * i) * scale,
      0.303 * scale,
      undefined,
      detail ? 24 : 12,
    )
  m.torus(
    0x9d2b23,
    [x, y + 0.105 * scale, z],
    0.508 * scale,
    0.069 * scale,
    [PI / 2, 0, 0],
    2 * PI,
    detail ? 24 : 10,
  )
  m.orb(
    0xd4d1bf,
    [x, y + 0.971 * scale, z],
    [0.109 * scale, 0.085 * scale, 0.109 * scale],
    undefined,
    detail ? 14 : 6,
  )
}

export function scoreboard(parent: T.Object3D) {
  const m = new Model()
  m.box(0xb8c8c9, [0.48, 3, 0], [2.28, 5.92, 11.16])
  m.box(0x22282a, [-0.79, 4.63, 0], [0.39, 5.94, 12.95])
  m.box(0x6b7578, [-0.8, 7.7, 0], [0.69, 0.159, 13.35])
  panel(
    parent,
    'score',
    [-1.01, 4.62, 0],
    [12.53, 5.51],
    [0, -PI / 2, 0],
    (ctx, w, h) => {
      ctx.fillStyle = '#0c2231'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = 'white'
      ctx.font = 'italic 900 43px sans-serif'
      ctx.fillText('TAMAGAWA   1R', 28, 54)
      ctx.fillStyle = '#ffcc34'
      ctx.fillText('START   00.00', 618, 54)
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = '#' + SUITS[i].toString(16).padStart(6, '0')
        ctx.fillRect(24, 75 + i * 57, 90, 52)
        ctx.fillStyle = i === 1 || i === 2 || i === 3 ? 'white' : 'black'
        ctx.fillText(String(i + 1), 52, 119 + 57 * i)
        ctx.fillStyle = '#ffac28'
        ctx.font = 'bold 36px monospace'
        ctx.fillText(
          ['多摩川', '府 中', '東 京', '大 阪', '福 岡', '埼 玉'][i] +
            '   ' +
            (4338 + 137 * i) +
            '     A' +
            (1 + (i % 2)) +
            '    0.' +
            (12 + i) +
            '     6.' +
            (82 + i),
          140,
          116 + i * 57,
        )
        ctx.fillStyle = '#315465'
        ctx.fillRect(136, 128 + i * 57, 858, 2)
      }
    },
    1024,
  )
  flag(m, 0, 7.73, -5.1, 0xff3519, 2.6, 1.15)
  flag(m, 0, 7.73, 5.1, trim, 2.6, 1.15)
  m.mesh(parent)
}

// The reverse view is visible in the garage and in the player's visor.
// The closed end of this basin sits 42 m beyond the second mark. Separate
// meshes let the chase camera discard the whole bank behind the start.
function paddock(root: T.Group) {
  const r = randomStream(468)
  const m = new Model(),
    trees = new Grove(r)
  const back = group(root, [0, 0, 126], [0, -PI / 2, 0])
  quay(m, 0, 1.06, 18, 101, 1)
  m.box(0x737865, [40, 0.39, 18], [79, 1.24, 218])
  const siding = 0xb7b7ae,
    window = 0x3c4b4c,
    steel = 0x595d5b
  const x = 11.3,
    z = -3.5
  // The launch slips on the north bank feed into the maintenance sheds.
  m.box(siding, [x, 4.44, z], [14.2, 6.91, 35.43])
  m.box(0x646a68, [x, 8.09, z], [15.7, 0.356, 36.08])
  m.box(0x929797, [x, 8.36, z], [15.95, 0.212, 36.31])
  m.box(navy, [x - 7.21, 5.21, z], [0.294, 0.82, 35.72])
  m.box(window, [x - 7.14, 6.46, z], [0.17, 1.522, 34.37])
  for (let i = -17; i <= 17; i++) m.box(siding, [x - 7.263, 6.46, z + i], [0.134, 1.632, 0.074])
  m.box(0x6d6e68, [x - 3.11, 9.321, z + 9.4], [7.1, 2.06, 8.6])
  for (let i = 0; i < 6; i++) {
    const offset = z + (i - 2.5) * 5.68
    m.box(0x23292a, [x - 7.17, 2.94, offset], [0.267, 3.46, 5.14])
    m.box(0x737b7b, [x - 7.33, 4.183, offset], [0.082, 0.833, 5.16])
    if (i === 3 || i === 1) {
      m.box(0x88908e, [x - 7.36, 2.91, offset], [0.203, 3.51, 5.104])
      for (let j = 0; j < 15; j++) m.box(0x626966, [x - 7.47, 1.43 + j * 0.212, offset], [0.037, 0.036, 5.04])
    }
    m.box(SUITS[i], [x - 7.441, 5.26, offset], [0.231, 0.565, 1.162])
    for (let j = 0; j < 6; j++) m.box(steel, [x - 7.31, 7.582, offset - 2.468 + j], [0.399, 0.088, 0.067])
  }
  for (let i = 0; i < 3; i++) m.box(0xc6c5bc, [x + 3, 8.858, z - 11 + i * 2.6], [2, 0.91, 1.84])
  for (let i = 0; i < 4; i++) {
    const a = 24.52 + i * 12.35
    dwelling(m, 14 + r() * 2.13, 1.02, a, r, 1)
    pole(m, 9, 1.04, a, i === 3 ? 0 : 12.35, 11)
  }
  for (let i = -1; i < 3; i++) apartment(m, 36 + 6 * r(), 1.03, 29 * i, r, 1, 3 + Math.floor(r() * 4))
  for (let i = 0; i < 14; i++) {
    trees.tree(5 + r() * 2, 1, 18.35 + i * 4.27, 6.4 + r() * 6.8, r() < 0.6)
  }
  for (let i = -4; i <= 4; i++) trees.tree(6.9 + r() * 2, 1, -35 + i * 2.85, 8.47 + r() * 6.1, r() < 0.734)
  lightTower(m, [2, 1, 31], 1.18)
  lightTower(m, [2, 1, -28], 1.18)
  // Offset lines of perforated float modules at the far end of the pit.
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 28; i++) {
      const u = -2.8 - j * 2.26,
        v = 16.631 + i * 1.69 + j * 0.71
      m.box(i % 6 === 0 ? 0x95533d : 0x535b5c, [u, 0.06, v], [1.34, 0.39, 1.57])
      m.box(0x82837d, [u + 0.23, 0.278, v], [0.347, 0.088, 1.16])
    }
  masonry(m, back)
  trees.build(back)
  // Fill the 126 m from the start to the pit with the same winter planting
  // as the western shore. A single culling box per side avoids needless work.
  for (const s of [-1, 1]) {
    const bank = new Model(),
      grove = new Grove(r)
    const base = s === 1 ? 32 : -68
    for (let i = 0; i < 19; i++) {
      const z = 3.97 + 6.14 * i
      const offset = s > 0 ? 16 : 3.6
      grove.tree(base + s * (offset + r() * 5), 0.96, z + r() * 2.1, 6 + r() * 9.16, r() < 0.56)
    }
    for (let i = 0; i < 8; i++) {
      if (s === 1 && i < 2) continue
      dwelling(bank, base + s * ((s === 1 ? 30 : 17) + 3 * r()), 1, 8 + i * 14.8, r, s)
    }
    for (let i = 0; i < 4; i++)
      pole(bank, base + s * (s === 1 ? 24 : 9), 1, 14 + i * 29.3, i === 3 ? 0 : 29.3, 10.63)
    masonry(bank, root)
    grove.build(root)
  }
}

// Fixed site features are built once. The race uses the home straight and a
// fictional floodgate to continue downriver, rather than a second lap.
export function racecourse() {
  const root = new T.Group(),
    m = new Model()
  const stand = group(root, [39, 0, -88])
  const watch = grandstand(stand)
  paddock(root)
  const clock = clockSite()
  const tick = starter(group(root, [clock.x, 0, clock.z], [0, clock.yaw, 0]))
  const screen = group(root, [-67, 0, -113], [0, PI, 0])
  scoreboard(screen)
  for (const s of [-1, 1]) {
    const x = s > 0 ? 32 : -68
    quay(m, x, 0.97, -72, 396, s)
    m.box(0x737760, [x + 28 * s, 0.75, -72], [56, 0.48, 396])
    for (const z of [-247, -183, -107, -15, 72]) {
      lightTower(m, [x + s * 3.5, 1, z], 1.35)
    }
  }
  for (const dz of [-150, 150]) turnBuoy(m, [START.inside, 0, dz - START.at], 1, true)
  for (let i = 0; i < 114; i++) {
    const z = 78 - i * 2.54
    m.cylinder(
      i % 10 === 0 ? 0xa84733 : 0xb29b57,
      [START.inside, 0.037, z],
      0.126,
      0.164,
      0.205,
      undefined,
      9,
    )
  }
  approachMarks(m)
  const float = moorings(root, m)
  // Patrol access and service piers leave a clear channel at the end of the run.
  for (const s of [-1, 1]) {
    const x = s === 1 ? 24 : -42
    const length = s === 1 ? 16 : 52
    m.box(0x797972, [x, 0.452, -267], [length, 1.17, 5.7])
    m.box(0xc3c0b6, [x, 1.061, -264.1], [length, 0.144, 0.32])
    for (let i = 0; i < length; i += 2.1) m.box(iron, [s * (16 + i), 1.59, -264], [0.051, 1.01, 0.055])
    for (const h of [1.73, 2.09]) m.box(iron, [x, h, -264], [length, 0.046, 0.056])
    for (let j = 0; j < 3; j++) m.cylinder(0xae473a, [s * 16, j * 1.2 + 1.77, -264], 0.097, 0.097, 0.63)
    m.cylinder(0xcccabb, [s * 16, 2.89, -264], 0.094, 0.094, 3.81)
  }
  for (const j of [-1, 1]) {
    flag(m, 13 * j, 0, -221, 0xdfded8, 4.57, 1.1)
    // A pair of judges' stations bookend the navigable exit. Their terraces
    // sit on pilings rather than on a billboard across the horizon.
    const x = 22.3 * j,
      z = -267
    m.box(0x727876, [x, 1.76, z], [6.28, 1.61, 5.53])
    if (j < 0) {
      m.box(0x9a9a92, [x, 3.513, z - 0.86], [5.86, 2.081, 3.597])
      m.box(0x414749, [x, 4.611, z - 0.87], [6.41, 0.167, 4.117])
      m.box(0x404547, [x, 3.532, z + 0.97], [2.826, 1.83, 0.051])
      for (let k = 0; k < 12; k++) m.box(0x5e6563, [x, 2.758 + k * 0.134, z + 1.02], [2.663, 0.102, 0.06])
      continue
    }
    m.box(0xb3b3ab, [x, 3.9, z], [4.3, 2.53, 4.65])
    m.box(0x34444a, [x, 4.73, z], [4.47, 1.48, 4.88])
    for (let q = -2; q <= 2; q++) m.box(0xabb3b3, [x + 1.09 * q, 4.73, z + 2.466], [0.078, 1.62, 0.066])
    m.box(0x585d5a, [x, 5.56, z], [5.67, 0.265, 5.83])
    m.box(0xaaa99f, [x, 5.73, z], [5.8, 0.126, 5.91])
    m.cylinder(iron, [x, 7.19, z], 0.029, 0.063, 3.36)
    for (let l = 0; l < 5; l++) m.box(trim, [x, 7.83 + l * 0.19, z], [0.97, 0.034, 0.032])
    for (let l = -3; l <= 3; l++) m.box(0x555e5c, [x + l, 3.13, z + 2.7], [0.04, 1.22, 0.038])
    m.box(0xbcbfb9, [x, 3.64, z + 2.7], [6, 0.063, 0.066])
    m.box(0xbcbfb9, [x, 3.19, z + 2.7], [6, 0.044, 0.066])
    m.box(0xbcbfb9, [x, 2.54, z + 2.7], [6.31, 0.21, 0.49])
    for (let l = 0; l < 4; l++) m.box(0x434844, [x - 2.1 + 1.4 * l, 1.09, z + 2.86], [0.4, 1.49, 0.25])
  }
  for (let i = 0; i < 6; i++) flag(m, 32.8, 1, -181 - i * 3, SUITS[i], 5.9, 2)
  for (let j = 0; j < 5; j++) {
    const z = 57 + j * 13
    m.box(0x777d7b, [28, 0.314, z], [8, 0.577, 3.68])
    m.box(0x666e70, [30, 4.23, z], [13, 0.237, 13.2], [0, 0, -0.09])
    for (const side of [-1, 1]) m.box(iron, [30, 2.28, z + side * 6.16], [0.223, 4, 0.224])
  }
  masonry(m, root)
  return {
    root,
    tick: (time: number) => {
      tick(time)
      watch(time)
      float(time)
    },
  }
}

/** A narrow maintenance walk over the connecting channel. Each abutment
 * stays outside the pilotable water. Pipe saddles, flashing, parapets and
 * exposed cross braces share the steelwork draw. */
function towpath(parent: T.Group) {
  const { at, height: h, width: w, span: l } = ACCESS
  const m = new Model(),
    rand = randomStream(702)
  const foot = group(parent, [0, 0, 270 - at])
  const rail = 0x939793,
    web = 0x506965,
    cap = 0x708481
  const concrete = 0x8d8e85
  m.box(0x86867e, [0, h + 1.14, 0], [l + 0.5, 0.223, w])
  for (const s of [-1, 1]) {
    const z = s * (w / 2 - 0.235),
      end = (s * l) / 2
    m.box(web, [0, h + 0.526, z], [l, 1.034, 0.092])
    for (const dy of [0.043, 1.012]) m.box(cap, [0, h + dy, z], [l, 0.083, 0.392])
    for (let i = -11; i <= 11; i++) {
      const x = i * 1.5
      m.box(i % 6 === 0 ? 0x826e5d : cap, [x, h + 0.53, z + s * 0.095], [0.057, 1.026, 0.193])
      m.box(rail, [x, h + 1.833, s * 1.49], [0.059, 1.18, 0.058])
      m.box(rail, [x, h + 1.334, s * 1.49], [0.138, 0.16, 0.116])
      if (i < 11)
        for (let j = 1; j <= 7; j++)
          m.box(rail, [x + (j * 1.5) / 8, h + 1.85, s * 1.49], [0.021, 0.826, 0.021])
    }
    for (const dy of [1.424, 2.248, 2.433]) m.box(rail, [0, h + dy, s * 1.49], [l, 0.05, 0.066])
    m.box(concrete, [end, h * 0.5, -0.6], [1.92, h, 6.68])
    m.box(0xbebcaf, [end, h - 0.3, 0], [2.44, 0.6, 4.75])
    m.box(0x5d635e, [end, h - 0.112, z], [0.721, 0.36, 0.671])
    for (const dx of [-0.52, 0.52]) m.box(0x383835, [end + dx, 1.106, 2.84], [0.24, 2.7, 0.18])
    // Twin stair flights climb along the canal. Tread depth and rise in metres.
    for (let t = 0; t < 32; t++) {
      const y = h + 1.242 - t * 0.19
      m.box(t % 4 ? 0x8a8b83 : concrete, [end + s * 2.28, y - 0.13, -0.99 - t * 0.296], [2.61, 0.257, 0.335])
      if (t % 3 === 0)
        for (const q of [-1, 1])
          m.box(rail, [end + s * 2.28 + q * 1.23, y + 0.51, -0.99 - t * 0.296], [0.052, 1.08, 0.047])
    }
    for (const q of [-1, 1]) {
      const x = end + s * 2.28 + q * 1.23
      m.rod(rail, [x, h + 2.28, -0.99], [x, h + 2.28 - 6.08, -10.462], 0.042)
      m.rod(concrete, [x, h + 0.875, -0.99], [x, h + 0.875 - 6.08, -10.462], 0.174)
    }
    m.box(concrete, [end + s * 1.8, h + 0.959, 0.02], [3.35, 0.55, 2.98])
    m.box(steelGrey, [end + s * 3.26, h * 0.5, 0.046], [0.42, h + 1.468, 0.42])
    m.rod(steelGrey, [end + s * 3.26, h + 1.211, 0.046], [end + s * 3.26, h + 4.617, 0.046], 0.067)
    m.box(0xd9dbc9, [end + s * 3.26, h + 4.64, 0.046], [0.686, 0.14, 0.249])
  }
  for (let i = -5; i <= 5; i++) {
    const x = 3 * i
    m.box(web, [x, h + 0.63, 0], [0.153, 0.76, w - 0.51])
    for (const s of [-1, 1])
      if (i < 5) m.rod(web, [x, h + 0.183, s * 1.34], [x + 3, h + 0.183, -s * 1.34], 0.06)
  }
  m.rod(0x786b5a, [-l / 2, h + 0.3, 1.8], [l / 2, h + 0.3, 1.8], 0.139)
  for (let i = -5; i <= 5; i++) {
    const x = i * 3
    m.box(rail, [x, h + 0.282, 1.694], [0.093, 0.455, 0.666])
    m.box(0x524f45, [x + rand() * 1.82, h + 0.971, 1.418], [0.165, 0.141, 0.018])
  }
  bridgeHardware(foot, m)
  masonry(m, foot)
}

const steelGrey = 0x535e5a
function endStreet(parent: T.Group) {
  const r = randomStream(5264)
  const m = new Model(),
    grove = new Grove(r)
  // Run the residential street perpendicular to the home straight.
  const terrace = group(parent, [0, 0, 0], [0, PI / 2, 0])
  m.box(0x696d56, [15, 0.46, -42], [30, 1.08, 52])
  m.box(0x696d56, [15, 0.46, 24], [30, 1.08, 16])

  for (const x of [-61, -49, -37, -25, 26]) dwelling(m, 19.4 + r() * 2.36, 1, x, r, 1)
  for (const x of [-64, -42, -23, 23]) pole(m, 12.5, 1, x, x === -64 ? 22 : x === -42 ? 19 : 0, 11.32)
  // The service line drops to a conduit at each abutment. No open wires
  // across the navigation clearance.
  for (const x of [-23, 23]) {
    m.box(0x898f89, [11.13, 2.12, x], [0.8, 2.27, 1.96])
    for (let j = 0; j < 7; j++) m.box(0x4a4a43, [10.71, 1.39 + j * 0.06, x], [0.057, 0.023, 1.73])
    m.rod(0x656d68, [11.96, 1.3, x], [11.96, 10.7, x], 0.07)
  }
  for (const x of [-64, -61, -53, -49, -43, -38, -34, -30, -25, 26.5]) {
    grove.tree(3.4 + r() * 3.1, 1, x + r() * 1.9, 5.1 + r() * 8.79, r() < 0.68)
  }
  // Extending the two revetments by thirty metres brings them to the river cut.
  for (const s of [-1, 1]) {
    m.box(0x74766c, [15, 0.45, s * 16.13], [30, 1.1, 0.465])
    m.box(0xb5b5aa, [15, 1.021, s * 16.13], [30, 0.173, 0.57])
    for (let j = 0; j < 9; j++) m.box(0x383c3d, [j * 3.51 + 0.56, 0.32, s * 15.78], [0.42, 1.047, 0.254])
  }
  masonry(m, terrace)
  grove.build(terrace)
}

/** Standing and travelling shots use the same lens-scale architecture.
 * Tile coordinates are centred on each 60 m section. */
export function* fuchuBlock(parent: T.Group, tile: number) {
  if (tile === 4) {
    towpath(parent)
    endStreet(parent)
    yield
  }
  const rand = randomStream(1571 + tile * 93)
  for (const s of [-1, 1]) {
    const m = new Model()
    const grove = new Grove(rand)
    const edge = s > 0 ? 32 : -68
    const x = s * fuchuQuay(tile, s)
    if (tile >= 4) {
      const q = tile === 4 ? edge : x
      quay(m, q, 1.05, 0, 60, s)
      m.box(0x777862, [q + s * 42, 0.47, 0], [84, 1, 60])
    }
    const housing = x + s * (s === 1 && tile < 3 ? 36 : 16)
    const front = x + s * (s === 1 && tile < 3 ? 32 : 3.8)
    for (let j = 0; j < 12; j++) {
      const z = -28 + j * 5 + rand() * 2.7
      if (s === -1 && tile === 1 && z < -15) continue
      const h = 4.5 + rand() * 10.5
      grove.tree(front + s * rand() * 6, 0.81, z, h, rand() < 0.72)
    }

    yield
    for (let i = 0; i < 5; i++) dwelling(m, housing + s * rand() * 3, 0.92, i * 12 - 24, rand, s)
    for (let i = 0; i < 2; i++) {
      if (rand() > 0.37)
        apartment(m, housing + s * (22 + rand() * 16), 0.69, i * 31 - 15, rand, s, 3 + Math.floor(rand() * 4))
      pole(m, front + s * 8, 0.93, i * 30 - 15, 30)
    }
    masonry(m, parent)
    grove.build(parent)
  }
}
