// PS1P01.TAB is the Voyager 2 PPS delta Sco occultation at 5 km sampling.
// Read columns 1 (radius, km) and 4 (normal optical depth). See the
// instrument label and data-use notes in public/licenses/environment.txt.
import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { ringProfile, encodeOpacity } from '../src/render/ringProfile'
const { inner, outer, bins } = ringProfile
const source = readFileSync(process.argv[2] ?? 'output/astronomy/PS1P01.TAB', 'ascii')
const lines = source.trim().split(/\r?\n/)
assert.equal(lines.length, (outer - inner) / 5 + 1)
const sum = new Float64Array(bins),
  coverage = new Float64Array(bins)
const width = (outer - inner) / bins
for (const [i, row] of lines.entries()) {
  const [r, , , tau] = row.split(',').map(Number)
  assert.equal(r, inner + i * 5)
  assert(Number.isFinite(tau) && tau >= -1 && tau <= 99)
  // Average transmission over the exact overlap, not depth. PPS reports
  // 99 for a saturated, opaque line of sight. A clear channel is zero.
  const lo = Math.max(0, (r - 2.5 - inner) / width),
    hi = Math.min(bins, (r + 2.5 - inner) / width)
  const opacity = encodeOpacity(tau)
  for (let j = Math.floor(lo); j < hi; j++) {
    const length = Math.min(j + 1, hi) - Math.max(j, lo)
    coverage[j] += length
    sum[j] += length * opacity
  }
}
const compact = Uint8Array.from(sum, (value, j) => {
  assert(Math.abs(coverage[j] - 1) < 1e-9)
  return Math.round(255 * value)
})
writeFileSync('public/surfaces/saturn.bin', compact)
console.log(compact.byteLength, 'bytes;', width.toFixed(3), 'km per bin')
