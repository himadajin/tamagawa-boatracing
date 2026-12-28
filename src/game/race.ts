import { charging, overall, reward, type Fitted } from './gear'
import { COLLISION, ECONOMY, FUEL, MILESTONES, RACE, SLIP, SPACE, SURGE, type Levels } from './balance'
import { Boat } from './boat'
import {
  chainContact,
  collision,
  contactRatio,
  deflectMarker,
  hardness,
  impactOf,
  jostle,
  swept,
  updateEntity,
  yieldWay,
  type Contact,
} from './collision'
import {
  Course,
  isBoat,
  isGold,
  isMajor,
  isObstacle,
  isTanker,
  SHIPS,
  type Entity,
  type Obstacle,
} from './course'
import { capabilities, D, type Stats } from './economy'
import { clamp } from './math'
import { afloat, dryPassage, locate, ordinal, toughness, type Place } from './stages'

export type Finish = 'fuel' | 'return' | 'recovered'
export type Cue =
  'click' | 'purchase' | 'cash' | 'evolve' | 'boost' | 'splash' | 'bump' | 'flip' | 'heavy' | 'boom' | 'horn'
export type Burst = 'blast' | 'foam' | 'impact' | 'explosion' | 'wave' | 'turbo'
export type GameEvent =
  | { type: 'earn'; amount: D; label: string; important: boolean }
  | { type: 'message'; title: string; line: string; priority: number; keep: boolean }
  | { type: 'sound'; cue: Cue }
  /** A short remark without a prize. */
  | { type: 'note'; label: string }
  | {
      type: 'burst'
      effect: Burst
      x: number
      z: number
      y: number
      count: number
      source?: Obstacle
      id?: number
    }
  /** `hold` nearly freezes the picture for that many seconds. */
  | { type: 'bump'; strength: number; hold?: number }
export interface Result {
  cash: D
  distance: D
  /** Peak speed in km/h. */
  speed: D
  /** Everything broken, directly or through a chain. */
  flips: number
  chain: number
  area: number
  lap: number
  seconds: number
  reason: Finish
}

const loot = ECONOMY.base
export class Race {
  readonly boat = new Boat()
  readonly course: Course
  readonly stats: Stats
  /** Speed along the course when cruising, in m/s. */
  readonly pace: number
  /** How far ahead obstacles are placed, in metres. */
  readonly sight: number
  readonly events: GameEvent[] = []
  elapsed = 0
  /** Position along the course in metres. Everything on it is placed and drawn by this. */
  flow = 0
  /** Distance on the odometer in metres, which follows the speedometer. */
  travelled = 0
  place: Place = locate(0)
  peak = 0
  cash = new D(loot.starting)
  fuel: number
  flips = 0
  bumps = 0
  tankers = 0
  bouncedOffTanker = false
  chain = 0
  restarts = 0
  end: Finish | null = null
  /** The field waits on the line until the throttle opens for the first time. */
  started = false
  /** Progress towards the finishing move, from 0 to 1. At 1 it waits for a hard target. */
  charge = 0
  surges = 0
  /** Powers of ten gained in space on top of the speed that the engine alone reaches. */
  warp = 0
  private returning = false
  private milestone = 0
  private spaceMilestone = 0
  private quiet = 0
  private turning = 0
  private hornAt = -9
  private low = false
  private stageIncome = new D(1)
  private secondsFraction = 0
  constructor(
    readonly levels: Levels,
    seed = 42,
    /** Only used to inspect a later waterway directly. */
    start = 0,
    readonly gear: Fitted | null = null,
  ) {
    this.stats = capabilities(levels)
    this.pace = this.stats.cruise
    this.fuel = this.stats.tank
    this.sight = clamp(this.pace * RACE.sightSeconds, RACE.sight, RACE.maxSight)
    this.course = new Course(seed)
    this.flow = this.travelled = start
    this.place = locate(start)
    this.course.fill(start, this.sight)
    if (start) {
      const { entities } = this.course
      entities.splice(0, entities.length, ...entities.filter((e) => e.z > 40))
    }
    this.message(this.place.stage.name, this.place.stage.line, 2)
  }

