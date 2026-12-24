// Repack the public HEASARC BSC5P VOTable for the sphere renderer.
// TAP query and column order are in public/licenses/environment.txt.
import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { magnitudeRange, recordBytes } from '../src/render/catalog'
const source = readFileSync(process.argv[2] ?? 'output/astronomy/BSC5P.xml', 'utf8')
const stream = source.match(/<STREAM encoding="base64">([\s\S]*?)<\/STREAM>/)?.[1]
assert(stream, 'Expected a binary VOTable')
const fields = Array.from(source.matchAll(/<FIELD [^>]*name="([^"]+)"/g), (m) => m[1])
assert.deepEqual(fields, ['hr', 'ra', 'dec', 'vmag', 'bv_color', 'parallax'])
const bytes = Buffer.from(stream, 'base64')
assert.equal(bytes.length, 9096 * 30)
const output = Buffer.alloc((bytes.length / 30) * recordBytes)
function quantise(n: number, max: number) {
  return Math.round(Math.max(0, Math.min(1, n)) * max)
}
for (let i = 0; i < bytes.length / 30; i++) {
  const row = 30 * i,
    j = i * recordBytes
  const ra = bytes.readDoubleBE(row + 2),
    dec = bytes.readDoubleBE(row + 10)
  const mag = bytes.readFloatBE(row + 18),
    bv = bytes.readFloatBE(row + 22)
  assert(ra >= 0 && ra < 360 && dec >= -90 && dec <= 90 && Number.isFinite(mag))
  output.writeUInt16LE(quantise(ra / 360, 65535), j)
  output.writeUInt16LE(quantise((dec + 90) / 180, 65535), j + 2)
  output.writeUInt8(
    1 + quantise((magnitudeRange[1] - mag) / (magnitudeRange[1] - magnitudeRange[0]), 254),
    j + 4,
  )
  output.writeUInt8(quantise(((Number.isFinite(bv) ? bv : 0.5) + 0.4) / 2.6, 255), j + 5)
}
writeFileSync('public/surfaces/bsc5p.bin', output)
console.log(output.length, 'bytes')
