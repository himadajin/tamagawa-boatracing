import { COLLISION } from './balance'
import { FALLS } from './landmarks'
import { smooth, mix } from './math'

export const STAGES = [
  // The width is the playable half-width in world units. A stage is a multiple of a 60 m scenery tile.
  // `odds` multiplies the prizes, `tough` the hardness of everything afloat. Traffic that is hard by itself,
  // such as icebergs or rocks, gets a smaller step, so that no waterway becomes a wall.
  {
    id: 'pool',
    name: '多摩川ボートレース場',
    length: 600,
    width: 12,
    odds: 1,
    tough: 1,
    wave: 0.38,
    line: 'さあ、各艇一斉にスタートしました。',
  },
  {
    id: 'river',
    name: '多摩川',
    length: 600,
    width: 11,
    odds: 1.6,
    tough: 1.17,
    wave: 0.42,
    line: '1号艇、場外に出ました。レースは続きます。',
  },
  {
    id: 'airport',
    name: '羽田空港沖',
    length: 600,
    width: 15,
    odds: 2.3,
    tough: 1.37,
    wave: 0.62,
    line: '離陸機と並んで、1号艇が進みます。',
  },
  {
    id: 'bay',
    name: '東京湾',
    length: 600,
    width: 16,
    odds: 3.7,
    tough: 1.45,
    wave: 0.72,
    line: 'ここからは大型船も参戦です。',
  },
  {
    id: 'canal',
    name: '東京の運河',
    length: 480,
    width: 7.6,
    odds: 5,
    tough: 1.61,
    wave: 0.25,
    line: 'ビルの谷間、狭い水路に入ります。',
  },
  {
    id: 'rainbow',
    name: 'レインボーブリッジ',
    length: 540,
    width: 14,
    odds: 7.5,
    tough: 1.8,
    wave: 0.55,
    line: 'ライトアップは1号艇の通過に合わせました。',
  },
  {
    id: 'pacific',
    name: '太平洋',
    length: 1320,
    width: 18,
    odds: 11,
    tough: 1.95,
    wave: 1.85,
    line: '第1ターンマークはまだ見えません。',
  },
  {
    id: 'venice',
    name: 'ベネチア',
    length: 1080,
    width: 8.5,
    odds: 16,
    tough: 2.54,
    wave: 0.26,
    line: '地元のゴンドラが先頭争いに加わります。',
  },
  {
    id: 'suez',
    name: 'スエズ運河',
    length: 1200,
    width: 12,
    odds: 24,
    tough: 3.04,
    wave: 0.34,
    line: '大型船が順番に通航しています。',
  },
  {
    id: 'nile',
    name: 'ナイル川',
    length: 1080,
    width: 13,
    odds: 36,
    tough: 3.66,
    wave: 0.49,
    line: '右手のピラミッドはコース内です。',
  },
  {
    id: 'amazon',
    name: 'アマゾン川',
    length: 1200,
    width: 10,
    odds: 54,
    tough: 4.46,
    wave: 0.55,
    line: '倒木が続きます。艇の調子は良好です。',
  },
  {
    id: 'falls',
    name: 'ナイアガラの滝',
    length: 1080,
    width: 15,
    odds: 84,
    tough: 5.35,
    wave: 1.5,
    line: 'まもなく落差です。着水も判定の対象です。',
  },
  {
    id: 'ice',
    name: '南極海',
    length: 1980,
    width: 16,
    odds: 120,
    tough: 6.23,
    wave: 0.86,
    line: '氷山を割ってなお、先頭は1号艇です。',
  },
  {
    id: 'bermuda',
    name: 'バミューダトライアングル',
    length: 1800,
    width: 15,
    odds: 180,
    tough: 7.8,
    wave: 1.28,
    line: '現在地を見失いました。競走を続行します。',
  },
  {
    id: 'ancient',
    name: '古代の海',
    length: 1980,
    width: 15,
    odds: 270,
    tough: 10.1,
    wave: 1.2,
    line: 'ここで初出場の首長竜が姿を見せました。',
  },
  {
    id: 'lava',
    name: '溶岩の川',
    length: 1620,
    width: 10,
    odds: 420,
    tough: 12.2,
    wave: 0.64,
    line: 'ただいまの水温、千二百度です。',
  },
  {
    id: 'galaxy',
    name: '天の川',
    length: 3300,
    width: 17,
    odds: 650,
    tough: 13.8,
    wave: 0.79,
    line: '1号艇、星間航路に進入しました。',
  },
  {
    id: 'saturn',
    name: '土星の環',
    length: 3600,
    width: 17,
    odds: 990,
    tough: 15.4,
    wave: 0.52,
    line: '土星の内側を小さく回っていきます。',
  },
  {
    id: 'hole',
    name: 'ブラックホール',
    length: 3000,
    width: 11,
    odds: 1500,
    tough: 17.5,
    wave: 1.38,
    line: '光が追いつかず、写真判定は中止です。',
  },
  {
    id: 'edge',
    name: '宇宙の果て',
    length: 3600,
    width: 18,
    odds: 2500,
    tough: 20,
    wave: 0.88,
    line: 'まもなく多摩川に戻ってまいります。',
  },
] as const
export type Stage = (typeof STAGES)[number]
export type StageId = Stage['id']
export const LAP_LENGTH = STAGES.reduce((sum, stage) => sum + stage.length, 0)
/** Length of one waterway in metres. Scenery at its far end is placed relative to this. */
export const lengthOf = (id: StageId) => STAGES.find((stage) => stage.id === id)!.length
const startOf = (id: StageId) => {
  let at = 0
  for (const stage of STAGES) {
    if (stage.id === id) break
    at += stage.length
  }
  return at
}
/** There is no water in space. It ends where the lava does, and returns inside
 * the fog bank that hides the arrival at the racecourse. */