  /** Current speed in km/h, exactly as shown on the speedometer. */
  get speed() {
    return Math.min(SPACE.light, this.boat.speed * 3.6 * this.stats.scale * 10 ** this.warp)
  }
  /** Current speed as a share of the speed of light. */
  get light() {
    return this.speed / SPACE.light
  }
  /** Strength of the effects near the speed of light. 0 up to 100,000 km/h, then rising with every digit to 1. */
  get rush() {
    return clamp(Math.log10(this.speed / 1e5) / Math.log10(SPACE.light / 1e5))
  }
  /** Powers of ten above 300 km/h. The course stops getting faster, so effects have to show the rest. */
  get haste() {
    return Math.max(0, Math.log10(this.speed / 300))
  }
  get power() {
    return clamp(this.stats.energy + Math.max(0, this.boat.throttle - 1) * 0.7)
  }
  get ready() {
    return this.charge >= 1
  }
  /** 1 on water, 0 in space. */
  get afloat() {
    return afloat(this.flow)
  }
  /** Below this amount the fuel gauge warns. */
  get reserve() {
    return FUEL.low * this.stats.tank
  }
  get drifting() {
    return this.fuel <= 0
  }
  /** Impact divided by hardness for a square hit at the present speed. */
  advantage(e: Entity) {
    return impactOf(this.boat, e, this.stats) / hardness(e, ordinal(this.place))
  }
  result(reason: Finish = this.end ?? 'return'): Result {
    return {
      cash: this.cash,
      distance: new D(this.travelled),
      speed: new D(Math.round(this.peak)),
      flips: this.flips,
      chain: this.chain,
      area: ordinal(this.place),
      lap: this.place.lap,
      seconds: this.elapsed,
      reason,
    }
  }

  private cue(cue: Cue) {
    this.events.push({ type: 'sound', cue })
  }
  private message(title: string, line = '', priority = 1, keep = false) {
    this.events.push({ type: 'message', title, line, priority, keep })
  }
  private burst(effect: Burst, x = this.boat.x, z = 0, count = 14, y = 0.6, source?: Obstacle, id?: number) {
    this.events.push({
      type: 'burst',
      effect,
      source,
      id,
      x,
      z,
      y,
      count: Math.ceil(count * (1 + Math.min(this.place.lap, 5) * 0.18)),
    })
  }

  private earn(base: number, label: string, important = false) {
    const amount = this.stageIncome.mul(base).mul(overall(this.gear)).round()
    this.cash = this.cash.add(amount)
    this.events.push({ type: 'earn', amount, label, important })
  }

  private refuel(amount: number) {
    // A splash of fuel before the engine has spooled down is not a restart.
    const stalled = this.fuel <= 0 && this.boat.thrust < 0.6
    this.fuel = Math.min(this.stats.tank, this.fuel + amount)
    if (this.fuel > this.reserve * 1.2) this.low = false
    if (stalled) {
      this.restarts++
      this.fuel += FUEL.restart / this.restarts
      this.message('エンジン再始動！', '壊した相手の燃料で、レースを続けます。', 4)
      this.cue('boost')
      this.burst('turbo')
    }
  }

