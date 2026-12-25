import { Model, PI, TAU } from './geometry'

const foil = 0xd9a13a,
  bright = 0xf1cb6e,
  white = 0xe8e6dd,
  dark = 0x24292d,
  cell = 0x1d3566,
  steel = 0xa7adad

/** A long lost deep-space probe wrapped in gold foil, with its dish turned back towards Earth. */
export function probe(m: Model) {
  const y = 0.72
  // Ten-sided equipment bay with a crumpled thermal blanket.
  m.surface(foil, 40, 10, (u, v) => {
    const a = Math.round(u * 10) / 10
    const mixed = (a * 0.72 + u * 0.28) * TAU
    const r = 0.52 + 0.014 * Math.sin(u * 91 + v * 17) + 0.012 * Math.sin(v * 41 - u * 33)
    return [r * Math.cos(mixed), y + r * Math.sin(mixed), 0.62 - 0.74 * v]
  })
  for (const z of [0.62, -0.12]) m.cylinder(bright, [0, y, z], 0.51, 0.51, 0.02, [PI / 2, 0, 0], 10)
  // High-gain dish facing the chasing boat, with its feed on three struts.
  m.surface(white, 36, 10, (u, v) => {
    const r = 0.86 * v
    return [r * Math.cos(u * TAU), y + 0.16 + r * Math.sin(u * TAU), 0.78 + 0.3 * v * v]
  })
  m.torus(0xb8b7b0, [0, y + 0.16, 1.08], 0.86, 0.018, undefined, TAU, 40)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + PI / 2
    m.rod(
      dark,
      [0.74 * Math.cos(a), y + 0.16 + 0.74 * Math.sin(a), 1.02],
      [0.05 * Math.cos(a), y + 0.16 + 0.05 * Math.sin(a), 1.36],
      0.012,
    )
  }
  m.cylinder(foil, [0, y + 0.16, 1.36], 0.075, 0.1, 0.12, [PI / 2, 0, 0], 16)
  // Solar wings on a common spar.
  for (const side of [-1, 1]) {
    m.rod(dark, [side * 0.45, y - 0.1, 0.2], [side * 1.0, y - 0.1, 0.2], 0.03)
    for (let i = 0; i < 2; i++) {
      const x = side * (1.02 + i * 0.35)
      m.box(cell, [x, y - 0.1, 0.2], [0.32, 0.024, 1.5], [0.32, 0, 0])
      m.box(bright, [x, y - 0.1, 0.2], [0.335, 0.014, 1.52], [0.32, 0, 0])
      for (let j = -2; j <= 2; j++)
        m.box(0x7d8fae, [x, y - 0.086 - 0.31 * 0.27 * j, 0.2 + 0.26 * j], [0.32, 0.016, 0.012], [0.32, 0, 0])
    }
  }
  // Instrument boom, magnetometer and the golden disc on the side of the bay.
  m.rod(steel, [0, y + 0.45, 0.1], [0.38, y + 1.12, -0.7], 0.018, 0.012)
  m.box(foil, [0.38, y + 1.12, -0.7], [0.16, 0.2, 0.16])
  m.rod(steel, [0, y - 0.45, 0], [-0.4, y - 0.72, -1.2], 0.014, 0.009)
  for (const side of [-1, 1])
    m.cylinder(bright, [side * 0.527, y + 0.1, 0.3], 0.2, 0.2, 0.02, [0, 0, PI / 2], 28)
}
