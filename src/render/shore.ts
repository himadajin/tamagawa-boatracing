import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, Vector2 } from 'three'
import { SUEZ } from '../game/landmarks'
import { lengthOf, STAGES, type StageId, type Place } from '../game/stages'

const { sin, cos } = Math

/** Positions used for both the physical terrain and the optical depth field.
 * d is distance down a waterway, positive x is the starboard bank. */
export function margin(d: number, side: number) {
  return (
    side *
    (39 +
      5.41 * sin(d * 0.014 + side * 2.97) +
      5.1 * cos(d * 0.011) +
      1.31 * cos(d * 0.049 + side) +
      0.526 * sin(d * 0.16))
  )
}
export function riverbank(side: number, d: number) {
  return 49 + 17 * sin(0.018 * d + side * 1.88) + 9 * cos(0.044 * d + side * 0.93)
}
export function floodMargin(s: number, d: number) {
  return Math.max(14.7, 23.6 + 6.13 * sin(d * 0.029 + s * 1.37) + 5.94 * cos(0.013 * d + s * 2.17))
}
export function promenade(tile: number, s: number) {
  return 20.69 + 3.49 * sin(1.34 * tile + s * 0.61)
}
export function shibauraQuay(tile: number) {
  return tile < 3 ? 32.5 : 23.4
}
export function fuchuQuay(tile: number, s: number) {
  return tile < 5 ? (s > 0 ? 32 : 68) : tile < 7 ? 26 : 39
}

export function gorgeMargin(d: number, side: number) {
  const start = side === 1 ? 322 : 106
  return 63 + 0.058 * (d - start) + 16 * sin(0.028 * d + 0.918 * side) + 12 * cos(0.036 * d + side)
}

// Channels are deliberately asymmetric, e.g. 35.5 m and 277.5 m at Qantara.
// Each sample stores distances to port and starboard, depth gradient and
// fraction of the wash that can break on the bank. Avoid a fixed foam stripe
// through navigable water, even if the camera looks across a bend.
type CrossSection = [number, number, number, number]
export function soundingAt(id: StageId, d: number): CrossSection {
  const n = Math.floor(d / 60)
  switch (id) {
    case 'pool':
      if (d >= 264 && d < 300) return [16, 16, 1.36, 0.284]
      return [fuchuQuay(n, -1), fuchuQuay(n, 1), 1.39, 0.239]
    case 'river':
      return [-margin(d, -1) + 0.51, margin(d, 1) + 0.51, 0.203, 0.486]
    case 'airport':
      return [121, 1024, 1.21, 0.348]
    case 'bay':
      return [111, 87, 1.31, 0.549]
    case 'canal':
      return [shibauraQuay(n), shibauraQuay(n), 1.13, 0.262]
    case 'rainbow':
      return [187, 138, 0.96, 0.548]
    case 'venice':
      return [promenade(n, -1), promenade(n, 1), 1.09, 0.213]
    case 'suez':
      return [SUEZ.width / 2 - SUEZ.axis, SUEZ.width / 2 + SUEZ.axis, 0.44, 0.347]
    case 'nile':
      return [riverbank(-1, d), riverbank(1, d), 0.271, 0.194]
    case 'amazon':
      return [floodMargin(-1, d) + 3.76, floodMargin(1, d) + 3.76, 0.104, 0.092]
    case 'falls':
      return [d < 106 ? 1024 : gorgeMargin(d, -1) - 2, d < 322 ? 1024 : gorgeMargin(d, 1) - 2, 0.282, 0.733]
    case 'ancient': {
      const width = d > lengthOf('ancient') - 227 ? 28 + 6.9 * sin(-d * 0.039) : 42
      return [width, width, 0.31, 0.17]
    }
    default:
      return [1024, 1024, 1, 0]
  }
}

/** One half-float row per section of a waterway. Hardware interpolation gives
 * a 1 m survey grid with no trigonometry in the reflection or pixel passes. */
export class Soundings {
  private index = -1
  private section = 0
  private data = new Uint16Array(2048 * 4)
  texture = new DataTexture(this.data, 2048, 1, RGBAFormat, HalfFloatType)
  mapping = new Vector2(0, 1 / 2048)
  constructor() {
    this.texture.minFilter = this.texture.magFilter = LinearFilter
  }
  update(place: Place) {
    // The row starts 128 m astern of a section and covers the longest one with the view beyond it.
    const section = Math.floor(place.offset / 960)
    const origin = section * 960 - 128
    this.mapping.x = (place.offset - origin + 0.5) / 2048
    if (this.index === place.index && this.section === section) return
    this.index = place.index
    this.section = section
    let i = section ? this.index : (this.index + STAGES.length - 1) % STAGES.length
    for (let j = 0, d = section ? origin : STAGES[i].length + origin; j < 2048; j++, d++) {
      if (d >= STAGES[i].length) {
        d -= STAGES[i].length
        i = (i + 1) % STAGES.length
      }
      const row = soundingAt(STAGES[i].id, d)
      for (let k = 0; k < 4; k++) this.data[j * 4 + k] = DataUtils.toHalfFloat(row[k])
    }
    this.texture.needsUpdate = true
  }
}