  private equipment(e: Entity) {
    if (e.kind === 'boost') deflectMarker(e, this.boat)
    if (e.passed) return
    const b = this.boat
    const ramp = e.kind === 'ramp'
    const radius = ramp ? (e.lane > 1 ? this.place.width : 2.24) : 2.03
    const reach = ramp ? 1.2 : 1.35
    if (e.z > reach + 1 || e.prevZ < -2 || (e.z < -2 && e.prevZ < -1)) return
    if (!swept(e.prevX - b.previousX, e.prevZ, e.x - b.x, e.z, radius, reach)) return
    // Fixed installations remain in the water behind the boat. Subsequent
    // physics steps must never grant the same jump or turbo twice.
    e.passed = true
    this.cue('boost')
    if (ramp) {
      b.launch(e.lane === 2)
      this.burst('foam')
      if (e.lane > 1) this.message(e.lane === 2 ? '大瀑布ジャンプ' : '大波ジャンプ')
    } else {
      b.boost = Math.max(b.boost, RACE.boostDuration)
      this.burst('turbo')
    }
  }

  private smash(e: Entity, chain: number, sourceX: number, energy: number) {
    const kind = e.kind as Obstacle,
      data = SHIPS[kind],
      b = this.boat
    e.flight = 0.001
    e.chain = chain
    // Whatever the hit left over travels on. A heavy hull adds its own weight.
    const area = ordinal(this.place)
    e.energy = energy + (isMajor(kind) ? COLLISION.weight * hardness(e, area) : 0)
    this.chain = Math.max(this.chain, chain)
    this.flips++
    // Struck like a billiard ball: a square hit sends it straight ahead,
    // an off-centre hit throws it to the side.
    const reach = data.width + (chain > 1 ? 1.6 : 0.586)
    const offset = clamp((e.x - sourceX) / reach, -1, 1)
    const push = 1 - Math.abs(offset)
    e.vx = offset * (9 + b.speed * 0.13) + b.vx * 0.4
    e.lift = 1 - 0.65 * push
    // A struck rival must stay ahead of the chase camera during a high-speed flip.
    e.flySpeed = Math.max(b.speed * 0.77 + 9, b.speed + 4.5) + push * 9
    const big = isTanker(kind)
    if (big) {
      this.tankers++
      // A glancing blow acts on the near edge of the deck. The ship parts
      // from the projected course, even if a chain arrived from the far side.
      // Adding the player's steering velocity here can cancel the entire
      // impulse and pin a capsizing hull to the player's sightline.
      const half = data.width
      e.strike = clamp(b.x + clamp(0.19 * b.vx, -half, half) - e.x, -half, half)
      e.x0 = e.x
      e.vx = (Math.sign(-e.strike) || (e.id % 2 ? -1 : 1)) * (5.4 + (e.id % 4) * 1.04)
      // Beyond 1,000 km/h a share of the speed alone would let the hull fall back onto the player.
      e.flySpeed = Math.max(b.speed * 0.95 + 16, b.speed + 8.5)
    }
    this.refuel(data.fuel * (chain > 1 ? FUEL.chained : 1))
    const label =
      chain > 1
        ? chain + '連鎖'
        : data.blast
          ? '爆破'
          : big
            ? 'タンカー撃破'
            : isGold(kind)
              ? '大当たり'
              : isBoat(kind)
                ? '転覆'
                : '粉砕'
    const links = Math.min(loot.maxChain, chain) - 1
    if (links > 0) this.build(SURGE.link)
    const prize = (b.surge ? SURGE.prize : 1) * reward(this.gear, kind, chain, b.surge > 0)
    this.earn(
      loot.smash * data.bounty * (1 + links * loot.chain) * prize,
      label,
      chain > 1 || data.bounty > 2,
    )
    const heavy = big || kind === 'barge'
    this.cue(heavy ? 'heavy' : isGold(kind) ? 'cash' : data.blast ? 'boom' : 'flip')
    this.burst(
      data.blast ? 'blast' : heavy ? 'explosion' : 'impact',
      e.x,
      e.z,
      heavy ? 49 : 19,
      0.6,
      kind,
      e.id,
    )
    if (big) this.message('タンカー撃破！', '1号艇と接触、タンカーの方が転覆しました。', 4)
    if (isGold(kind)) this.message('大漁ボーナス！', '臨時賞金をお支払いします。', 3)
    if (data.blast) this.detonate(e, data.blast.radius, data.blast.force * toughness(area))
  }
  private detonate(from: Entity, radius: number, force: number) {
    this.burst('wave', from.x, from.z)
    for (const o of this.course.entities) {
      if (!isObstacle(o.kind) || o.flight || o.removed || o.passed) continue
      const { length } = SHIPS[o.kind]
      if (hardness(o, ordinal(this.place)) > force) continue
      if (Math.hypot(o.x - from.x, Math.max(0, Math.abs(o.z - from.z) - length * 0.6)) < radius)
        this.smash(o, from.chain + 1, from.x, 0)
    }
  }

