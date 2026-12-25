import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { brotliDecompressSync } from 'node:zlib'

const CMAP = 0

/** Code points covered by a WOFF2 font, read from its character map. */
function coverage(font: Buffer) {
  let at = 48,
    offset = 0
  const base128 = () => {
    let value = 0
    for (;;) {
      const byte = font[at++]
      value = value * 128 + (byte & 127)
      if (byte < 128) return value
    }
  }
  let map: Buffer | undefined
  const data = brotliDecompressSync(font.subarray(font.length - trailing(font)))
  for (let i = 0; i < font.readUInt16BE(12); i++) {
    const flags = font[at++]
    const tag = flags & 63,
      version = flags >> 6
    if (tag === 63) at += 4
    const original = base128()
    // Outlines (10) and their index (11) are transformed unless marked otherwise, all others the reverse.
    const transformed = tag === 10 || tag === 11 ? version !== 3 : version !== 0
    const length = transformed ? base128() : original
    if (tag === CMAP) map = data.subarray(offset, offset + length)
    offset += length
  }
  assert(map, 'cmap')
  const chars = new Set<number>()
  const add = (from: number, to: number) => {
    for (let c = from; c <= to; c++) chars.add(c)
  }
  for (let i = 0; i < map.readUInt16BE(2); i++) {
    const table = map.subarray(map.readUInt32BE(8 + i * 8))
    const format = table.readUInt16BE(0)
    if (format === 12)
      for (let g = 0; g < table.readUInt32BE(12); g++)
        add(table.readUInt32BE(16 + g * 12), table.readUInt32BE(20 + g * 12))
    else if (format === 4) {
      const size = table.readUInt16BE(6)
      for (let k = 0; k < size; k += 2) add(table.readUInt16BE(16 + size + k), table.readUInt16BE(14 + k))
    }
  }
  return chars
}
/** The compressed block starts right after the table directory, so walk past it first. */
function trailing(font: Buffer) {
  let at = 48
  const skip = () => {
    while (font[at++] > 127);
  }
  for (let i = 0; i < font.readUInt16BE(12); i++) {
    const flags = font[at++]
    const tag = flags & 63
    if (tag === 63) at += 4
    skip()
    if (tag === 10 || tag === 11 ? flags >> 6 !== 3 : flags >> 6 !== 0) skip()
  }
  return font.length - at
}

test('画面に出る文字が、同梱の日本語フォントにすべて入っている', () => {
  const chars = coverage(readFileSync('src/ui/tamagawa-jp.woff2'))
  assert(chars.has('多'.codePointAt(0)!) && !chars.has('龘'.codePointAt(0)!))
  const sources = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts') || f.endsWith('.css'))
    .map((f) => 'src/' + f)
  const missing = new Set<string>()
  for (const file of ['index.html', ...sources])
    for (const c of readFileSync(file, 'utf8'))
      // 龯 only bounds a regular expression in garage.ts.
      if (c.codePointAt(0)! > 127 && c !== '龯' && !chars.has(c.codePointAt(0)!)) missing.add(c)
  assert.equal([...missing].join(''), '', 'scripts/subset-font.py でフォントを作り直してください')
})
