import { Decimal } from 'decimal.js'
import {
  EVOLUTIONS,
  ECONOMY,
  FUEL,
  PART_DATA,
  RACE,
  SPACE,
  UPGRADES,
  type Levels,
  type Part,
} from './balance'

Decimal.set({ precision: 36, rounding: Decimal.ROUND_HALF_UP })
export { Decimal as D }
type Amount = Decimal.Value
const units = [
  '',
  '万',
  '億',
  '兆',
  '京',
  '垓',
  '秭',
  '穣',
  '溝',
  '澗',
  '正',
  '載',
  '極',
  '恒河沙',
  '阿僧祇',
  '那由他',
  '不可思議',
  '無量大数',
]
const integers = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 0 })
export function format(value: Amount, simple = false): string {
  const d = value instanceof Decimal ? value : new Decimal(value)
  if (d.isNegative()) return '−' + format(d.abs(), simple)
  if (d.e < (simple ? 4 : 6)) return integers.format(d.toNumber())
  const rounded = d.toSignificantDigits(simple ? 3 : 4)
  const index = Math.floor(rounded.e / 4)
  if (index >= units.length) return rounded.toExponential().replace('e+', 'e')
  return rounded.div(Decimal.pow(10, index * 4)).toFixed() + units[index]
}
export const yen = (value: Amount, simple = false) => '¥' + format(value, simple)
export function distance(metres: Decimal) {
  if (metres.lt(1000)) return format(metres) + ' m'
  const km = metres.div(1000)
  return (km.lt(1000) ? km.toFixed(2) : format(km)) + ' km'
}

const finalIndex = EVOLUTIONS.length - 1
const finalLevel = EVOLUTIONS[finalIndex]
export function tier(level: number) {
  if (level >= finalLevel) {
    const repeats = Math.floor(Math.log2(level / finalLevel))
    // log2 may round the last integer just before a very high power of two up to that power.
    return finalIndex + repeats - Number(level < finalLevel * 2 ** repeats)
  }
  return EVOLUTIONS.findIndex((l) => l > level) - 1
}
export const threshold = (index: number) => EVOLUTIONS[index] ?? finalLevel * 2 ** (index - finalIndex)
export function partName(part: Part, level: number) {
  const t = tier(level)
  const names = PART_DATA[part].names
  const last = names.length - 1
  return names[Math.min(t, last)] + (t > last ? ' +' + (t - last) : '')
}

// Differences between rounded cumulative prices make ×10 and 10 singles cost the same.
const { power, shift } = ECONOMY.price
const curve = (level: number) => new Decimal(level).sub(shift).pow(power)
const origin = curve(1),
  first = curve(2).sub(origin)
