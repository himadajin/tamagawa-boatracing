import { clamp, mix, randomStream } from './math'
import { RAIL, FALLS } from './landmarks'
import { locate, WAVE_TILES, type StageId } from './stages'

// Dimensions are half beam and half waterline length in metres.
export const SHIPS = {
  racer: { width: 0.68, length: 1.54, armor: 1.83, bounty: 1, speed: 0.39 },
  gold: { width: 0.72, length: 1.55, armor: 1.38, bounty: 14, speed: 0.29 },
  fishing: { width: 1.28, length: 3.46, armor: 3.83, bounty: 3, speed: 0.24 },
  lantern: { width: 1.43, length: 5.985, armor: 4.5, bounty: 4, speed: 0.21 },
  gondola: { width: 0.78, length: 5.425, armor: 2.42, bounty: 2, speed: 0.18 },
  treasure: { width: 1.415, length: 3.625, armor: 2.9, bounty: 22, speed: 0.21 },
  tanker: { width: 4.57, length: 15.24, armor: 12.9, bounty: 15, speed: 0.11 },
  bullion: { width: 4.57, length: 15.24, armor: 14, bounty: 85, speed: 0.12 },
  log: { width: 2.33, length: 0.51, armor: 2.55, bounty: 2, speed: 0 },
  iceberg: { width: 2.01, length: 1.94, armor: 7.2, bounty: 6, speed: 0 },
  meteor: { width: 1.54, length: 1.63, armor: 8, bounty: 7, speed: 0 },
  pier: { width: 1.46, length: 5.94, armor: Infinity, bounty: 0, speed: 0 },
}
export type Obstacle = keyof typeof SHIPS
export const GATE_OFFSET = 2.18
export type Item = 'coin' | 'crown' | 'fuel' | 'boost' | 'double' | 'fever' | 'ramp'
export type Kind = Obstacle | Item
export const isObstacle = (k: Kind): k is Obstacle => k in SHIPS
export const isCoin = (k: Kind) => k === 'coin' || k === 'crown'
export const isGold = (k: Kind) => k === 'gold' || k === 'treasure' || k === 'bullion'
export const isTanker = (k: Kind) => k === 'tanker' || k === 'bullion'
export const isBoat = (k: Kind) => isObstacle(k) && !['pier', 'log', 'iceberg', 'meteor'].includes(k)

export interface Entity {
  id: number
  kind: Kind
  x: number
  z: number
  y: number
  x0: number
  age: number
  velocity: number
  vx: number
  lane: number
  prevX: number
  prevZ: number
  removed: boolean
  passed: boolean
  chain: number
  flight: number
  flySpeed: number
  /** Line of impact on the deck, in metres from its centre. */
  strike?: number
  /** Signed flex of the port or starboard breakaway boost marker. */
  gateFlex?: number
  pull: number
  pullX: number
  pullY: number
  pullZ: number
}
export function entity(kind: Kind, x: number, z: number, id = 1, lane = 1): Entity {
  return {
    kind,
    x,
    z,
    x0: x,
    y: 0,
    age: 0,
    velocity: 0,
    vx: 0,
    lane,
    id,
    prevX: x,
    prevZ: z,
    removed: false,
    passed: false,
    chain: 0,
    flight: 0,
    flySpeed: 0,
    pull: 0,
    pullX: 0,
    pullY: 0,
    pullZ: 0,
  }
}

/** Arc followed by an item when the pickup radius pulls it in. */
export function pullPoint(
  e: Entity,
  x: number,
  y: number,
  t: number,
  out: { x: number; y: number; z: number },
) {
  const hop = Math.sin(t * Math.PI),
    delta = e.pullX - x
  out.x = mix(e.pullX, x, t * t) + hop * Math.sign(delta) * Math.min(1.8, 0.4 + Math.abs(delta) * 0.087)
  out.z = mix(e.pullZ, 0, t)
  out.y = mix(e.pullY, y + 0.32, t) + hop * (1.39 + Math.min(0.83, Math.abs(delta) * 0.079))
}

export const TILE = 60
/** All placements are relative to the player, including the first pack at the line. */
export class Course {
  entities: Entity[] = []
  private id = 1
  private rand: () => number
  private cursor = 0
  private tailX = 0
  private slots = 0
  private nextFuel = 185
  private nextTool = 127
  private nextSurprise: number
  private nextRamp = 358
  private nextTile = 0
  private nextFleet = 468
  special = ''
  constructor(seed: number) {
    this.rand = randomStream(seed)
    this.nextSurprise = 710 + this.rand() * 420
  }

