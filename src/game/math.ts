export const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x))
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
export const approach = (a: number, b: number, decay: number, dt: number) =>
  mix(a, b, 1 - Math.exp(-decay * dt))
export const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))

/** Deterministic course and scenery generation. The renderer never consumes the game's RNG. */
export function randomStream(seed: number) {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let n = Math.imul(state ^ (state >>> 15), 1 | state)
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}