function totalPrice(part: Part, level: number) {
  return curve(level).sub(origin).div(first).mul(PART_DATA[part].cost).round()
}
export function price(part: Part, level: number, count = 1) {
  return totalPrice(part, level + count).sub(totalPrice(part, level))
}
export function affordable(part: Part, level: number, cash: Decimal) {
  // Only quote levels whose next integer is still representable in a JSON number.
  const remaining = Number.MAX_SAFE_INTEGER - level
  if (!remaining || price(part, level).gt(cash)) return 0
  let lo = 1,
    hi = Math.min(2, remaining)
  while (price(part, level, hi).lte(cash)) {
    if (hi === remaining) return hi
    lo = hi
    hi = Math.min(remaining, hi * 2)
  }
  while (hi - lo > 1) {
    const n = Math.floor((hi + lo) / 2)
    if (price(part, level, n).gt(cash)) hi = n
    else lo = n
  }
  return lo
}
export type Batch = 1 | 10 | 'max'
export function offer(part: Part, levels: Levels, cash: Decimal, batch: Batch) {
  const level = levels[part]
  const count = batch === 'max' ? Math.max(1, affordable(part, level, cash)) : batch
  const cost = price(part, level, count)
  return {
    count,
    cost,
    canBuy: Number.isSafeInteger(level + count) && cash.gte(cost),
    level,
    to: level + count,
    evolves: tier(level + count) > tier(level),
  }
}
export function buy(part: Part, levels: Levels, cash: Decimal, batch: Batch) {
  const quote = offer(part, levels, cash, batch)
  if (!quote.canBuy) return null
  return { ...quote, cash: cash.sub(quote.cost), levels: { ...levels, [part]: quote.to } }
}
/** Cruising speed on the speedometer in km/h. It keeps growing without a limit. */
export function topSpeed(l: number) {
  return RACE.speed + RACE.gain * (l ** RACE.power - 1)
}
/** Speed in km/h at which the course passes while the speedometer shows `shown`. */
export function flowSpeed(shown: number) {
  return shown / (1 + (shown / RACE.flow) ** RACE.parting) ** (1 / RACE.parting)
}
export function spoolUp(level: number) {
  const { spoolUp, quickest, gain } = UPGRADES.motor
  return quickest + (spoolUp - quickest) / (1 + gain * (level - 1))
}
function handling(level: number) {
  const stats = UPGRADES.rudder
  return 1 + Math.log1p((level - 1) * stats.base) * stats.gain + tier(level) * stats.perEvolution
}
export function impact(level: number) {
  return 1 + (level - 1) * UPGRADES.hull.gain + tier(level) ** 2 * UPGRADES.hull.perTierSquared
}
/** Fuel capacity in litres. */
export function capacity(level: number) {
  const { gain, rate } = UPGRADES.tank
  return FUEL.tank * (1 + gain * Math.log1p((level - 1) * rate))
}
function performanceText(part: Part, l: number) {
  switch (part) {
    case 'motor':
      return format(topSpeed(l), true)
    case 'rudder':
      return (handling(l) * 100).toFixed(l < 35 ? 0 : l < 340 ? 1 : 2) + '%'
    case 'hull':
      return format(impact(l) * 10, true)
    case 'tank':
      return format(capacity(l), true)
  }
}

// When two rounded high-level readings coincide, show the precise gain.
export function performanceChange(part: Part, level: number, to: number) {
  const before = performanceText(part, level),
    after = performanceText(part, to)
  if (before !== after) return { before, after }
  if (part === 'rudder') {
    const delta = (handling(to) - handling(level)) * 100
    return { before, after: '+' + Number(delta.toPrecision(2)) + 'pt' }
  }
  const delta =
    part === 'hull'
      ? (impact(to) - impact(level)) * 10
      : part === 'tank'
        ? capacity(to) - capacity(level)
        : topSpeed(to) - topSpeed(level)
  return { before, after: '+' + Number(delta.toPrecision(3)) }
}

export function capabilities(levels: Levels) {
  const { motor, hull, rudder, tank } = levels
  const max = topSpeed(motor)
  // Collisions, fuel and steering follow the course, never the speedometer.
  const cruise = flowSpeed(max) / 3.6
  const turn = handling(rudder)
  const { shockLevel, wakeLevel } = UPGRADES.hull
  return {
    /** Cruising speed on the speedometer in km/h. */
    top: max,
    /** Speed at which the course passes when cruising, in m/s. */
    cruise,
    /** Metres on the odometer for every metre of the course. */
    scale: max / 3.6 / cruise,
    /** Powers of ten by which the speedometer rises per second in space. */
    ascent: SPACE.ascent * motor ** SPACE.power,
    /** Highest speed in space in km/h. */
    ceiling: SPACE.light * Math.min(1, SPACE.stall * (motor / 70) ** SPACE.steep),
    strength: impact(hull),
    /** Fuel capacity in litres. */
    tank: capacity(tank),
    /** Litres lost when an obstacle repels the boat. */
    spill: FUEL.bump * Math.sqrt((cruise * 3.6) / RACE.speed),
    /** Litres per second with the throttle open. */
    burn: cruise * FUEL.perMetre,
    turn,
    /** Seconds to nearly full speed. */
    spoolUp: spoolUp(motor),
    grip: 5.2 + (turn - 1) * UPGRADES.rudder.grip,
    lateral: 10 + (turn - 1) * UPGRADES.rudder.lateral,
    shock: hull >= shockLevel ? 3.4 + Math.sqrt(hull - shockLevel) * 0.75 : 0,
    wake: hull >= wakeLevel ? 1.6 + Math.sqrt(hull - wakeLevel) * 0.55 : 0,
    /** Strength of the engine sound and spray, full at 600 km/h. */
    energy: Math.min(1, (max - RACE.speed) / 540) ** 0.6,
  }
}
export type Stats = ReturnType<typeof capabilities>
