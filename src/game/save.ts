import { initialLevels, MILESTONES, PARTS, type Levels } from './balance'
import { D } from './economy'
import type { Result } from './race'
import { STAGES } from './stages'
import { clamp } from './math'

export const SAVE_KEY = 'tamagawa.boatracing'
export const VERSION = 1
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
  version: 1
  cash: string
  levels: Levels
  runs: number
  bestArea: number
  bestSpeed: string
  bestDistance: string
  bestCash: string
  totalCash: string
  totalDistance: string
  totalFlips: number
  bestCombo: number
  laps: number
  title: string
  milestones: number[]
  settings: Settings
}
export function freshSave(): Save {
  return {
    version: VERSION,
    cash: '0',
    levels: initialLevels(),
    runs: 0,
    bestArea: 0,
    bestSpeed: '0',
    bestDistance: '0',
    bestCash: '0',
    totalCash: '0',
    totalDistance: '0',
    totalFlips: 0,
    bestCombo: 0,
    laps: 0,
    title: '新人選手',
    milestones: [],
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
// Highest priority first, preserving the rank shown by existing saves.
// The records view and title settlement evaluate precisely the same rules.
const honors = [
  { name: '多摩川の神', area: STAGES.length },
  { name: '時空を超えし者', fasterThan: 1079252849 },
  { name: '銀河級競艇選手', area: 16 },
  { name: '七つの海の覇者', area: 13 },
  { name: '地球最速の選手', speed: 40000 },
  { name: '音速の競艇選手', speed: 1225 },
  { name: '太平洋の怪物', area: 6 },
  { name: '東京湾の支配者', area: 3 },
  { name: '多摩川のエース', area: 1 },
  { name: '新人選手', area: 0 },
] as const
type Honor = (typeof honors)[number]
function achieved(h: Honor, area: number, speed: D) {
  if ('area' in h) return area >= h.area
  if ('speed' in h) return speed.gte(h.speed)
  return speed.gt(h.fasterThan)
}
function honor(area: number, speed: D) {
  return honors.find((h) => achieved(h, area, speed))!.name
}
export function titles(save: Pick<Save, 'bestArea' | 'bestSpeed'>) {
  const speed = new D(save.bestSpeed)
  return honors.map((h) => ({ ...h, unlocked: achieved(h, save.bestArea, speed) })).reverse()
}

export function settle(save: Save, result: Result, milestones: Iterable<number>): Save {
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
    bestSpeed: speed.toString(),
    bestDistance: D.max(save.bestDistance, result.distance).toString(),
    bestCash: D.max(save.bestCash, result.cash).toString(),
    bestCombo: Math.max(save.bestCombo, result.combo),
    laps: save.laps + result.lap,
    title: honor(bestArea, speed),
    milestones: [...new Set(milestones)],
  }
}
export function newRecords(save: Save, r: Result) {
  return {
    speed: r.speed.gt(save.bestSpeed),
    distance: r.distance.gt(save.bestDistance),
    cash: r.cash.gt(save.bestCash),
    combo: r.combo > save.bestCombo,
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
  for (const key of ['runs', 'totalFlips', 'bestCombo', 'bestArea', 'laps'] as const)
    s[key] = numeric(raw[key])
  s.title = honor(s.bestArea, new D(s.bestSpeed))
  s.milestones = MILESTONES.map((m) => m[0]).filter(
    (n) => Array.isArray(raw.milestones) && raw.milestones.includes(n),
  )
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
      if (data) return parseSave(data)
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
