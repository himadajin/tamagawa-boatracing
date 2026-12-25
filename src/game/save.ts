import { initialLevels, PARTS, type Levels } from './balance'
import { D } from './economy'
import type { Result } from './race'
import { GEAR_IDS, isGear, unlocked, type GearId } from './gear'
import { STAGES } from './stages'
import { clamp } from './math'

const SAVE_KEY = 'tamagawa.boatracing'
/** Raise this whenever the format changes. Saves of any other version are discarded, never converted. */
export const VERSION = 2
export type Quality = 'auto' | 'low' | 'medium' | 'high'
export interface Settings {
  music: number
  effects: number
  muteMusic: boolean
  muteEffects: boolean
  quality: Quality
  reduced: boolean
  commentary: boolean
  sensitivity: number
}
export interface Save {
  version: typeof VERSION
  cash: string
  levels: Levels
  gear: GearId | null
  runs: number
  bestArea: number
  bestSpeed: string
  bestDistance: string
  bestCash: string
  totalCash: string
  totalDistance: string
  totalFlips: number
  bestChain: number
  laps: number
  title: string
  settings: Settings
}
export function freshSave(): Save {
  return {
    version: VERSION,
    cash: '0',
    levels: initialLevels(),
    gear: null,
    runs: 0,
    bestArea: 0,
    bestSpeed: '0',
    bestDistance: '0',
    bestCash: '0',
    totalCash: '0',
    totalDistance: '0',
    totalFlips: 0,
    bestChain: 0,
    laps: 0,
    title: '新人選手',
    settings: {
      music: 0.38,
      effects: 0.72,
      muteMusic: false,
      muteEffects: false,
      quality: 'auto',
      reduced: false,
      commentary: true,
      sensitivity: 1,
    },
  }
}
// Highest priority first.
// The records view and title settlement evaluate precisely the same rules.
const honors = [
  { name: '多摩川の神', area: STAGES.length },
  { name: '銀河級競艇選手', area: 16 },
  { name: '七つの海の覇者', area: 13 },
  { name: '太平洋の怪物', area: 6 },
  { name: '東京湾の支配者', area: 3 },
  { name: '多摩川のエース', area: 1 },
  { name: '新人選手', area: 0 },
] as const
function honor(area: number) {
  return honors.find((h) => area >= h.area)!.name
}
export function titles(save: Pick<Save, 'bestArea'>) {
  return honors.map((h) => ({ ...h, unlocked: save.bestArea >= h.area })).reverse()
}

/** Equipment that a run to this waterway makes available for the first time. */
export const discoveries = (save: Pick<Save, 'bestArea'>, area: number) =>
  GEAR_IDS.filter((id) => unlocked(id, area) && !unlocked(id, save.bestArea))

export function settle(save: Save, result: Result): Save {
  const speed = D.max(save.bestSpeed, result.speed)
  const bestArea = Math.max(save.bestArea, result.area)
  return {
    ...save,
    cash: result.cash.add(save.cash).toString(),
    totalCash: result.cash.add(save.totalCash).toString(),
    totalDistance: result.distance.add(save.totalDistance).toString(),
    totalFlips: save.totalFlips + result.flips,
    runs: save.runs + 1,
    bestArea,
    // The first piece is fitted at once. Later ones are the player's choice.
    gear: GEAR_IDS.some((id) => unlocked(id, save.bestArea))
      ? save.gear
      : (discoveries(save, bestArea)[0] ?? null),
    bestSpeed: speed.toString(),
    bestDistance: D.max(save.bestDistance, result.distance).toString(),
    bestCash: D.max(save.bestCash, result.cash).toString(),
    bestChain: Math.max(save.bestChain, result.chain),
    laps: save.laps + result.lap,
    title: honor(bestArea),
  }
}
export function newRecords(save: Save, r: Result) {
  return {
    speed: r.speed.gt(save.bestSpeed),
    distance: r.distance.gt(save.bestDistance),
    cash: r.cash.gt(save.bestCash),
    chain: r.chain > save.bestChain,
    area: r.area > save.bestArea,
  }
}

function numeric(n: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < min || n > max)
    throw Error('数値の形式が違います')
  return n
}
function amount(a: unknown, whole = false) {
  if (typeof a !== 'string' || a.length > 100 || !/^(0|[1-9]\d*)(\.\d+)?(e[+-]?\d+)?$/.test(a))
    throw Error('金額・距離の形式が違います')
  const d = new D(a)
  if (!d.isFinite() || (whole && !d.isInteger())) throw Error('数値の範囲外です')
  return d.toString()
}
export function parseSave(text: string): Save {
  if (text.length > 100000) throw Error('データが大きすぎます')
  const raw = JSON.parse(text)
  if (raw?.version !== VERSION) throw Error('対応していないセーブ形式です')
  const s = freshSave()
  for (const part of PARTS) s.levels[part] = numeric(raw.levels[part], 1)
  for (const key of ['cash', 'bestCash', 'totalCash'] as const) s[key] = amount(raw[key], true)
  for (const key of ['bestDistance', 'totalDistance', 'bestSpeed'] as const) s[key] = amount(raw[key])
  for (const key of ['runs', 'totalFlips', 'bestChain', 'bestArea', 'laps'] as const)
    s[key] = numeric(raw[key])
  s.title = honor(s.bestArea)
  if (raw.gear !== null) {
    if (!isGear(raw.gear) || !unlocked(raw.gear, s.bestArea)) throw Error('装備の形式が違います')
    s.gear = raw.gear
  }
  const opts = raw.settings
  if (opts && typeof opts === 'object') {
    for (const key of ['muteMusic', 'muteEffects', 'reduced', 'commentary'] as const) {
      if (typeof opts[key] === 'boolean') s.settings[key] = opts[key]
    }
    for (const key of ['music', 'effects', 'sensitivity'] as const) {
      if (Number.isFinite(opts[key]))
        s.settings[key] = key === 'sensitivity' ? clamp(opts[key], 0.55, 1.8) : clamp(opts[key])
    }
    if (['auto', 'low', 'medium', 'high'].includes(opts.quality)) s.settings.quality = opts.quality
  }
  return s
}

/**
 * During a race save the settled projection, but keep the starting wallet in memory.
 * Next checkpoint replaces the same projection. Reloading credits the last snapshot exactly once.
 */
export class Storage {
  available = true
  load(): Save {
    try {
      const data = localStorage.getItem(SAVE_KEY)
      if (data && JSON.parse(data)?.version === VERSION) return parseSave(data)
    } catch {
      this.available = false
    }
    const data = freshSave()
    data.settings.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    return data
  }
  put(s: Save, manual = false) {
    if (!this.available && !manual) return
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(s))
      this.available = true
    } catch {
      this.available = false
    }
  }
}
