import { Model, PI, TAU, type Vec } from './geometry'

type Finishes = { metal: Model; steel: Model; jacket: Model; rubber: Model }
const graphite = 0x343c41,
  steel = 0xc7c8c6,
  nickel = 0x979e9f,
  gunmetal = 0x5c6367,
  black = 0x151a1d
const bronze = 0xb18d5c,
  copper = 0x9a613f,
  ceramic = 0xd2d1c8,
  red = 0x98412f

// Open annuli, never a stack of opaque caps. The tips are separate from
// the sooty bore so glancing sun reaches the metal inside a nozzle.
function sleeve(
  m: Model,
  x: number,
  y: number,
  z: number,
  r: number,
  end: number,
  length: number,
  paint: number,
) {
  m.branch(paint, [x, y, z], [x, y, z + length], r, end, 32)
  const rim = z + length
  m.surface(steel, 32, 1, (u, v) => {
    const a = TAU * u,
      at = end - 0.004 * v
    return [x + at * Math.cos(a), y + at * Math.sin(a), rim]
  })
  m.branch(0x434346, [x, y, z], [x, y, rim], r - 0.003, end - 0.004, 32)
}

function vanes(m: Model, x: number, y: number, z: number, r: number, blades: number) {
  const p = (rad: number, angle: number, at: number): Vec => [
    x + rad * Math.cos(angle),
    y + rad * Math.sin(angle),
    z + at,
  ]
  m.rod(graphite, [x, y, z - 0.029], [x, y, z - 0.023], r, r, 24)
  for (let i = 0; i < blades; i++) {
    const a = (i * TAU) / blades
    m.quad(
      i % 2 ? gunmetal : nickel,
      p(0.22 * r, a, 0),
      p(r, a + 0.29, -0.004),
      p(r, a + 0.48, -0.017),
      p(0.22 * r, a + 0.29, -0.009),
    )
  }
  m.rod(nickel, [x, y, z - 0.017], [x, y, z + 0.009], r * 0.26, r * 0.22, 16)
  m.rod(steel, [x, y, z + 0.009], [x, y, z + 0.023], r * 0.22, r * 0.094, 16)
}

// Two slanted banks, four spark plug boots and four primaries per side.
// Plugs use the same centres as the cast bosses on the valve covers.
function cylinderBank(parts: Finishes, s: number, hue: number) {
  const { jacket, metal, rubber, steel: bolts } = parts
  const angle = -s * 0.44
  metal.round(nickel, [s * 0.207, 0.505, 1.308], [0.133, 0.239, 0.335], 0.017, [0, 0, angle])
  jacket.round(hue, [s * 0.253, 0.612, 1.308], [0.146, 0.078, 0.344], 0.022, [0, 0, angle])
  for (let i = 0; i < 4; i++) {
    const z = 1.188 + i * 0.08
    bolts.rod(steel, [s * 0.28, 0.573, z], [s * 0.313, 0.637, z], 0.017, 0.015, 12)
    rubber.hose(
      i === 0 ? red : graphite,
      [
        [s * 0.31, 0.63, z],
        [s * 0.317, 0.671, z],
        [s * 0.27, 0.698, z - 0.018],
        [s * 0.202, 0.632, 1.263 + i * 0.035],
      ],
      0.008,
      9,
    )
    metal.hose(
      i % 2 ? nickel : gunmetal,
      [
        [s * 0.251, 0.526, z],
        [s * 0.34, 0.482, z],
        [s * (0.322 - i * 0.006), 0.422, z + 0.079],
        [s * 0.26, 0.398, 1.472],
      ],
      0.019,
      10,
    )
  }
  for (const offset of [-0.142, 0.142])
    bolts.rod(steel, [s * 0.224, 0.65, 1.308 + offset], [s * 0.231, 0.664, 1.308 + offset], 0.006, 0.006, 6)
  metal.rod(gunmetal, [s * 0.259, 0.4, 1.319], [s * 0.268, 0.402, 1.54], 0.057, 0.062, 20)
  sleeve(metal, 0.268 * s, 0.402, 1.534, 0.063, 0.054, 0.077, nickel)
  metal.torus(steel, [0.268 * s, 0.402, 1.561], 0.061, 0.004, undefined, TAU, 18)
}

