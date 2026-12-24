import { Decimal } from 'decimal.js'
import { ECONOMY, EVOLUTIONS, PART_DATA, RACE, UPGRADES, type Levels, type Part } from './balance'
import { clamp } from './math'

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
const bands = ECONOMY.prices.map(([first, growth]) => ({
  first,
  q: new Decimal(growth),
  start: new Decimal(1),
  prior: new Decimal(0),
}))
for (let i = 1; i < bands.length; i++) {
  const previous = bands[i - 1],
    band = bands[i]
  const ratio = previous.q.pow(band.first - previous.first)
  band.start = previous.start.mul(ratio)
  band.prior = previous.prior.add(previous.start.mul(ratio.sub(1)).div(previous.q.sub(1)))
}
function totalPrice(part: Part, level: number) {
  let i = bands.length - 1
  while (i > 0 && bands[i].first > level) i--
  const { first, q, start, prior } = bands[i]
  return q
    .pow(level - first)
    .sub(1)
    .div(q.sub(1))
    .mul(start)
    .add(prior)
    .mul(PART_DATA[part].cost)
    .round()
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
export function topSpeed(l: number) {
  return Decimal.pow(ECONOMY.speedGrowth, l - 1)
    .mul(RACE.speed)
    .mul(Decimal.pow(ECONOMY.speedEvolution, tier(l)))
}
export function payout(l: number) {
  return Decimal.pow(ECONOMY.incomeGrowth, l - 1).mul(Decimal.pow(ECONOMY.incomeEvolution, tier(l)))
}
export function handling(level: number) {
  const stats = UPGRADES.rudder
  return 1 + Math.log1p((level - 1) * stats.base) * stats.gain + tier(level) * stats.perEvolution
}
export function impact(level: number) {
  return 1 + (level - 1) * UPGRADES.hull.gain + tier(level) ** 2 * UPGRADES.hull.perTierSquared
}
export function performanceText(part: Part, l: number) {
  switch (part) {
    case 'motor':
      return format(topSpeed(l), true)
    case 'rudder':
      return (handling(l) * 100).toFixed(l < 35 ? 0 : l < 340 ? 1 : 2) + '%'
    case 'hull':
      return format(impact(l) * 10, true)
    case 'charm': {
      const p = payout(l)
      return '×' + (p.lt(100) ? p.toDecimalPlaces(2).toString() : format(p, true))
    }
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
  if (part === 'hull')
    return { before, after: '+' + Number(((impact(to) - impact(level)) * 10).toPrecision(3)) }
  return { before, after }
}

export function capabilities(levels: Levels) {
  const { motor, hull, rudder, charm } = levels
  const max = topSpeed(motor)
  const log = max.div(RACE.speed).ln().toNumber()
  const turn = handling(rudder)
  const strength = impact(hull)
  const engine = UPGRADES.motor,
    accessory = UPGRADES.charm
  const { shockLevel, wakeLevel } = UPGRADES.hull
  return {
    max,
    log,
    strength,
    turn,
    payout: payout(charm),
    charge: 0.205 + 0.26 * (1 - 1 / (1 + (hull + motor + charm - 3) * 0.083)),
    income: payout(charm).mul(max.div(RACE.speed).pow(ECONOMY.speedExponent)),
    acceleration:
      engine.initialAcceleration +
      Math.min(engine.maxGain, Math.log(motor) * engine.accelerationGain + tier(motor) * engine.perEvolution),
    grip: 5.2 + (turn - 1) * UPGRADES.rudder.grip,
    lateral: 10 + (turn - 1) * UPGRADES.rudder.lateral,
    magnet:
      accessory.magnet + accessory.magnetGain * (charm - 1) + accessory.magnetPerEvolution * tier(charm),
    pickup:
      accessory.pickup +
      Math.min(
        accessory.maxPickupGain,
        (charm - 1) * accessory.pickupGain + tier(charm) * accessory.pickupPerEvolution,
      ),
    shock: hull >= shockLevel ? 3.4 + Math.sqrt(hull - shockLevel) * 0.75 : 0,
    wake: hull >= wakeLevel ? 1.6 + Math.sqrt(hull - wakeLevel) * 0.55 : 0,
    resilience: Math.sqrt(strength),
    energy: clamp(Math.log1p(log) * 0.35),
  }
}
export type Stats = ReturnType<typeof capabilities>

/** Displayed speed grows without a level cap. Physical speed has an asymptote. */
export function scrollSpeed(logTop: number, throttle: number) {
  const scale = Math.max(0, logTop + Math.log(Math.max(1, throttle)))
  return (
    (RACE.scroll + (RACE.maxScroll - RACE.scroll) * (1 - Math.exp(-scale * 0.176))) *
    Math.min(1, throttle) ** 0.74 *
    (1 + Math.max(0, throttle - 1) * 0.1)
  )
}
