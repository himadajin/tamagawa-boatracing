import { DataTexture, MathUtils, Matrix3, NearestFilter, Vector3 } from 'three'
const { sin, cos, PI } = Math
const rad = MathUtils.degToRad
export const magnitudeRange = [-1.5, 8]
export const recordBytes = 6
// Rotations from the camera's orientation in the game to equatorial J2000.
// In an observer's sky east is on the left, north is above the target.
export function equatorial(center: Vector3, ra: number, dec: number, roll: number) {
  const west = new Vector3(-center.z, 0, center.x).normalize()
  const up = new Vector3().crossVectors(west, center).applyAxisAngle(center, rad(roll))
  const pole = up.multiplyScalar(cos(rad(dec))).addScaledVector(center, sin(rad(dec)))
  const east = new Vector3().crossVectors(pole, center).normalize()
  const front = new Vector3().crossVectors(east, pole)
  const x = front
    .clone()
    .multiplyScalar(cos(rad(ra)))
    .addScaledVector(east, -sin(rad(ra)))
  const y = front.multiplyScalar(sin(rad(ra))).addScaledVector(east, cos(rad(ra)))
  return new Matrix3().set(x.x, x.y, x.z, y.x, y.y, y.z, pole.x, pole.y, pole.z)
}
export function celestial(ra: number, dec: number) {
  return new Vector3(cos(rad(dec)) * cos(rad(ra)), cos(rad(dec)) * sin(rad(ra)), sin(rad(dec)))
}
export const galacticPole = celestial(192.85948, 27.12825)

export function starRecords(bytes: Uint8Array) {
  if (!bytes.length || bytes.length % recordBytes) throw Error('Invalid stellar catalog')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const rows = []
  for (let i = 0; i < bytes.length; i += recordBytes) {
    rows.push({
      ra: view.getUint16(i, true) / 65535,
      dec: view.getUint16(i + 2, true) / 65535,
      brightness: bytes[i + 4],
      colour: bytes[i + 5],
    })
  }
  return rows
}
// Sparse directional search table. A texel stores the offset to the dominant
// nearby star, never its rendered colour. A lens ray therefore selects a point
// on the sphere before magnification and the point spread function are applied.
export function starGrid(bytes: Uint8Array, economy: boolean) {
  const w = economy ? 512 : 1024,
    h = w / 2
  const d = new Uint8Array(w * h * 4)
  for (const row of starRecords(bytes)) {
    const a = row.ra * w,
      b = row.dec * h
    const metric = cos((row.dec - 0.5) * PI)
    if (economy && row.brightness < 46) continue
    for (let j = Math.floor(b) - 1; j <= Math.floor(b) + 1; j++) {
      if (j < 0 || j >= h) continue
      for (let i = Math.floor(a) - 1; i <= Math.floor(a) + 1; i++) {
        const offset = 4 * (j * w + ((i + w) % w))
        const dx = a - i - 0.5,
          dy = b - j - 0.5
        if (d[offset + 2]) {
          const ox = (d[offset] / 255 - 0.5) * 3,
            oy = (d[offset + 1] / 255 - 0.5) * 3
          const weight = (dx * dx - ox * ox) * metric * metric + dy * dy - oy * oy
          if (weight > (row.brightness - d[offset + 2]) * 0.00268) continue
        }
        d[offset] = Math.round((dx / 3 + 0.5) * 255)
        d[offset + 1] = Math.round((dy / 3 + 0.5) * 255)
        d[offset + 2] = row.brightness
        d[offset + 3] = row.colour
      }
    }
  }
  const tex = new DataTexture(d, w, h)
  tex.minFilter = tex.magFilter = NearestFilter
  tex.needsUpdate = true
  return tex
}
