// The Fuchu straight faces west, with the main stand on the north (right)
// bank. Raster coordinates are distances from the water in metres. The
// station height and elevation samples both use mean sea level as the datum.
export const FUCHU = {
  latitude: 35.65794,
  longitude: 139.49704,
  level: 40,
  columns: 572,
  rows: 100,
  span: (100 * Math.PI) / 180,
  nearest: 1820,
  farthest: 86200,
}
export const sphereRadius = 6_371_000
export const azimuth = (column: number) => (column / FUCHU.columns - 0.5) * FUCHU.span
export const rangeAt = (row: number) => FUCHU.nearest * (FUCHU.farthest / FUCHU.nearest) ** (row / FUCHU.rows)
export const groundAt = (height: number, d: number) =>
  height - FUCHU.level - 2 * sphereRadius * Math.sin(d / (2 * sphereRadius)) ** 2
