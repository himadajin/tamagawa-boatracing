import { randomStream } from '../game/math'

/** One periodic patch of short wind waves. Draw independent phase and energy
 * in frequency space, not on a square lattice of interpolated heights. The GPU
 * advects this tile in four directions at different physical wavelengths. */
export function shortWaves(size: number) {
  const random = randomStream(3513)
  const count = size * size
  const real = new Float32Array(count),
    imag = new Float32Array(count)
  const angle = (2 * Math.PI) / size
  const sine = Float32Array.from({ length: size }, (_, k) => Math.sin(k * angle))
  const cos = Float32Array.from({ length: size }, (_, k) => Math.cos(k * angle))
  for (let y = 0; y < size; y++) {
    const ky = y < size / 2 ? y : y - size
    for (let x = 0; x < size; x++) {
      const kx = x < size / 2 ? x : x - size
      const k2 = kx * kx + ky * ky
      if (!k2 || k2 >= size * size * 0.226) continue
      // Directional k^-4 height spectrum, with both the long end (already
      // displaced by the mesh) and the sub-texel capillary tail suppressed.
      const density = (0.53 + (0.47 * ky * ky) / k2) * Math.exp(-17 / k2 - 0.00024 * k2)
      const energy = Math.sqrt(-Math.log(Math.max(1e-8, random())) * density) / k2
      const phase = Math.floor(random() * size)
      real[y * size + x] = energy * cos[phase]
      imag[y * size + x] = energy * sine[phase]
    }
  }
  // In-place separable inverse FFT. The real part of the random complex
  // field is itself a real Gaussian field, scaled to unit variance below.
  function transform(base: number, step: number) {
    for (let i = 1, j = 0; i < size; i++) {
      let k = size >> 1
      while (j & k) {
        j ^= k
        k >>= 1
      }
      j |= k
      if (j <= i) continue
      const a = base + i * step,
        b = base + j * step
      const u = real[a],
        v = imag[a]
      real[a] = real[b]
      imag[a] = imag[b]
      real[b] = u
      imag[b] = v
    }
    for (let length = 2; length <= size; length *= 2) {
      const half = length >> 1,
        delta = size / length
      for (let i = 0; i < size; i += length) {
        for (let j = 0; j < half; j++) {
          const a = base + (i + j) * step,
            b = a + step * half
          const c = cos[j * delta],
            s = sine[j * delta]
          const u = c * real[b] - s * imag[b],
            v = s * real[b] + c * imag[b]
          real[b] = real[a] - u
          imag[b] = imag[a] - v
          real[a] += u
          imag[a] += v
        }
      }
    }
  }
  for (let i = 0; i < size; i++) transform(i * size, 1)
  for (let i = 0; i < size; i++) transform(i, size)

  const mask = size - 1
  let slope = 0,
    height = 0
  const dx = new Float32Array(count),
    dy = new Float32Array(count)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      dx[i] = real[y * size + ((x - 1) & mask)] - real[y * size + ((x + 1) & mask)]
      dy[i] = real[((y - 1) & mask) * size + x] - real[((y + 1) & mask) * size + x]
      height += real[i] * real[i]
      slope += dx[i] * dx[i] + dy[i] * dy[i]
    }
  }
  const f = Math.sqrt((2 * count) / slope),
    h = Math.sqrt(count / height)
  for (let i = 0; i < count; i++) {
    dx[i] *= f
    dy[i] *= f
    real[i] *= h
  }
  return { dx, dy, height: real }
}