// Articulated nozzle petals of the turbine, then a diverging ceramic bell
// and finally a set of insulated annular coils on the later machines.
function nozzle(parts: Finishes, s: number, kit: number, hue: number) {
  const { jacket, metal, rubber, steel: bolts } = parts
  const rocket = kit === 4,
    coils = kit >= 5,
    x = s * (coils ? 0.26 : 0.239),
    y = coils ? 0.465 : 0.441
  const r = coils ? 0.104 : rocket ? 0.09 : 0.079
  const lip = coils ? 1.662 : rocket ? 1.681 : 1.638
  const polar = (rad: number, a: number, z: number): Vec => [x + rad * Math.cos(a), y + rad * Math.sin(a), z]
  const shroud = coils ? ceramic : hue
  jacket.rod(shroud, [x, y, 1.099], [x, y, 1.429], r * 0.88, r * 1.083, 32)
  metal.rod(gunmetal, [x, y, 1.417], [x, y, 1.473], r * 1.11, r * 0.91, 32)
  metal.rod(0x292b2d, [x, y, 1.472], [x, y, lip - 0.079], r * 0.79, r * 0.744, 32)
  // A narrow feed line and a clamped pressure vessel ride above each unit.
  const ty = y + r + 0.054
  jacket.rod(shroud, [x, ty, 1.166], [x, ty, 1.437], 0.048, 0.048, 20)
  metal.orb(nickel, [x, ty, 1.437], [0.048, 0.048, 0.034], undefined, 14)
  for (const pz of [1.214, 1.401]) metal.rod(gunmetal, [x, ty, pz], [x, ty, pz + 0.018], 0.052, 0.052, 20)
  metal.hose(
    kit >= 4 ? bronze : nickel,
    [
      [x, ty, 1.466],
      [x, ty, 1.511],
      [x + s * 0.046, ty - 0.01, 1.532],
      [x + s * 0.079, y + 0.049, 1.479],
    ],
    0.008,
    11,
  )
  const portX = x + s * 0.079
  metal.rod(nickel, [portX, y + 0.049, 1.446], [portX, y + 0.049, 1.488], 0.014, 0.014, 6)
  metal.rod(gunmetal, [portX, y + 0.049, 1.46], [portX, y + 0.049, 1.471], 0.016, 0.016, 10)
  rubber.hose(
    graphite,
    [
      [x, ty, 1.167],
      [x, ty + 0.01, 1.113],
      [s * 0.125, 0.624, 1.115],
      [s * 0.146, 0.47, 1.245],
    ],
    0.012,
    9,
  )
  for (const z of [1.183, 1.352, 1.413]) {
    metal.torus(nickel, [x, y, z], r * (z > 1.35 ? 1.073 : 0.954), 0.007, undefined, TAU, 24)
  }
  if (rocket) {
    // A smooth diverging wall with an oxidised throat, reinforced along
    // the outside by cooling pipes. The inner lip is visible in rear view.
    for (const inside of [false, true])
      metal.surface(inside ? 0x6d5d56 : 0xab8e76, 32, 10, (u, v) => {
        const radius = r * (0.48 + 0.62 * v ** 1.69) - (inside ? 0.004 : 0)
        return polar(radius, u * TAU, 1.489 + v * (lip - 1.489))
      })
    for (let j = 0; j < 12; j++) {
      const a = (TAU * j) / 12
      metal.hose(bronze, [polar(0.051, a, 1.471), polar(0.059, a, 1.574), polar(0.099, a, lip)], 0.003, 5)
    }
    metal.torus(steel, [x, y, lip], r * 1.08, 0.0038, undefined, TAU, 28)
    return
  }
  const petals = coils ? 12 : 16
  vanes(metal, x, y, lip - 0.044, r * 0.77, 17)
  sleeve(metal, x, y, lip - 0.087, r * 0.93, r * 0.77, 0.087, gunmetal)
  for (let j = 0; j < petals; j++) {
    const a = (j * TAU) / petals,
      h = (TAU / petals) * 0.947
    const front = lip - 0.129
    const c = coils ? (j % 3 ? nickel : ceramic) : j % 2 ? 0x818789 : 0xa8a39b
    metal.quad(
      c,
      polar(r * 1.106, a, front),
      polar(r * 1.106, a + h, front),
      polar(r * 0.862, a + h + 0.023, lip),
      polar(r * 0.862, a + 0.023, lip),
    )
    metal.quad(
      gunmetal,
      polar(r * 0.862, a + 0.023, lip),
      polar(r * 0.862, a + h + 0.023, lip),
      polar(r * 0.768, a + h + 0.023, lip),
      polar(r * 0.768, a + 0.023, lip),
    )
    if (j % 2)
      bolts.rod(
        steel,
        polar(r * 1.055, a + h / 2, front + 0.007),
        polar(r * 0.962, a + h / 2, lip - 0.037),
        0.004,
        0.005,
        6,
      )
  }
  metal.torus(nickel, [x, y, lip - 0.126], r * 1.091, 0.007, undefined, TAU, 26)
  if (!coils) return
  for (let j = 0; j < 3; j++) {
    const z = lip - 0.174 + 0.019 * j
    metal.torus(j % 2 ? gunmetal : copper, [x, y, z], r * 1.146, 0.009, undefined, TAU, 32)
  }
  for (let j = 0; j < 6; j++) {
    const a = (TAU * j) / 6
    const base = polar(r * 1.179, a, lip - 0.158)
    jacket.box(kit >= 6 ? hue : ceramic, base, [0.022, 0.031, 0.102], [0, 0, a])
    bolts.rod(steel, polar(r * 1.179, a, lip - 0.109), polar(r * 1.179, a, lip - 0.101), 0.007, 0.007, 6)
  }
  if (kit >= 6) {
    const radius = r * (kit >= 7 ? 1.32 : 1.23)
    const segments = kit >= 7 ? 8 : 4
    for (let i = 0; i < segments; i++) {
      const start = (TAU * i) / segments + 0.046
      const arc = TAU / segments - 0.092
      for (let n = 0; n < 2; n++)
        metal.torus(
          n ? nickel : bronze,
          [x, y, lip - 0.032 + n * 0.021],
          radius,
          0.008,
          [0, 0, start],
          arc,
          9,
        )
      bolts.rod(
        steel,
        polar(r * 1.15, start, lip - 0.113),
        polar(radius, start, lip - 0.009),
        0.008,
        0.006,
        8,
      )
    }
  }
}