  private obstacle(e: Entity) {
    const b = this.boat
    const contact = collision(b, e, this.stats, ordinal(this.place))
    if (!contact) return
    const refused = contact.type === 'bump' || contact.type === 'slide'
    if (e.kind !== 'pier' && b.surge) return this.strike(e, contact.ratio, true)
    if (
      this.ready &&
      e.kind !== 'pier' &&
      (refused || (contact.type === 'smash' && isMajor(e.kind as Obstacle)))
    ) {
      this.begin()
      return this.strike(e, contact.ratio, true)
    }
    switch (contact.type) {
      case 'near':
        e.passed = true
        if (b.surge || b.shield || this.fuel <= 0 || b.speed - e.velocity < 4) break
        b.push(SLIP.near)
        this.events.push({ type: 'note', label: 'すり抜け加速' })
        break
      case 'smash':
        this.strike(e, contact.ratio)
        break
      case 'bump':
      case 'slide':
        this.repel(e, contact)
        break
      default:
        e.passed = true
    }
  }
  private build(amount: number) {
    if (this.boat.surge) return
    this.quiet = 0
    if (this.ready) return
    this.charge = Math.min(1, this.charge + amount * charging(this.gear))
    if (!this.ready) return
    this.message('大まくり準備完了', '赤く光る船に突っ込めば発動します。', 4)
    this.cue('purchase')
  }
  private begin() {
    this.charge = 0
    this.surges++
    this.boat.surge = SURGE.seconds
    this.message('大まくり！', '橋脚のほかは、何でも突き破れます。', 5)
    this.cue('evolve')
    this.burst('turbo')
  }
  /** `free` breaks anything without losing speed. */
  private strike(e: Entity, ratio: number, free = false) {
    const b = this.boat
    e.passed = true
    // A fast boat covers metres within one step. Launch the wreck from the bow.
    const { length } = SHIPS[e.kind as Obstacle]
    if (ratio < Infinity) e.z = Math.max(e.z, length * 0.5 + 0.6, length - 1.5)
    const cost = hardness(e, ordinal(this.place))
    const surplus = Math.max(free ? 2 * cost : 0, ratio < Infinity ? (ratio - 1) * cost : 0)
    if (free) this.events.push({ type: 'bump', strength: 0.45, hold: cost > 3 ? 0.06 : 0 })
    else if (ratio < Infinity) {
      // Breaking uses up speed. Only the closing speed counts, so a rival ahead
      // never brings the boat below its own pace.
      const closing = b.speed - e.velocity
      if (closing > 0) {
        const left = (e.velocity + closing * (1 - COLLISION.cost / ratio)) / this.pace
        b.throttle = Math.min(b.throttle, Math.max(COLLISION.minimum, left))
      }
      // The harder it was, the longer the picture holds.
      const effort = clamp(1 / ratio)
      this.events.push({ type: 'bump', strength: 0.2 + 0.5 * effort, hold: 0.11 * effort * effort })
      this.build(SURGE.hit * effort * effort)
    }
    // Keep clear of whatever follows right behind while the speed is gone.
    b.shield = Math.max(b.shield, 0.3)
    const energy = COLLISION.transfer * surplus
    this.smash(e, 1, b.x, energy)
    const radius = this.stats.shock
    if (radius > 0) this.shockwave(e.x, e.z, radius, energy, 2)
  }
  /** Break everything within a radius that the given impact can overcome. */
  private shockwave(x: number, z: number, radius: number, impact: number, chain: number) {
    this.burst('wave', x, z)
    for (const o of this.course.entities) {
      if (!isObstacle(o.kind) || o.passed || o.flight || o.removed) continue
      if (Math.hypot(o.z - z, o.x - x) > radius || hardness(o, ordinal(this.place)) > impact) continue
      this.smash(o, chain, x, 0)
    }
  }
  /** One wreck runs into another hull. Energy is divided between them, never multiplied. */
  private collide(from: Entity, other: Entity) {
    const rest = from.energy - hardness(other, ordinal(this.place))
    if (rest < 0) {
      if (jostle(from, other)) this.burst('foam', other.x, other.z, 9)
      return
    }
    const a = SHIPS[from.kind as Obstacle].armor,
      b = SHIPS[other.kind as Obstacle].armor
    const share = (rest * b) / (a + b)
    from.energy = rest - share
    this.smash(other, from.chain + 1, from.x, share)
  }
  private repel(e: Entity, { type, ratio }: Contact) {
    const b = this.boat
    const kind = e.kind as Obstacle
    const major = isMajor(kind)
    const side = b.x < e.x ? -1 : 1
    if (major) {
      // Keep the camera and hull outside long tankers and bridge piers after impact.
      const clearance = SHIPS[kind].width + 0.96
      const away = Math.abs(e.x + side * clearance) > this.place.width ? -side : side
      b.x = clamp(e.x + away * clearance, -this.place.width, this.place.width)
      b.vx = 0
      b.hitKick = away * 7
    }
    if (type === 'slide') {
      this.burst('foam', b.x, 0, 12)
      return
    }
    if (!major) {
      b.hitKick = side * 10
      e.shoveX = -side * 9 * clamp(ratio)
      e.shoveZ = b.speed * 0.75 * clamp(ratio + 0.2)
    }
    this.bumps++
    if (!this.ready) this.charge = Math.max(0, this.charge - SURGE.bump)
    this.fuel = Math.max(0, this.fuel - this.stats.spill)
    e.wear *= COLLISION.wear
    b.shield = COLLISION.shield + (major ? 0.5 : 0)
    const kept = major ? 0.32 : 0.32 + 0.18 * clamp(ratio)
    b.throttle = Math.max(Math.min(b.throttle, COLLISION.minimum), b.throttle * kept)
    b.boost = 0
    this.warp = Math.max(0, this.warp - SPACE.bump)
    this.cue('bump')
    this.burst('foam', b.x, 0, 29)
    this.events.push({ type: 'bump', strength: major ? 0.9 : 0.61 })
    if (isTanker(kind)) {
      this.bouncedOffTanker = true
      this.message('弾き返された！', '船体を強化して、大型船を吹き飛ばそう。', 2)
    } else if (kind !== 'pier')
      this.message('弾き返された！', '速度が足りないか、船体が弱い。もう一度当てれば壊れるかも。', 2)
  }

