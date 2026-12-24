// Rebuild the west-facing elevation mesh from the four original elevation
// tiles. No HTTP or map service is required by the game at runtime.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { FUCHU, azimuth, rangeAt, sphereRadius } from '../src/render/foothills'
const { sin, cos, PI } = Math
const files = new Map<string, Buffer>()
const lat = (FUCHU.latitude * PI) / 180,
  lon = (FUCHU.longitude * PI) / 180
function sample(angle: number, distance: number) {
  const theta = angle - PI / 2
  const d = distance / sphereRadius
  const y = Math.asin(sin(lat) * cos(d) + cos(lat) * sin(d) * cos(theta))
  const x = lon + Math.atan2(sin(theta) * sin(d) * cos(lat), cos(d) - sin(lat) * sin(y))
  const north = (y * 180) / PI,
    east = (x * 180) / PI
  const a = Math.floor(north),
    b = Math.floor(east)
  const key = 'N' + a + 'E' + b
  if (!files.has(key)) {
    const source = gunzipSync(readFileSync('output/elevation/' + key + '.hgt.gz'))
    if (source.length !== 3601 * 3601 * 2) throw Error('Unexpected resolution for ' + key)
    files.set(key, source)
  }
  const iy = Math.round((1 + a - north) * 3600),
    ix = Math.round((east - b) * 3600)
  const height = files.get(key)!.readInt16BE((iy * 3601 + ix) * 2)
  return Math.max(0, height)
}
const { columns, rows } = FUCHU
const buffer = Buffer.alloc((columns + 1) * (rows + 1) * 2)
let peak = 0
for (let y = 0; y <= rows; y++) {
  const d = rangeAt(y),
    a = rangeAt(y - 0.5),
    b = rangeAt(y + 0.5)
  const samples = Math.ceil((b - a) / 51)
  const breadth = Math.ceil(((azimuth(1) - azimuth(0)) * d) / 61)
  for (let x = 0; x <= columns; x++) {
    // Retain the crest of each cell at long distances. Averaging the height
    // would flatten the ridges as the sample footprint approaches a kilometre.
    let height = 0
    for (let i = 0; i < samples; i++)
      for (let j = 0; j < breadth; j++)
        height = Math.max(
          height,
          sample(azimuth(x + (j + 0.5) / breadth - 0.5), a + ((b - a) * (i + 0.5)) / samples),
        )
    peak = Math.max(peak, height)
    buffer.writeUInt16LE(height, (y * (columns + 1) + x) * 2)
  }
}
console.log('Fuchu relief:', [...files.keys()], buffer.length, 'bytes, highest source sample:', peak, 'm')
mkdirSync('public/terrain', { recursive: true })
writeFileSync('public/terrain/fuchu.bin', buffer)
