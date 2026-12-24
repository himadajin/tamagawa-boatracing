import { Vector4 } from 'three'
import { smooth } from '../game/math'

// Deep-water dispersion for the free surface. Airy components have different
// bearings and phases; the longest two build up only in unsheltered water.
// Match this count and the far-field taper in water.vert.
const components = [
  // wavelength [m], bearing [rad] from +z, amplitude [m], initial phase [rad]
  [34.4, 0.309, 0.097, 1.97],
  [21.8, -0.637, 0.083, 4.68],
  [14.6, 0.552, 0.066, 0.53],
  [9.43, 2.889, 0.054, 5.62],
  [6.74, -0.831, 0.031, 2.86],
  [4.86, 0.239, 0.023, 1.81],
  [3.12, 2.773, 0.014, 0.29],
  [1.88, 1.038, 0.008, 4.416],
].map(([length, angle, height, phase]) => {
  const k = (2 * Math.PI) / length
  return { x: k * Math.sin(angle), z: k * Math.cos(angle), rate: Math.sqrt(9.81 * k), height, phase }
})

export class WaveSpectrum {
  readonly trains = components.map((v) => new Vector4(v.x, v.z, 0, v.phase))
  advance(time: number, travel: number, wind: number) {
    const offshore = smooth((wind - 0.52) / 1.14)
    for (let i = 0; i < components.length; i++) {
      const q = components[i]
      const amplitude = wind * wind * q.height * (i < 2 ? offshore : i < 4 ? 0.81 + 0.19 * offshore : 1)
      // Reduce the phase before sending it to a 32-bit GPU uniform on long runs.
      const phase = (q.phase - q.rate * time - travel * q.z) % (2 * Math.PI)
      this.trains[i].set(q.x, q.z, amplitude, phase)
    }
  }
  height(x: number, z: number) {
    let h = 0
    const far = 1 - smooth((Math.abs(z) - 42) / 218)
    if (!far) return 0
    const short = 1 - smooth((Math.abs(z) - 18) / 63)
    for (let i = 0; i < this.trains.length; i++) {
      const wave = this.trains[i]
      h += wave.z * Math.sin(wave.x * x + wave.y * z + wave.w) * (i < 4 ? far : short)
    }
    return h
  }
}