  /** A rival catching up from behind goes around the player and becomes a target again. */
  private letPast(e: Entity, dt: number) {
    const { width, length } = SHIPS[e.kind as Obstacle]
    if (e.z > length + 2) e.passed = false
    if (e.z > 0 || e.velocity <= this.boat.speed) return
    const offset = e.x - this.boat.x
    if (Math.abs(offset) < width + 1.5) e.x0 += (Math.sign(offset) || (e.id % 2 ? 1 : -1)) * dt * 5
  }

  /** Ships ahead that would repel the boat now switch on a warning lamp. Speeding up may put it out. */
  private warn() {
    const b = this.boat,
      area = ordinal(this.place)
    for (const e of this.course.entities) {
      if (!isBoat(e.kind) || !isObstacle(e.kind)) continue
      const { width, length, armor } = SHIPS[e.kind]
      const gap = e.z - length
      const closing = b.speed - e.velocity
      const near = gap > 0 && gap < Math.max(12, closing * 2.4) && Math.abs(e.x - b.x) < width + 1.6
      const before = e.warned
      e.warned =
        near &&
        !b.surge &&
        !e.flight &&
        !e.passed &&
        contactRatio(b, e, this.stats, area) < (before ? 1.04 : 1)
      if (!e.warned || before || armor < 2.5 || closing < 3 || this.elapsed - this.hornAt < 4) continue
      this.hornAt = this.elapsed
      this.cue('horn')
    }
  }

