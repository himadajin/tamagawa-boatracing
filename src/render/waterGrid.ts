import { BufferAttribute, BufferGeometry } from 'three'

// Sub-decimetre water near the cockpit. Give more of the longitudinal
// budget to the approaching wakes than to the patch behind the camera.
// Use a continuous mapping so there is no LOD boundary across a crest.
// All three resolutions share both axes and stay inside a 16-bit index.
const across = 224
const fore = 180
const aft = 108
const rows = fore + aft
const columns = across + 1
const sections = { high: 1, medium: 2, low: 4 }
const cells = across * rows * 6
export class WaterGrid extends BufferGeometry {
  private offsets = { high: 0, medium: cells, low: cells + cells / 4 }
  constructor() {
    super()
    const vertices = new Float32Array(columns * (rows + 1) * 3)
    const x = new Float32Array(columns)
    for (let i = 0; i < columns; i++) {
      const u = (i * 2) / across - 1
      x[i] = u * (8.5 + 3.8 * u * u + 60 * Math.abs(u) ** 7 + 1180 * Math.abs(u) ** 15)
    }
    for (let j = 0; j <= rows; j++) {
      const u = j < fore ? (j - fore) / fore : (j - fore) / aft
      const z =
        j < fore
          ? u * (14 + 25 * u * u + 112 * Math.abs(u) ** 7 + 1126 * u ** 16)
          : u * (7 + 13 * u * u + 64 * u ** 7 + 1193 * u ** 15)
      for (let i = 0; i < columns; i++) {
        const k = 3 * (j * columns + i)
        vertices[k] = x[i]
        vertices[k + 2] = z
      }
    }
    const index = new Uint16Array(cells + cells / 4 + cells / 16)
    let p = 0
    for (const step of Object.values(sections)) {
      const stride = step * columns
      for (let j = 0; j < rows; j += step)
        for (let i = 0; i < across; i += step) {
          const a = i + j * columns
          index[p++] = a
          index[p++] = a + stride
          index[p++] = a + step
          index[p++] = a + stride
          index[p++] = a + stride + step
          index[p++] = a + step
        }
    }
    this.setAttribute('position', new BufferAttribute(vertices, 3))
    this.setIndex(new BufferAttribute(index, 1))
    this.select('medium')
  }
  select(quality: keyof typeof sections) {
    this.setDrawRange(this.offsets[quality], cells / sections[quality] ** 2)
  }
}
