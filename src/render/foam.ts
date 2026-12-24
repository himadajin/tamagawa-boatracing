import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGFormat } from 'three'
import { randomStream, clamp } from '../game/math'

// A patch of drained foam. The two nearest bubbles delimit the film.
// R is the bright curved edge of a bubble, G is its entrained air.
// The shader pulls this field into irregular strings along the wake.
// Two 8-bit channels, mipmapped once, reuse the same patch at every scale.
export function foamFilm() {
  const random = randomStream(42141)
  const size = 256,
    cells = 32
  const data = new Uint8Array(size * size * 2)
  const x = new Float32Array(cells * cells),
    y = new Float32Array(x.length),
    air = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) {
    x[i] = random() * 0.96 + 0.02
    y[i] = random() * 0.96 + 0.02
    air[i] = random()
  }
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const a = ((i + 0.5) * cells) / size,
        b = ((j + 0.5) * cells) / size
      const ix = Math.floor(a),
        iy = Math.floor(b)
      let nearest = 10,
        other = 10,
        s = 0
      for (let h = iy - 1; h <= iy + 1; h++)
        for (let k = ix - 1; k <= ix + 1; k++) {
          const n = (k & (cells - 1)) + (h & (cells - 1)) * cells
          const dx = a - (x[n] + k),
            dy = b - (y[n] + h)
          const d = dx * dx + dy * dy
          if (d < nearest) {
            other = nearest
            nearest = d
            s = n
          } else if (d < other) other = d
        }
      const wall = Math.sqrt(other) - Math.sqrt(nearest)
      const film = 1 - clamp((wall - 0.024) * 2.29)
      const p = (i + j * size) * 2
      data[p] = 255 * film * film
      data[p + 1] = 255 * clamp(air[s] * (1 - 0.41 * film) + 0.25 * film)
    }
  const tex = new DataTexture(data, size, size, RGFormat)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}