  private updateObjects(dt: number, travel: number) {
    const objects = this.course.entities
    for (const e of objects) {
      if (isObstacle(e.kind) && e.velocity > 0 && !e.flight && e.z < 130) yieldWay(e, objects, dt)
      if (isObstacle(e.kind) && !e.flight) this.letPast(e, dt)
      updateEntity(e, dt, travel, this.place.width)
    }
    const limit = objects.length
    for (let i = 0; i < limit; i++) {
      const e = objects[i]
      if (e.flight) {
        if (e.flight > 1.258) {
          this.burst('wave', e.x, e.z)
          this.burst('foam', e.x, e.z, 24, 0.6, isObstacle(e.kind) ? e.kind : undefined)
          e.removed = true
        } else if (e.chain < loot.maxChain) {
          for (let j = 0; j < limit; j++) {
            const other = objects[j]
            if (chainContact(e, other)) this.collide(e, other)
          }
        }
      } else if (isObstacle(e.kind)) this.obstacle(e)
      else this.equipment(e)
      if (e.z < -18 || e.age > 90) e.removed = true
    }
    // In-place compaction keeps active memory bounded even for very long laps.
    let index = 0
    for (const e of objects) if (!e.removed) objects[index++] = e
    objects.length = index
  }

  private enter() {
    const stage = this.place.stage
    const loop = this.place.index === 0
    this.stageIncome = new D(stage.odds).mul(D.pow(ECONOMY.lapFactor, this.place.lap))
    this.earn(loop ? loot.lap : loot.stage, loop ? '周回達成' : this.afloat ? '水域到達' : '宙域到達', true)
    this.message(
      loop ? this.place.lap + 1 + '周目　多摩川ボートレース場' : stage.name,
      loop ? 'おかえりなさい。この周から、賞金の桁が変わります。' : stage.line,
      loop ? 6 : 4,
      true,
    )
    this.burst('wave')
    this.cue(loop ? 'evolve' : 'purchase')
  }

  /** The engine burns fuel, not the distance. Recovering speed therefore has a price. */
  private consume(dt: number, gas: boolean) {
    if (this.fuel <= 0 || this.boat.surge) return
    this.fuel = Math.max(0, this.fuel - this.stats.burn * dt * (gas ? 1 : FUEL.idling))
    if (!this.fuel) this.message('燃料切れ', '惰性で進みます。何かを壊せば再始動！', 4)
    else if (this.fuel < this.reserve && !this.low) {
      this.low = true
      this.message('燃料残りわずか', '船や障害物を壊すと補給できます。', 2)
    }
  }

  /** Announce a speed once per run. A boat that cruises beyond the next one as well skips it. */
  private announce() {
    if (this.afloat < 0.5) return this.announceSpace()
    while (this.speed >= (MILESTONES[this.milestone]?.speed ?? Infinity)) {
      const { speed, title, line } = MILESTONES[this.milestone++]
      if (this.stats.top >= (MILESTONES[this.milestone]?.speed ?? Infinity)) continue
      this.message(title, line, 3)
      this.burst('turbo')
      if (speed < 1000) continue
      this.burst('wave')
      this.cue('boom')
      this.events.push({ type: 'bump', strength: 0.4 })
    }
  }