  spawn(kind: Kind, x: number, z: number, speed = 0, lane = 1) {
    const obj = entity(kind, x, z, this.id++, lane)
    obj.velocity = speed
    this.entities.push(obj)
    return obj
  }

  private obstacle(stage: StageId): Obstacle {
    const r = this.rand()
    switch (stage) {
      case 'pool':
        return 'racer'
      case 'river':
        return r < 0.15 ? 'fishing' : 'racer'
      case 'bay':
      case 'suez':
        return r < 0.33 ? 'tanker' : r < 0.69 ? 'fishing' : 'racer'
      case 'canal':
      case 'rainbow':
        return r < 0.52 ? 'lantern' : 'racer'
      case 'venice':
        return r < 0.68 ? 'gondola' : 'racer'
      case 'amazon':
      case 'ancient':
      case 'nile':
        return r < 0.43 ? 'log' : r < 0.67 ? 'fishing' : 'racer'
      case 'ice':
        return r < 0.58 ? 'iceberg' : r < 0.75 ? 'tanker' : 'fishing'
      case 'galaxy':
      case 'saturn':
      case 'hole':
      case 'edge':
      case 'lava':
        return r < 0.4 ? 'meteor' : r < 0.57 ? 'tanker' : 'racer'
      default:
        return r < 0.45 ? 'fishing' : r < 0.8 ? 'racer' : 'tanker'
    }
  }