const DRY = { from: startOf('galaxy'), to: LAP_LENGTH - 92 }
/** Distances ahead at which the water ends and begins again. Negative behind the boat. */
export function dryPassage(flow: number) {
  const at = flow % LAP_LENGTH
  return { from: DRY.from - at, to: DRY.to - at }
}
/** 1 where hulls float on water, 0 in space, with a short transition at both rims. */
export function afloat(flow: number, ahead = 0) {
  const { from, to } = dryPassage(flow)
  return Math.max(1 - smooth((ahead - from + 4) / 4), smooth((ahead - to) / 4))
}
export function locate(position: number) {
  const lap = Math.floor(position / LAP_LENGTH)
  let offset = position - lap * LAP_LENGTH,
    index = 0
  while (index < STAGES.length - 1 && offset >= STAGES[index].length) offset -= STAGES[index++].length
  const stage = STAGES[index],
    next = STAGES[(index + 1) % STAGES.length]
  const blend = smooth(1 - (stage.length - offset) / 105)
  return { lap, index, stage, next, offset, blend, width: mix(stage.width, next.width, blend) }
}
export type Place = ReturnType<typeof locate>
export const ordinal = (place: Place) => place.index + place.lap * STAGES.length
/** How much harder everything is than at the first start. Rises again with every lap. */
const lapHardness = (lap: number) => (lap ? COLLISION.lap.second * COLLISION.lap.further ** (lap - 1) : 1)
export const toughness = (area: number) =>
  STAGES[area % STAGES.length].tough * lapHardness(Math.floor(area / STAGES.length))
/** Crests in the Pacific launch the boat. The same profile is used in the water vertex shader. */
export const WAVE_TILES = [2, 7, 13, 18]
export function crestDistance(p: Place) {
  if (p.stage.id === 'falls') return FALLS.rapid - p.offset
  if (p.stage.id !== 'pacific') return 10000
  const ahead = WAVE_TILES.map((tile) => tile * 60 + 30 - p.offset)
  return ahead.find((distance) => distance > -90) ?? ahead.at(-1)!
}
export function swellHeight(crest: number, z = 0, x = 0) {
  const bend =
    Math.sin(x * 0.153) * 1.15 +
    Math.sin(x * 0.61) * 0.49 +
    smooth((Math.abs(x) - 15) / 65) * 15 * Math.sin(x * 0.092)
  const d = crest - z + bend
  if (d <= -9 || d >= 20) return 0
  return (
    (1.98 + 0.25 * Math.sin(x * 0.46)) *
    (1 - smooth((Math.abs(x) - 22) / 67)) *
    smooth((d + 9) / 9) *
    (1 - smooth(d / 20))
  )
}
export function current(stage: StageId, t: number) {
  if (stage === 'bermuda' || stage === 'hole') return 3.2 * Math.sin(t * 1.5)
  if (stage === 'pacific' || stage === 'ancient') return 1.4 * Math.sin(t * 2)
  return 0
}

const beyond: StageId[] = ['galaxy', 'saturn', 'hole', 'edge']
/** The water ends with the river of lava. From there the boat flies. */
export const isSpace = (id: StageId) => beyond.includes(id)