  private announceSpace() {
    const { milestones } = SPACE
    while (this.speed >= (milestones[this.spaceMilestone]?.speed ?? Infinity)) {
      const { title, line } = milestones[this.spaceMilestone++]
      const last = this.spaceMilestone === milestones.length
      this.message(title, line, last ? 5 : 3)
      this.burst('turbo')
      if (!last) continue
      this.burst('wave')
      this.cue('evolve')
      this.events.push({ type: 'bump', strength: 0.5 })
    }
  }
  /** Without water to push through, the speed multiplies until it reaches that of light.
   * Only the speedometer knows. The course and everything on it keep their pace. */
  private ascend(dt: number, powered: boolean) {
    const { from, to } = dryPassage(this.flow)
    if (from > 0 || to <= 0) {
      this.warp = 0
      this.returning = false
      return
    }
    if (powered) this.warp += this.stats.ascent * this.boat.thrust * dt
    else if (this.drifting) this.warp *= Math.exp(-SPACE.fade * dt)
    const { reentry, digits } = SPACE
    this.warp = Math.min(this.warp, Math.log10(this.stats.ceiling / this.stats.top), (digits * to) / reentry)
    if (to > reentry || this.returning) return
    this.returning = true
    this.message('大気圏に再突入', '地上の速度に戻ります。', 4)
    this.burst('turbo')
  }

  /** Turning with the throttle closed pays back part of the lost speed when it opens again. */
  private turn(dt: number, input: number, gas: boolean) {
    const b = this.boat
    if (!gas) {
      if (Math.abs(input) > 0.35 && b.throttle > 0.3 && !b.air) this.turning += dt
      return
    }
    if (this.turning >= SLIP.shortest && this.fuel > 0) {
      b.push(Math.min(SLIP.most, this.turning * SLIP.turn))
      this.events.push({ type: 'note', label: '旋回加速' })
    }
    this.turning = 0
  }

  /** The same fixed step runs in the browser and in the headless balance simulation. */
  step(dt: number, input: number, gas = true) {
    if (this.end) return
    if (!this.started) {
      if (!gas) return
      this.started = true
    }
    this.elapsed += dt
    const b = this.boat
    const powered = (this.fuel > 0 || b.surge > 0) && (gas || b.boost > 0)
    this.turn(dt, input, gas)
    this.quiet += dt
    if (!this.ready && this.quiet > SURGE.patience) this.charge = Math.max(0, this.charge - SURGE.fade * dt)
    const motion = b.update(dt, clamp(input, -1, 1), this.place, this.stats, this.elapsed, powered)
    const travel = b.speed * dt
    this.consume(dt, gas)
    if (motion.landed) {
      this.burst('foam', b.x, 0, 46)
      this.cue(this.afloat ? 'splash' : 'bump')
      this.events.push({ type: 'bump', strength: 0.36 })
      const impact = (COLLISION.splash * this.stats.strength * b.speed) / COLLISION.reference
      this.shockwave(b.x, 1, COLLISION.landing, impact, 1)
    }
    const before = ordinal(this.place)
    this.flow += travel
    this.ascend(dt, powered)
    this.travelled += (this.speed / 3.6) * dt
    this.place = locate(this.flow)
    if (ordinal(this.place) !== before) this.enter()
    this.peak = Math.max(this.peak, this.speed)
    this.announce()
    this.course.fill(this.flow, this.sight)
    if (this.course.special) {
      this.message(this.course.special)
      this.course.special = ''
    }
    this.updateObjects(dt, travel)
    this.warn()
    if (this.fuel <= 0 && b.speed < FUEL.halt) this.end = 'fuel'
  }

  advance(elapsed: number, input: number, gas = true) {
    this.secondsFraction += Math.min(elapsed, 0.25)
    while (this.secondsFraction >= RACE.step && !this.end) {
      this.step(RACE.step, input, gas)
      this.secondsFraction -= RACE.step
    }
  }
}
