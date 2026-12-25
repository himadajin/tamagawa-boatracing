import { clamp, randomStream } from './math'
import { RAIL, FALLS } from './landmarks'
import { isSpace, locate, ordinal, WAVE_TILES, type StageId } from './stages'

interface Hull {
  /** Half beam and half waterline length in metres. */
  width: number
  length: number
  /** Jumping above this clears the obstacle. */
  height: number
  armor: number
  bounty: number
  /** Fuel recovered from the wreck, in tank units. */
  fuel: number
  /** Own speed in m/s, independent of the player. */
  speed: number
  /** Breaks everything softer than `force` within `radius` metres. */
  blast?: { radius: number; force: number }
}
const hulls = <K extends string>(table: Record<K, Hull>) => table
export const SHIPS = hulls({
  // Hardness and fuel are relative to a racer, which counts as 1.
  buoy: { width: 0.46, length: 0.46, height: 1.3, armor: 0.2, bounty: 0.2, fuel: 0.6, speed: 0 },
  skiff: { width: 0.84, length: 2.8, height: 1.4, armor: 0.6, bounty: 0.7, fuel: 1.8, speed: 2.6 },
  racer: { width: 0.68, length: 1.54, height: 1.49, armor: 1, bounty: 1, fuel: 3.2, speed: 5.5 },
  gold: { width: 0.72, length: 1.55, height: 1.49, armor: 0.9, bounty: 8, fuel: 6, speed: 6 },
  gondola: { width: 0.78, length: 5.425, height: 1.49, armor: 1.2, bounty: 1.6, fuel: 3.4, speed: 1.6 },
  log: { width: 2.33, length: 0.51, height: 0.65, armor: 1.3, bounty: 1, fuel: 2, speed: 0 },
  container: { width: 1.22, length: 3.03, height: 1.4, armor: 2.4, bounty: 2.6, fuel: 3.6, speed: 0 },
  fishing: { width: 1.28, length: 3.46, height: 1.49, armor: 2.6, bounty: 3.4, fuel: 4.6, speed: 3.6 },
  treasure: { width: 1.415, length: 3.625, height: 1.49, armor: 2, bounty: 14, fuel: 7, speed: 3 },
  probe: { width: 1.62, length: 1.4, height: 1.9, armor: 2, bounty: 14, fuel: 7, speed: 3 },
  lantern: { width: 1.43, length: 5.985, height: 1.49, armor: 3.4, bounty: 4.5, fuel: 5, speed: 2.6 },
  iceberg: { width: 2.01, length: 1.94, height: 1.49, armor: 4.5, bounty: 6, fuel: 5, speed: 0 },
  meteor: { width: 1.54, length: 1.63, height: 1.49, armor: 5, bounty: 7, fuel: 5, speed: 0 },
  // Large ships carrying fuel. The only things that explode.
  barge: {
    width: 2.5,
    length: 8,
    height: 2.6,
    armor: 5,
    bounty: 9,
    fuel: 11,
    speed: 1.8,
    blast: { radius: 12, force: 3.4 },
  },
  tanker: {
    width: 4.57,
    length: 15.24,
    height: 4.8,
    armor: 11,
    bounty: 18,
    fuel: 14,
    speed: 2.4,
    blast: { radius: 14, force: 5 },
  },
  bullion: { width: 4.57, length: 15.24, height: 4.8, armor: 11, bounty: 60, fuel: 14, speed: 2.4 },
  pier: { width: 1.46, length: 5.94, height: 8, armor: Infinity, bounty: 0, fuel: 0, speed: 0 },
})
export type Obstacle = keyof typeof SHIPS
export const GATE_OFFSET = 2.18
export type Item = 'boost' | 'ramp'
export type Kind = Obstacle | Item
export const isObstacle = (k: Kind): k is Obstacle => k in SHIPS
export const isGold = (k: Kind) => k === 'gold' || k === 'treasure' || k === 'probe' || k === 'bullion'
export const isTanker = (k: Kind) => k === 'tanker' || k === 'bullion'
const adrift: Kind[] = ['pier', 'buoy', 'log', 'container', 'iceberg', 'meteor', 'probe']
export const isBoat = (k: Kind) => isObstacle(k) && !adrift.includes(k)
/** Too heavy to be shoved aside. The player is deflected around it. */
export const isMajor = (k: Kind) => isTanker(k) || k === 'pier' || k === 'iceberg' || k === 'barge'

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
  /** Impact a flying wreck delivers to the next obstacle. */
  energy: number
  /** Height of the flight. A square hit skims the water, a glancing one goes over. */
  lift: number
  /** Remaining share of the original hardness. */
  wear: number
  /** Decaying velocity after being struck without breaking. */
  shoveX: number
  shoveZ: number
  /** The crew has noticed a boat approaching that their hull would repel. */
  warned: boolean
  /** Age at which a wreck last ran into this hull without breaking it. */
  jolt: number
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
    energy: 0,
    lift: 1,
    wear: 1,
    shoveX: 0,
    shoveZ: 0,
    warned: false,
    jolt: -9,
  }
}

