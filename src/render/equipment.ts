import { Model, PI, TAU, type Vec } from './geometry'

const zinc = 0x9c9e95,
  iron = 0x414647,
  rubber = 0x1f2325,
  white = 0xe5e2d2,
  reflector = 0xdfae51

/** Two 2.2 m modules sit on low pontoons. The upper surface is a grating with
 * traction strips, white inlaid course markings and breakaway corner markers. */
export function trainingRamp(m: Model) {
  const pitch = 0.264
  const level = (z: number) => 0.514 - z * Math.tan(pitch)
  const bed: Vec = [pitch, 0, 0]
  const point = (x: number, z: number): Vec => [x, level(z) + 0.013, z]
  for (const s of [-1, 1]) {
    const x = s * 2.135
    m.round(0x373c40, [s * 1.775, -0.063, 0], [0.672, 0.396, 3.67], 0.167)
    m.rod(iron, [x, -0.07, 1.79], [x, -0.07, -1.813], 0.053)
    m.rod(zinc, [x, 0.012, 1.799], [x, 0.997, -1.81], 0.048)
    m.rod(rubber, [s * 2.224, 0.008, 1.813], [s * 2.224, 0.994, -1.83], 0.071, 0.071, 10)
    m.box(iron, [s * 1.077, 0.445, 0], [2.143, 0.094, 3.729], bed)
    for (let j = 0; j < 6; j++) {
      const z = 1.752 - j * 0.71
      if (j > 0) {
        m.rod(zinc, [x, 0.017, z], [x, level(z), z], 0.028, 0.028, 6)
        m.rod(iron, [x, 0.012, z + 0.696], [x, level(z), z], 0.032, 0.032, 6)
        m.rod(iron, [x, level(z) - 0.06, z], [0, level(z) - 0.06, z], 0.047, 0.047, 6)
      }
      m.cylinder(zinc, [x, level(z) + 0.049, z], 0.042, 0.043, 0.027, bed, 6)
    }
    for (let i = 0; i < 4; i++) {
      const z = 1.352 - 0.903 * i
      m.box(i % 2 ? 0x4a5358 : 0x50595b, [s * 1.053, level(z) - 0.014, z], [2.071, 0.029, 0.917], bed)
      m.box(zinc, [s * 1.052, level(z + 0.424), z + 0.424], [2.084, 0.012, 0.032], bed)
      for (const w of [0.152, 1.908]) {
        for (const d of [-0.39, 0.39])
          m.cylinder(zinc, [w * s, level(z + d) + 0.003, z + d], 0.022, 0.023, 0.01, bed, 6)
      }
      for (let j = 0; j < 9; j++) {
        const p = z + 0.356 - j * 0.093
        m.box(0x2e3537, [s * 1.059, level(p) + 0.003, p], [1.83, 0.006, 0.019], bed)
      }
    }
    for (let j = 0; j < 6; j++) {
      const z = 1.49 - j * 0.582
      m.box(j % 2 ? reflector : rubber, [s * 2.024, level(z) + 0.015, z], [0.119, 0.027, 0.581], bed)
    }
    m.rod(iron, [x, 0.087, -1.77], [x, 1.317, -1.77], 0.057, 0.046)
    m.cylinder(rubber, [x, 1.092, -1.77], 0.069, 0.07, 0.243)
    m.cylinder(white, [x, 1.223, -1.77], 0.06, 0.066, 0.093)
    m.cylinder(reflector, [x, 1.31, -1.77], 0.058, 0.061, 0.111)
    m.cylinder(zinc, [x, 1.379, -1.77], 0.06, 0.06, 0.031)
    for (const z of [-1.316, -0.286, 0.74]) {
      m.quad(white, point(0, z), point(s * 1.328, z + 0.484), point(s * 1.328, z + 0.669), point(0, z + 0.19))
    }
  }
  m.box(zinc, [0, 0.968, -1.797], [4.373, 0.112, 0.12])
  m.box(iron, [0, 0.444, 0], [0.067, 0.12, 3.74], bed)
  m.box(zinc, [0, 0.026, 1.793], [4.276, 0.049, 0.14], bed)
}

export function fuelCan(m: Model) {
  const enamel = 0x2d6449,
    wall = 0x294e39
  m.round(enamel, [0, -0.012, 0], [0.413, 0.472, 0.203], 0.034)
  for (const s of [-1, 1]) {
    m.round(wall, [0, 0.188 * s - 0.012, 0], [0.423, 0.019, 0.211], 0.008)
    m.rod(0x476e53, [-0.149, 0.132 * s - 0.018, 0.099], [0.149, -0.132 * s - 0.018, 0.099], 0.012)
    m.rod(0x34503c, [-0.149, 0.132 * s - 0.018, -0.099], [0.149, -0.132 * s - 0.018, -0.099], 0.012)
    m.hose(
      enamel,
      [
        [-0.181, 0.219, s * 0.042],
        [-0.162, 0.303, s * 0.042],
        [0.021, 0.303, s * 0.042],
        [0.081, 0.207, s * 0.042],
      ],
      0.017,
      12,
    )
  }
  m.cylinder(wall, [0.141, 0.24, 0], 0.062, 0.064, 0.058, [0, 0, -0.273])
  m.cylinder(rubber, [0.149, 0.266, 0], 0.063, 0.067, 0.041, [0, 0, -0.273], 18)
  m.torus(reflector, [0.155, 0.284, 0], 0.055, 0.008, [PI / 2, 0, -0.273], TAU, 20)
  // Stencilled petrol pump on both faces.
  for (const s of [-1, 1]) {
    const z = 0.111 * s
    m.round(0x214937, [0, -0.016, z], [0.217, 0.229, 0.008], 0.003)
    m.box(white, [s * -0.022, -0.017, z * 1.06], [0.102, 0.157, 0.01])
    m.box(wall, [s * -0.022, 0.019, z * 1.12], [0.072, 0.047, 0.007])
    m.box(white, [s * -0.022, -0.088, z * 1.06], [0.14, 0.019, 0.011])
    m.hose(
      white,
      [
        [0.024 * s, -0.016, z * 1.06],
        [0.052 * s, -0.023, z * 1.06],
        [0.073 * s, -0.063, z * 1.06],
        [0.079 * s, 0.025, z * 1.06],
        [0.057 * s, 0.048, z * 1.06],
      ],
      0.008,
    )
  }
}