  fill(position: number, pace: number, sight: number, fever: boolean) {
    const rnd = this.rand
    if (!this.cursor) {
      for (let i = 0; i < 5; i++) {
        const x = [-7.8, -3.42, 3.65, 7.5, -6.3][i]
        this.spawn('racer', x, [14, 19, 25, 12, 35][i], pace * (0.41 + i * 0.04), i + 1)
      }
      this.spawn('racer', 0.28, 268, pace * 0.211, 2)
      this.cursor = 12
    }
    while (this.nextTile < position + sight) {
      const at = locate(this.nextTile + 1)
      const tile = Math.floor(at.offset / TILE)
      if (at.stage.id === 'river' && tile === Math.floor(RAIL.at / TILE))
        this.spawn('pier', RAIL.pierX, this.nextTile + (RAIL.at % TILE) - position)
      if (at.stage.id === 'falls') {
        for (const at of [FALLS.brink, FALLS.rapid])
          if (tile === Math.floor(at / TILE))
            this.ramp(this.nextTile + (at % TILE) - position, 0, pace, true, false, at === FALLS.brink)
      }
      if (at.stage.id === 'pacific' && WAVE_TILES.includes(tile)) {
        this.ramp(this.nextTile + 30 - position, 0, pace, false, true)
      }
      if (at.stage.id === 'bermuda' && tile % 2 === 0) {
        this.spawn('boost', 0, this.nextTile + 30 - position)
        for (let j = 0; j < 7; j++)
          this.spawn('crown', Math.sin(j * 1.04) * 2.4, this.nextTile + 36 + j * 2.9 - position)
      }
      if (at.stage.id === 'bay' && tile === 1)
        this.spawn('tanker', -6.45, this.nextTile + 27 - position, pace * 0.105)
      this.nextTile += TILE
    }
    while (this.cursor < position + sight) {
      const d = this.cursor,
        z = d - position,
        { stage, width, lap } = locate(d + 28)
      const open = width - 1.8,
        stageId = stage.id
      const ticket = this.slots++,
        density = 1 + Math.min(1.25, lap * 0.14) + (fever ? 0.32 : 0)
      const segment = 56
      const style = ticket < 2 ? 0 : Math.floor(rnd() * 6)
      const from = clamp(this.tailX, -open, open)
      const target =
        ticket === 0 ? 0 : ticket === 1 ? -2.65 : ticket === 2 ? 0.4 : (rnd() - 0.5) * open * 1.54
      const count = Math.ceil((style === 5 ? 11 : 7) * density)
      for (let i = 0; i < count; i++) {
        const t = i / count
        const curve = style === 1 ? Math.sin(t * 6.28) * 2.8 : style === 2 ? Math.sin(t * 3.14) * 3.66 : 0
        const x = clamp(mix(from, target, t) + curve, -open, open)
        const rich = ticket > 1 && rnd() < 0.059
        this.spawn(rich ? 'crown' : 'coin', x, z + t * segment)
        if ((style === 5 || fever) && ticket > 1) {
          for (const s of [-1, 1])
            this.spawn('coin', clamp(x + s * 1.43, -open, open), z + t * segment + 0.64)
        }
      }
      this.tailX = target
      if (d >= this.nextFuel) {
        const x = (this.nextFuel % 432 < 215 ? -1 : 1) * Math.min(open, 4.12 + 0.44 * open * rnd())
        this.spawn('fuel', x, z + 12)
        this.nextFuel += 199 + rnd() * 78
      }
      if (d >= this.nextTool) {
        const k: Item = ticket < 6 ? 'boost' : rnd() < 0.45 ? 'boost' : rnd() < 0.57 ? 'double' : 'fever'
        this.spawn(k, clamp(target + (rnd() - 0.5) * 5, -open, open), z + 40)
        this.nextTool += 128 + rnd() * 90
      }
      if (d >= this.nextRamp && stageId !== 'falls' && stageId !== 'pacific') {
        this.ramp(z + 28, clamp(this.tailX, -open + 1, open - 1), pace, false)
        this.nextRamp += 494 + 240 * rnd()
      }
      if (ticket >= 2) {
        const n = Math.floor(density * (0.68 + rnd() * 0.93))
        for (let i = 0; i < n; i++) {
          const kind = this.obstacle(stageId)
          const limit = width - SHIPS[kind].width
          const x = ticket < 5 ? (ticket % 2 ? -1 : 1) * 0.71 * open : (rnd() * 2 - 1) * limit
          const at = z + 8 + i * 13 + rnd() * 27
          const speed = pace * SHIPS[kind].speed * (0.82 + 0.36 * rnd())
          this.spawn(kind, x, at, speed, 1 + Math.floor(rnd() * 5))
          if (kind !== 'racer' && rnd() < 0.65) {
            this.spawn('crown', x - Math.sign(x) * (SHIPS[kind].width + 1.18), at + 7, speed)
          }
        }
      }
      if (d >= this.nextFleet) {
        const size = stageId === 'pool' ? 3 : fever ? 12 : 5
        for (let i = 0; i < size; i++) {
          const x = ((i % 3) - 1) * 3.46 + (rnd() - 0.5) * 0.75
          this.spawn('racer', x, z + 16 + Math.floor(i / 3) * 7 + rnd(), pace * 0.28, 1 + (i % 5))
        }
        for (let j = 0; j < 5; j++)
          this.spawn('crown', (j - 2) * 1.78, z + 32 + Math.floor(size / 3) * 7, pace * 0.28)
        this.nextFleet += 408 + rnd() * 312
      }
      if (d >= this.nextSurprise) {
        const r = rnd()
        const x = (rnd() - 0.5) * open
        if (r < 0.62) {
          const kind = stageId === 'bay' || stageId === 'suez' ? 'bullion' : r < 0.3 ? 'treasure' : 'gold'
          this.spawn(kind, x, z + 23, pace * SHIPS[kind].speed)
          this.special =
            kind === 'gold' ? '黄金艇が出現！' : kind === 'treasure' ? '宝船が出現！' : '黄金タンカー出現！'
        } else if (r < 0.86) {
          for (let i = 0; i < 75; i++)
            this.spawn(
              i % 6 ? 'coin' : 'crown',
              clamp(x + ((i % 9) - 4) * 1.4, -open, open),
              z + Math.floor(i / 9) * 3.7,
            )
          this.special = 'コイン大漁区間！'
        } else {
          // Stagger teams between rows, so adjacent riders in the same
          // column do not all wear the same bib. Keep spawn timing and RNG.
          for (let j = 0; j < 20; j++)
            this.spawn(
              'racer',
              clamp(((j % 5) - 2) * 3, -open, open),
              z + Math.floor(j / 5) * 6.3,
              pace * 0.31,
              1 + ((j + 2 * Math.floor(j / 5)) % 5),
            )
          this.special = '大船団が接近中！'
        }
        this.nextSurprise += 940 + rnd() * 1170
      }
      this.cursor += segment
    }
  }
  private ramp(z: number, x: number, pace: number, big: boolean, swell = false, drop = false) {
    this.spawn('ramp', x, z).lane = swell ? 3 : big ? 2 : 1
    const time = big ? 2.3 : 1.36
    for (let i = 1; i <= 7; i++) {
      const a = i / 8
      const obj = this.spawn(i === 4 ? 'crown' : 'coin', x, z + time * pace * a)
      if (drop) obj.lane = 4
      obj.y = (big ? 7 : 2.85) * 4 * a * (1 - a)
    }
  }
}