export const TILE = 60
const SEGMENT = 56

type Pattern = 'loose' | 'file' | 'row' | 'convoy' | 'pack'
interface Traffic {
  /** What belongs on this water, with relative frequencies. */
  craft: Partial<Record<Obstacle, number>>
  /** Large ships, each surrounded by a few small craft. */
  large?: Obstacle[]
}
// Every kind needs a reason to be there. The race course itself only holds racers.
// They keep following the player, but local craft take over further out.
const traffic: Record<StageId, Traffic> = {
  pool: { craft: { racer: 1 } },
  river: { craft: { racer: 5, skiff: 3, fishing: 1.4, log: 1.2 } },
  airport: { craft: { racer: 4, skiff: 2, fishing: 2.6, buoy: 1.4 } },
  bay: { craft: { racer: 3, fishing: 3, container: 1.6, buoy: 1.6 }, large: ['tanker', 'barge'] },
  canal: { craft: { racer: 3, skiff: 2.4, lantern: 3 }, large: ['barge'] },
  rainbow: { craft: { racer: 3, lantern: 3, fishing: 1, buoy: 1.4 }, large: ['tanker', 'barge'] },
  pacific: { craft: { racer: 2.4, fishing: 4, container: 2.4 }, large: ['tanker'] },
  venice: { craft: { racer: 2, gondola: 6, skiff: 2 } },
  suez: { craft: { racer: 2, skiff: 1.6, container: 2.4, buoy: 1.4 }, large: ['tanker', 'barge'] },
  nile: { craft: { racer: 2, skiff: 3, fishing: 3, log: 1.6 } },
  amazon: { craft: { racer: 1.6, skiff: 2.6, fishing: 2, log: 4 } },
  falls: { craft: { racer: 3, log: 4, skiff: 2 } },
  ice: { craft: { racer: 1.4, iceberg: 5, fishing: 2 }, large: ['tanker'] },
  bermuda: { craft: { racer: 2, fishing: 3, container: 3 }, large: ['tanker', 'barge'] },
  ancient: { craft: { racer: 2, log: 5, fishing: 2 } },
  lava: { craft: { racer: 2.4, meteor: 5 } },
  galaxy: { craft: { racer: 2.4, meteor: 5 }, large: ['tanker'] },
  saturn: { craft: { racer: 2, meteor: 6 }, large: ['tanker'] },
  hole: { craft: { racer: 2, meteor: 6 }, large: ['tanker'] },
  edge: { craft: { racer: 2, meteor: 5 }, large: ['tanker'] },
}
/** A rare find worth a fortune. Nothing made of wood survives lava or space. */
const relic = (stage: StageId): Obstacle =>
  stage === 'pool' || stage === 'lava' ? 'gold' : isSpace(stage) ? 'probe' : 'treasure'
const relicName: Partial<Record<Obstacle, string>> = {
  gold: '黄金艇が出現！',
  treasure: '宝船が出現！',
  probe: '黄金の探査機を発見！',
  bullion: '黄金タンカー出現！',
}
const opening: Pattern[] = ['loose', 'file', 'loose', 'row']

/** All placements are relative to the player, including the first pack at the line. */
export class Course {
  entities: Entity[] = []
  private id = 1
  private rand: () => number
  private cursor = 0
  private slots = 0
  private nextGate = 640
  private nextSurprise: number
  private nextRamp = 760
  private nextTile = 0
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
  private bib() {
    return 1 + Math.floor(this.rand() * 5)
  }
  /** Skip a position already taken instead of spawning interpenetrating hulls. */
  private place(kind: Obstacle, x: number, z: number, width: number, speed = SHIPS[kind].speed) {
    const a = SHIPS[kind]
    const limit = width - a.width
    const at = clamp(x, -limit, limit)
    for (let i = this.entities.length - 1; i >= Math.max(0, this.entities.length - 40); i--) {
      const o = this.entities[i]
      if (!isObstacle(o.kind)) continue
      const b = SHIPS[o.kind]
      if (Math.abs(o.x - at) < a.width + b.width + 0.35 && Math.abs(o.z - z) < a.length + b.length + 0.6)
        return
    }
    return this.spawn(kind, at, z, speed, this.bib())
  }

  private pick(stage: StageId): Obstacle {
    const entries = Object.entries(traffic[stage].craft) as [Obstacle, number][]
    let r = this.rand() * entries.reduce((n, [, weight]) => n + weight, 0)
    for (const [kind, weight] of entries) if ((r -= weight) <= 0) return kind
    return 'racer'
  }
  private choose(stage: StageId, area: number): Pattern {
    if (this.slots <= opening.length) return opening[this.slots - 1]
    const r = this.rand()
    if (traffic[stage].large && r < 0.3) return 'convoy'
    // Tight groups only pay off once a wreck has energy to spare.
    if (area > 5 && r < 0.3 + Math.min(0.3, area * 0.02)) return 'pack'
    return r < 0.72 ? 'loose' : r < 0.87 ? 'file' : 'row'
  }

