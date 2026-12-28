export const PARTS = ['motor', 'rudder', 'hull', 'tank'] as const
export type Part = (typeof PARTS)[number]
export type Levels = Record<Part, number>
export const evenLevels = (level: number): Levels => ({
  motor: level,
  rudder: level,
  hull: level,
  tank: level,
})
export const initialLevels = () => evenLevels(1)

export const PART_DATA = {
  motor: {
    name: 'モーター',
    cost: 1750,
    effect: '最高速',
    names: [
      '競艇用モーター',
      'チューニングモーター',
      'V8エンジン',
      'ジェットエンジン',
      'ロケットエンジン',
      '核融合エンジン',
      '反物質エンジン',
      '時空歪曲モーター',
    ],
  },
  rudder: {
    name: '舵',
    cost: 750,
    effect: '旋回力',
    names: [
      '標準舵',
      '高性能舵',
      '可変式舵',
      'ベクタースラスト',
      '慣性制御装置',
      '重力制御装置',
      '空間制御装置',
      '次元制御装置',
    ],
  },
  hull: {
    name: '船体',
    cost: 1450,
    effect: '衝突力',
    names: [
      '木製競艇艇',
      'FRP強化艇',
      'カーボン艇',
      '装甲艇',
      '砕氷艇',
      '超重量艇',
      '重力制御艇',
      '次元圧縮艇',
    ],
  },
  tank: {
    name: '燃料タンク',
    cost: 900,
    effect: '容量',
    names: [
      '競艇用タンク',
      '増設タンク',
      '耐圧タンク',
      '液体水素タンク',
      '極低温タンク',
      '核燃料タンク',
      '反物質タンク',
      '亜空間タンク',
    ],
  },
}
export const EVOLUTIONS = [1, 10, 25, 50, 100, 200, 500, 1000]
// Growth coefficients for the physical (non-monetary) part bonuses.
export const UPGRADES = {
  rudder: { base: 0.09, gain: 0.38, perEvolution: 0.105, grip: 6.8, lateral: 5.5 },
  hull: { gain: 0.09, perTierSquared: 0.3, shockLevel: 25, wakeLevel: 100 },
  // Seconds from a standstill to 95% of the cruising speed.
  motor: { spoolUp: 8, quickest: 1.2, gain: 0.3 },
  // Fast boats burn more per second. The tank grows ever more slowly, so that no run lasts forever.
  tank: { gain: 0.55, rate: 0.25 },
}
export const ECONOMY = {
  // The total price of a level follows a power curve. Exponential prices would end in a wall.
  // It is much flatter than the income, so that a run about doubles the levels, and a lap does far more.
  price: { power: 2.6, shift: 0.5 },
  // The next lap continues where the prizes of the last waterway left off.
  lapFactor: 2500,
  base: {
    starting: 300,
    smash: 450,
    chain: 0.2,
    maxChain: 30,
    stage: 900,
    lap: 9000,
  },
}
export const RACE = {
  /** Speedometer reading of the first boat in km/h, and how it grows: speed + gain × (level^power − 1). */
  speed: 60,
  gain: 107,
  power: 0.42,
  /** The course passes at the speed shown while the boat is slow, and approaches this limit in km/h.
   * Any faster, and nobody could steer or even see the obstacles. */
  flow: 1100,
  /** How abruptly the two part. Higher values follow the speedometer for longer. */
  parting: 4,
  boostDuration: 3.15,
  boostSpeed: 1.4,
  step: 1 / 60,
  // Placement distance. Faster boats see further ahead, for a similar reaction time.
  sight: 210,
  maxSight: 1040,
  sightSeconds: 3.4,
}
/** Speeds in km/h worth an announcement. */
export const MILESTONES = [
  { speed: 320, title: '時速320キロ', line: '続く艇が、もう見えません。' },
  { speed: 900, title: '時速900キロ', line: '離陸した機体に並びました。' },
  { speed: 1225, title: '音速突破', line: '実況が、1号艇に追いつきません。' },
  { speed: 3675, title: '音速の3倍', line: '水しぶきも追いつきません。' },
  { speed: 6125, title: '音速の5倍', line: '水面が、止まって見えます。' },
  { speed: 12250, title: '音速の10倍', line: '地上では、もう狭くなってきました。' },
]
/** Nothing slows a boat in space. While the throttle is open, its speed on the speedometer keeps multiplying. */
export const SPACE = {
  /** Speed of light in km/h. */
  light: 1079252848.8,
  /** Powers of ten gained per second: ascent × motor level^power. */
  ascent: 0.038,
  power: 0.25,
  /** The closer to the speed of light, the heavier the boat. A weak motor stalls at this share of it,
   * which rises with (level / 70)^steep. The first visit ends at a few percent, later ones get there. */
  stall: 0.03,
  steep: 1.75,
  /** Powers of ten lost when an obstacle repels the boat. */
  bump: 1,
  /** Share of them lost per second without fuel. */
  fade: 1.2,
  /** Metres before the water returns over which the boat slows down again, and the powers of ten left at their start. */
  reentry: 420,
  digits: 8,
  milestones: [
    { speed: 28400, title: '第一宇宙速度', line: 'このまま地球を回り続けられます。' },
    { speed: 60100, title: '第三宇宙速度', line: '太陽の重力を振り切りました。' },
    { speed: 1079252.8, title: '光速の0.1%', line: '月まで、20分ほどで着きます。' },
    { speed: 10792528, title: '光速の1%', line: '塵が、線になって流れます。' },
    { speed: 107925284, title: '光速の10%', line: '前の星が、青く見えてきました。' },
    { speed: 1079252848, title: '光速到達', line: 'ただいま場内時計が止まっております。' },
  ],
}
export const JUMP = {
  small: { seconds: 1.36, height: 2.85, reach: 228 },
  /** Over the brink of the falls. */
  big: { seconds: 2.3, height: 7, reach: 384 },
}
export const THROTTLE = {
  /** Sideways authority with the throttle open and after lifting off. The hull only bites when it slows. */
  open: 0.42,
  lifted: 1.5,
  /** How quickly the hull changes between the two, per second. */
  bite: 5,
}
/** Small gains for skilful steering. They lift the speed limit a little for a moment. */
export const SLIP = {
  near: 0.05,
  /** Gained per second of turning with the throttle closed, once it opens again. */
  turn: 0.2,
  shortest: 0.3,
  most: 0.12,
  /** Highest excess over the cruising speed, and how fast it fades per second. */
  limit: 0.1,
  fade: 0.035,
}
/** The finishing move. Only breaking things charges it, hard ones most of all. */
export const SURGE = {
  /** Charge for an obstacle that took everything the boat had, and for each link of a chain. */
  hit: 0.045,
  link: 0.001,
  /** Charge starts to fade after this many seconds without a break. */
  patience: 4,
  fade: 0.045,
  bump: 0.2,
  seconds: 8,
  speed: 1.3,
  prize: 2,
}
export const FUEL = {
  /** Initial capacity in litres. */
  tank: 60,
  /** Share of the tank at which the warning starts. */
  low: 0.23,
  /** Burnt by the open throttle for every metre the boat would cover at full speed. */
  perMetre: 0.062,
  /** Share still burnt with the throttle closed. */
  idling: 0.15,
  /** Lost when an obstacle repels the first boat, faster ones lose more. Breaking one never costs fuel. */
  bump: 4,
  /** Share of a wreck's fuel that reaches the tank through a chain. */
  chained: 0.5,
  /** Extra fuel for the first restart of a run. Shared out over later ones. */
  restart: 8,
  /** Drag after the engine stops, as a share of the cruising speed per second. */
  drag: 0.33,
  friction: 0.055,
  /** The run ends once the drifting boat is slower than this, in m/s. */
  halt: 1.4,
}
export const COLLISION = {
  /** Closing speed (m/s) at which the initial hull can just break one racer. */
  reference: 9.4,
  /** The second lap hardens the whole route only a little, so that it starts with easy prey.
   * Every further lap hardens it by the higher ratio, which keeps the length of a run in check. */
  lap: { second: 14, further: 45 },
  /** Share of the momentum needed to break an obstacle that the boat loses. */
  cost: 0.75,
  /** Share of the surplus that a wreck carries on into others. */
  transfer: 0.6,
  /** A falling ship crushes its surroundings with its own weight, as a share of its hardness. */
  weight: 0.4,
  /** A repelled obstacle keeps this share of its hardness. */
  wear: 0.6,
  shield: 0.85,
  minimum: 0.3,
  /** Radius and strength of a landing, relative to a head-on hit. */
  landing: 5.2,
  splash: 0.5,
}