// The casings, clamps and ceramic insulation share the original four
// surface batches. Even the upper kits add no render submissions.
export function powerhead(parts: Finishes, kit: number, hue: number) {
  const { metal, rubber, jacket, steel: bolts } = parts
  for (const s of [-1, 1]) {
    if (kit === 1) {
      const x = s * 0.186
      metal.rod(gunmetal, [x, 0.407, 1.28], [x, 0.407, 1.527], 0.035, 0.045, 20)
      sleeve(metal, x, 0.407, 1.523, 0.044, 0.041, 0.069, nickel)
      for (let j = 0; j < 3; j++)
        metal.torus(j ? graphite : bronze, [x, 0.407, 1.568 - j * 0.031], 0.044, 0.004, undefined, TAU, 16)
    } else if (kit === 2) cylinderBank(parts, s, hue)
    else if (kit >= 3) nozzle(parts, s, kit, hue)
  }
  if (kit < 3) {
    // Rope starter grip, oxidized ferrule and milled ventilation slots.
    const a = -0.216
    rubber.round(black, [0.093, 0.629, 1.539], [0.135, 0.039, 0.029], 0.011, [0, a, 0])
    metal.rod(nickel, [0.073, 0.629, 1.473], [0.093, 0.629, 1.535], 0.011, 0.014, 12)
    for (let i = 0; i < 9; i++) {
      const t = (TAU * i) / 9
      rubber.box(
        graphite,
        [0.094 * Math.cos(t), 0.713, 1.327 + 0.094 * Math.sin(t)],
        [0.045, 0.006, 0.012],
        [0, -t, 0.046],
      )
    }
    return
  }
  // Caged impeller above the reduction gear. Slots and blades have real
  // depth, including the shadow cast by the transverse retaining bars.
  const top = kit >= 5 ? 0.792 : 0.755
  metal.cylinder(nickel, [0, 0.725, 1.327], 0.149, 0.156, 0.054, undefined, 36)
  rubber.cylinder(black, [0, top - 0.034, 1.327], 0.136, 0.136, 0.018, undefined, 36)
  jacket.torus(hue, [0, top - 0.021, 1.327], 0.141, 0.016, [PI / 2, 0, 0], TAU, 36)
  const p = (r: number, a: number, y: number): Vec => [r * Math.cos(a), y, 1.327 + r * Math.sin(a)]
  for (let i = 0; i < 19; i++) {
    const a = (i * TAU) / 19
    metal.quad(
      i % 2 ? nickel : gunmetal,
      p(0.034, a, top - 0.012),
      p(0.135, a + 0.35, top - 0.013),
      p(0.135, a + 0.6, top - 0.025),
      p(0.034, a + 0.33, top - 0.024),
    )
  }
  for (let j = 0; j < 3; j++)
    metal.rod(nickel, p(0.132, (j * PI) / 3, top), p(-0.132, (j * PI) / 3, top), 0.004, 0.004, 8)
  bolts.cylinder(steel, [0, top - 0.008, 1.327], 0.022, 0.039, 0.034, undefined, 12)
  bolts.cylinder(graphite, [0, top + 0.011, 1.327], 0.011, 0.011, 0.009, undefined, 6)
  if (kit >= 5) {
    metal.torus(bronze, [0, 0.749, 1.327], 0.154, 0.008, [PI / 2, 0, 0], TAU, 36)
    for (let k = 0; k < 6; k++)
      jacket.box(ceramic, p(0.147, (k * PI) / 3, top - 0.018), [0.029, 0.071, 0.047], [0, (-k * PI) / 3, 0])
  }
}