  // Early targets stand far enough apart to be aimed at one by one.
  private pattern(stage: StageId, area: number, z: number, x: number, width: number) {
    const rnd = this.rand
    const open = width - 1.2
    const spread = (n: number) => {
      // Divide the width into lanes, so that there is always something to aim at and a way past.
      const first = Math.floor(rnd() * 3)
      for (let i = 0; i < n; i++) {
        const lane = ((i + first) % 3) - 1
        this.place(
          this.pick(stage),
          lane * open * 0.62 + (rnd() - 0.5) * open * 0.5,
          z + ((i + rnd() * 0.6) * SEGMENT) / n,
          width,
        )
      }
    }
    const extra = Math.min(4, Math.floor(area / 3))
    switch (this.choose(stage, area)) {
      case 'loose':
        spread(3 + extra)
        break
      case 'file':
        for (let i = 0; i < 3; i++) this.place('racer', x, z + 4 + i * 15, width)
        spread(1 + extra)
        break
      case 'row':
        for (let i = -1; i <= 1; i++) this.place('racer', x * 0.4 + i * 4.6, z + 22 + i * 2.5, width)
        spread(1 + extra)
        break
      case 'convoy': {
        const large = traffic[stage].large!
        const kind = large[Math.floor(rnd() * large.length)]
        const { width: beam, length, speed } = SHIPS[kind]
        this.place(kind, x, z + 26, width)
        for (const side of [-1, 1])
          this.place(this.pick(stage), x + side * (beam + 2.4), z + 26 + side * length * 0.5, width, speed)
        spread(1 + extra)
        break
      }
      case 'pack':
        for (let row = 0; row < 3; row++)
          for (let i = 0; i <= row; i++)
            this.place('racer', x + (i - row / 2) * 3.1, z + 14 + row * 5.6, width)
        spread(extra)
        break
    }
  }

  fill(position: number, sight: number) {
    const rnd = this.rand
    if (!this.cursor) {
      const { width } = locate(0)
      for (let i = 0; i < 5; i++) {
        const x = [-7.8, -3.42, 3.65, 7.5, -6.3][i]
        this.spawn('racer', x, [14, 19, 25, 12, 35][i], SHIPS.racer.speed + i * 0.3, i + 1)
      }
      // Dead ahead, once the boat has gathered enough speed to flip it.
      this.place('racer', 0.2, 40, width)
      this.cursor = 62
    }
    while (this.nextTile < position + sight) {
      const at = locate(this.nextTile + 1)
      const tile = Math.floor(at.offset / TILE)
      if (at.stage.id === 'river' && tile === Math.floor(RAIL.at / TILE))
        this.spawn('pier', RAIL.pierX, this.nextTile + (RAIL.at % TILE) - position)
      if (at.stage.id === 'falls') {
        for (const at of [FALLS.brink, FALLS.rapid])
          if (tile === Math.floor(at / TILE))
            this.spawn('ramp', 0, this.nextTile + (at % TILE) - position, 0, 2)
      }
      if (at.stage.id === 'pacific' && WAVE_TILES.includes(tile))
        this.spawn('ramp', 0, this.nextTile + 30 - position, 0, 3)
      if (at.stage.id === 'bermuda' && tile % 4 === 0) this.spawn('boost', 0, this.nextTile + 30 - position)
      this.nextTile += TILE
    }
    while (this.cursor < position + sight) {
      const d = this.cursor,
        z = d - position,
        { stage, width } = locate(d + 28)
      const open = width - 1.8,
        id = stage.id
      this.slots++
      const x = (rnd() - 0.5) * open * 1.3
      this.pattern(id, ordinal(locate(d + 28)), z, x, width)
      if (d >= this.nextGate && id !== 'pool') {
        this.spawn('boost', clamp(x + (rnd() - 0.5) * 5, -open, open), z - 9)
        this.nextGate += 190 + rnd() * 150
      }
      if (d >= this.nextRamp && id !== 'pool' && id !== 'falls' && id !== 'pacific') {
        this.spawn('ramp', clamp((rnd() - 0.5) * open, -open + 1, open - 1), z + 50)
        this.nextRamp += 494 + 240 * rnd()
      }
      if (d >= this.nextSurprise) {
        const r = rnd()
        const at = (rnd() - 0.5) * open
        if (r < 0.7 || id === 'pool') {
          const kind = id === 'bay' || id === 'suez' ? 'bullion' : r < 0.35 ? relic(id) : 'gold'
          this.place(kind, at, z + 48, width)
          this.special = relicName[kind]!
        } else {
          // Stagger teams between rows, so adjacent riders in the same
          // column do not all wear the same bib.
          for (let j = 0; j < 15; j++)
            this.spawn(
              'racer',
              clamp(((j % 5) - 2) * 3.4, -open, open),
              z + SEGMENT + Math.floor(j / 5) * 9,
              SHIPS.racer.speed,
              1 + ((j + 2 * Math.floor(j / 5)) % 5),
            )
          this.special = '大船団が接近中！'
          this.cursor += SEGMENT
        }
        this.nextSurprise += 740 + rnd() * 900
      }
      this.cursor += SEGMENT
    }
  }
}
