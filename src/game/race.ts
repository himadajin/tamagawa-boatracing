import { ECONOMY, MILESTONES, RACE, type Levels } from './balance'
import { Boat } from './boat'
import { chainContact, collision, swept, updateEntity, deflectMarker } from './collision'
import {
  Course,
  pullPoint,
  isBoat,
  isCoin,
  isGold,
  isObstacle,
  isTanker,
  SHIPS,
  type Entity,
  type Item,
  type Obstacle,
} from './course'
import { capabilities, D, scrollSpeed, type Stats } from './economy'
import { clamp } from './math'
import { locate, ordinal, type Place } from './stages'

export type Finish = 'fuel' | 'broken' | 'return' | 'recovered'
export type Cue =
  | 'coin'
  | 'click'
  | 'purchase'
  | 'cash'
  | 'evolve'
  | 'fever'
  | 'boost'
  | 'splash'
  | 'bump'
  | 'flip'
  | 'heavy'
  | 'boom'
export type Burst =
  'gold' | 'foam' | 'impact' | 'explosion' | 'wave' | 'turbo' | 'sonic' | 'plasma' | 'light' | 'warp'
export type GameEvent =
  | { type: 'earn'; amount: D; label: string; important: boolean }
  | { type: 'message'; title: string; line: string; priority: number; keep: boolean }
  | { type: 'sound'; cue: Cue }
  | { type: 'burst'; effect: Burst; x: number; z: number; y: number; count: number; source?: Obstacle }
  | { type: 'bump'; strength: number }
export interface Result {
  cash: D
  distance: D
  speed: D
  flips: number
  combo: number
  area: number
  lap: number
  seconds: number
  coins: number
  fevers: number
  chain: number
  reason: Finish
}

const loot = ECONOMY.base
export class Race {
  readonly boat = new Boat()
  readonly course: Course
  readonly stats: Stats
  readonly pace: number
  readonly events: GameEvent[] = []
  readonly bestBefore: D
  readonly milestones: Set<number>
  elapsed = 0
  flow = 0
  place: Place = locate(0)
  distance = new D(0)
  speed = new D(0)
  peak = new D(0)
  cash = new D(loot.starting)
  fuel: number = RACE.fuel
  combo = 0
  maxCombo = 0
  comboTime = 0
  gauge = 0
  fever = 0
  feverTime = 0
  fevers = 0
  feverCooldown = 0
  double = 0
  flips = 0
  tankers = 0
  bouncedOffTanker = false
  coins = 0
  chain = 0
  end: Finish | null = null
  private nextPayout = RACE.distanceInterval
  private low = false
  private record = false
  private stageIncome: D
  private secondsFraction = 0
  private nextMilestone = 0
  private barrierDelay = 0
  constructor(
    readonly levels: Levels,
    seed = 42,
    best = new D(0),
    milestones: number[] = [],
  ) {
    this.bestBefore = best
    this.milestones = new Set(milestones)
    this.stats = capabilities(levels)
    this.stageIncome = this.stats.income.mul(this.place.stage.odds)
    this.pace = scrollSpeed(this.stats.log, 1)
    this.course = new Course(seed)
    this.course.fill(0, this.pace, RACE.sight, false)
    this.message('多摩川ボートレース場', this.place.stage.line, 2)
  }

  get multiplier() {
    return (
      Math.min(RACE.maxComboMultiplier, 1 + this.combo * RACE.comboRamp) *
      (this.fever ? RACE.feverPayout : 1) *
      (this.double ? 2 : 1)
    )
  }
  get fuelRate() {
    // Later waters put more load on an underpowered engine. Upgrading reduces that load.
    const sea = this.place.index
    const exposure = Math.max(0, sea - 1.18 - (this.levels.motor - 1) * 0.076)
    return 1 + 0.18 * this.place.lap + 0.026 * sea + 0.77 * exposure + Math.max(0, exposure - 1.7) * 1.33
  }
  get streak() {
    return this.comboTime / RACE.comboWindow
  }
  get power() {
    return clamp(this.stats.energy + Math.max(0, this.boat.throttle - 1) * 0.31)
  }
  result(reason: Finish = this.end ?? 'return'): Result {
    return {
      cash: this.cash,
      distance: this.distance,
      speed: this.peak,
      flips: this.flips,
      combo: this.maxCombo,
      area: ordinal(this.place),
      lap: this.place.lap,
      seconds: this.elapsed,
      coins: this.coins,
      fevers: this.fevers,
      chain: this.chain,
      reason,
    }
  }

  private cue(cue: Cue) {
    this.events.push({ type: 'sound', cue })
  }
  private message(title: string, line = '', priority = 1, keep = false) {
    this.events.push({ type: 'message', title, line, priority, keep })
  }
  private burst(effect: Burst, x = this.boat.x, z = 0, count = 14, y = 0.6, source?: Obstacle) {
    this.events.push({
      type: 'burst',
      effect,
      source,
      x,
      z,
      y,
      count: Math.ceil(count * (1 + Math.min(this.place.lap, 5) * 0.18)),
    })
  }

  private earn(base: number, label = '', energy = 0, important = false) {
    if (energy > 0) {
      this.combo++
      this.comboTime = RACE.comboWindow
      this.maxCombo = Math.max(this.combo, this.maxCombo)
    }
    const velocity = Math.max(0.22, this.boat.throttle) ** ECONOMY.speedExponent
    const amount = this.stageIncome.mul(base * this.multiplier * velocity).round()
    this.cash = this.cash.add(amount)
    if (label) this.events.push({ type: 'earn', amount, label, important })
    if (this.fever > 0) {
      this.fever = Math.max(
        0,
        Math.min(RACE.feverMaxDuration - this.feverTime, this.fever + Math.min(0.144, energy * 0.0094)),
      )
    } else if (!this.feverCooldown) {
      this.gauge = Math.min(100, this.gauge + energy * this.stats.charge)
      if (this.gauge >= 100) this.startFever()
    }
  }

  private startFever() {
    this.fevers++
    this.gauge = 0
    this.fever = RACE.feverDuration
    this.feverTime = 0
    this.burst('wave')
    this.burst('gold', this.boat.x, 0, 76)
    this.cue('fever')
    this.message('FEVER!', `賞金 ×${RACE.feverPayout}　速度 ×${RACE.feverSpeed}　無敵`, 5)
    // Populate the visible water immediately. New placement tiles catch up beyond the horizon.
    for (let i = 0; i < 23; i++) {
      const x = Math.sin(i * 0.23) * Math.min(this.place.width - 1.5, 6.8)
      this.course.spawn(i % 12 ? 'coin' : 'crown', x + (i % 2 ? 1 : -1) * 1.08, 9 + i * 4.41)
    }
    for (let j = 0; j < 6; j++)
      this.course.spawn('racer', ((j % 3) - 1) * 3.15, 48 + j * 7, this.pace * 0.19, 1 + (j % 5))
  }

  private refuel(amount: number) {
    this.fuel = Math.min(RACE.tank, this.fuel + amount)
    if (this.fuel > 16) this.low = false
  }

  private collect(e: Entity) {
    const kind = e.kind as Item
    const b = this.boat
    // Fixed installations remain in the water behind the boat. Subsequent
    // physics steps must never grant the same jump or turbo twice.
    if (kind === 'boost' || kind === 'ramp') e.passed = true
    else e.removed = true
    if (isCoin(kind)) {
      const rich = kind === 'crown'
      this.coins++
      this.earn(rich ? loot.crown : loot.coin, rich ? '高額コイン' : 'コイン', rich ? 2.55 : 1.03, rich)
      this.cue(rich ? 'cash' : 'coin')
      this.burst('gold', b.x, 0.35, rich ? 16 : 5, b.height + 0.88)
      return
    }
    if (kind === 'ramp') {
      b.launch(e.lane === 2)
      this.earn(
        loot.jump * (e.lane === 2 ? 6 : e.lane === 3 ? 3 : 1),
        e.lane === 2 ? '大瀑布ジャンプ' : e.lane === 3 ? '大波ジャンプ' : 'ジャンプ',
        5,
        true,
      )
      this.cue('boost')
      this.burst('foam')
    } else if (kind === 'fuel') {
      this.refuel(RACE.fuelCan)
      this.earn(loot.fuel, '燃料 ＋' + RACE.fuelCan, 2, true)
      this.cue('purchase')
      this.burst('turbo')
    } else if (kind === 'boost') {
      b.boost = Math.max(b.boost, RACE.boostDuration)
      this.earn(loot.boost, 'ブースト', 3)
      this.cue('boost')
      this.burst('turbo')
    } else if (kind === 'double') {
      this.double = RACE.doubleDuration
      this.earn(loot.double, '賞金 ×2', 3, true)
      this.cue('cash')
      this.burst('gold', b.x, 0, 23)
    } else {
      this.earn(loot.fever, 'フィーバー＋', 22, true)
      this.cue('purchase')
      this.burst('wave')
    }
  }

  private pickup(e: Entity, dt: number) {
    if (e.kind === 'boost') deflectMarker(e, this.boat)
    if (e.passed) return
    const b = this.boat,
      coin = isCoin(e.kind)
    if (e.pull > 0) {
      e.pull = Math.min(1, e.pull + dt * 4.06)
      const t = e.pull
      pullPoint(e, b.x, b.height, t, e)
      if (t >= 1) this.collect(e)
      return
    }
    const ramp = e.kind === 'ramp'
    const radius = coin
      ? this.stats.magnet + (this.fever ? 8 : 0)
      : ramp
        ? e.lane > 1
          ? this.place.width
          : 2.24
        : e.kind === 'boost'
          ? 2.03
          : this.stats.pickup
    const reach = coin ? Math.min(65, 1.67 + radius * 0.93) : ramp ? 1.2 : 1.35
    if (e.z > reach + 1 || e.prevZ < -2 || (e.z < -2 && e.prevZ < -1)) return
    if (coin && e.y > b.height + 1.55 && this.stats.magnet < 4 && !this.fever) return
    if (!swept(e.prevX - b.previousX, e.prevZ, e.x - b.x, e.z, radius, reach)) return
    if (coin && (radius > 1.4 || Math.abs(e.x - b.x) > 0.5)) {
      e.pull = 0.001
      e.pullX = e.x
      e.pullZ = e.z
      e.pullY = e.y
    } else this.collect(e)
  }

  private smash(e: Entity, chain: number, sourceX: number) {
    const kind = e.kind as Obstacle,
      data = SHIPS[kind]
    e.flight = 0.001
    e.chain = chain
    this.chain = Math.max(this.chain, chain)
    const direction = Math.sign(e.x - sourceX) || (e.id % 2 ? -1 : 1)
    e.vx = direction * (4.52 + (e.id % 4) * 1.24) + this.boat.vx * 0.51
    // A struck rival must stay ahead of the chase camera during a high-speed flip.
    e.flySpeed = Math.max(this.boat.speed * 0.77 + 9, this.boat.speed + 4.5)
    const big = isTanker(kind)
    if (big) {
      this.tankers++
      // A glancing blow acts on the near edge of the deck. The ship parts
      // from the projected course, even if a chain arrived from the far side.
      // Adding the player's steering velocity here can cancel the entire
      // impulse and pin a capsizing hull to the player's sightline.
      const half = data.width,
        b = this.boat
      e.strike = clamp(b.x + clamp(0.19 * b.vx, -half, half) - e.x, -half, half)
      e.x0 = e.x
      e.vx = (Math.sign(-e.strike) || direction) * (5.4 + (e.id % 4) * 1.04)
      e.flySpeed = this.boat.speed * 0.95 + 16
    }
    if (isBoat(kind)) this.flips++
    this.refuel(RACE.refuelOnCrash * Math.min(1.8, 0.5 + Math.log2(chain) * 0.27))
    const chainFactor = 1 + Math.min(8, chain - 1) * 0.28
    const bonus = isGold(kind) ? 1 + this.stats.turn * 0.23 : 1
    const label =
      chain > 1
        ? chain + '連鎖'
        : big
          ? 'タンカー撃破'
          : isGold(kind)
            ? '大当たり'
            : isBoat(kind)
              ? '転覆'
              : '粉砕'
    this.earn(
      (chain > 1 ? loot.chain : loot.crash) * data.bounty * chainFactor * bonus,
      label,
      chain > 1 ? 3.3 : 6.1,
      true,
    )
    this.cue(big ? 'heavy' : isGold(kind) ? 'cash' : 'flip')
    this.burst(big ? 'explosion' : 'impact', e.x, e.z, big ? 49 : 19, 0.6, kind)
    this.burst('gold', e.x, e.z, isGold(kind) ? 52 : 12)
    if (big) this.message('タンカー撃破！', '1号艇と接触、タンカーの方が転覆しました。', 4)
    if (isGold(kind)) {
      this.message('大漁ボーナス！', '臨時賞金をお支払いします。', 3)
      for (let i = 0; i < 20; i++)
        this.course.spawn(i % 3 ? 'coin' : 'crown', e.x + Math.sin(i * 2.8) * 2.73, e.z + 6 + i * 1.21)
    }
    if (chain === 1) {
      this.events.push({ type: 'bump', strength: big ? 0.63 : 0.29 })
      this.boat.throttle *= this.fever ? 1 : 1 - 0.13 / this.stats.resilience
    }
  }

  private obstacle(e: Entity) {
    const b = this.boat
    const hit = collision(b, e, this.stats, this.place.lap, !!this.fever)
    if (!hit) return
    e.passed = true
    if (hit === 'smash') {
      this.smash(e, 1, b.x)
      const radius = this.stats.shock
      if (radius > 0) {
        this.burst('wave', e.x, e.z)
        for (const target of this.course.entities) {
          if (!isObstacle(target.kind) || target.passed || target.flight || target.removed) continue
          if (SHIPS[target.kind].armor * (1 + this.place.lap * 0.38) > this.stats.strength * 1.02) continue
          if (Math.hypot(target.z - e.z, target.x - e.x) < radius) this.smash(target, 2, e.x)
        }
      }
    } else if (hit === 'bump' || hit === 'slide') {
      const major = isTanker(e.kind) || e.kind === 'pier' || e.kind === 'iceberg'
      const side = b.x < e.x ? -1 : 1
      b.hitKick = side * (major ? 18 : 11)
      // Keep the camera and hull outside long tankers and bridge piers after impact.
      if (major) {
        const clearance = SHIPS[e.kind as Obstacle].width + 0.96
        const away = Math.abs(e.x + side * clearance) > this.place.width ? -side : side
        b.x = clamp(e.x + away * clearance, -this.place.width, this.place.width)
        b.vx = 0
        b.hitKick = away * 7
      }
      if (hit === 'slide') {
        this.burst('foam', b.x, 0, 12)
        if (isTanker(e.kind)) this.earn(loot.near, 'すり抜け', 3, true)
        return
      }
      b.shield = major ? 1.68 : 1.13
      b.throttle *= major ? 0.26 : 0.48
      b.integrity -= (major ? 34 : 12) / this.stats.resilience
      this.cue('bump')
      this.burst('foam', b.x, 0, 29)
      this.events.push({ type: 'bump', strength: major ? 0.9 : 0.61 })
      if (isTanker(e.kind)) {
        this.bouncedOffTanker = true
        this.message('弾き返された！', '船体を強化して、大型船を吹き飛ばそう。', 2)
      } else if (this.elapsed < 35) this.message('接触・減速', 'すれすれで抜くとニアミス賞金です。')
    } else if (hit === 'near') this.earn(loot.near, 'ニアミス', 4, true)
    else if (hit === 'pass') this.earn(loot.pass, '追い越し', 1.87)
  }

  private updateObjects(dt: number, travel: number) {
    const objects = this.course.entities
    for (const e of objects) updateEntity(e, dt, travel, this.place.width)
    const limit = objects.length
    for (let i = 0; i < limit; i++) {
      const e = objects[i]
      if (e.flight) {
        if (e.flight > 1.258) {
          this.burst('wave', e.x, e.z)
          this.burst('foam', e.x, e.z, 24, 0.6, isObstacle(e.kind) ? e.kind : undefined)
          e.removed = true
        } else if (e.chain < 12) {
          for (let j = 0; j < limit; j++) {
            const other = objects[j]
            if (chainContact(e, other)) this.smash(other, e.chain + 1, e.x)
          }
        }
      } else if (isObstacle(e.kind)) this.obstacle(e)
      else this.pickup(e, dt)
      if (e.z < -18 || (e.age > 50 && !e.pull)) e.removed = true
    }
    // In-place compaction keeps active memory bounded even for very long laps.
    let index = 0
    for (const e of objects) if (!e.removed) objects[index++] = e
    objects.length = index
  }

  private enter() {
    const stage = this.place.stage
    const loop = this.place.index === 0
    this.stageIncome = this.stats.income.mul(stage.odds).mul(D.pow(ECONOMY.lapFactor, this.place.lap))
    this.refuel(RACE.refuelOnStage)
    this.boat.integrity = Math.min(100, this.boat.integrity + 3)
    this.earn(loop ? loot.lap : loot.stage, loop ? '周回達成' : '水域到達', 5, true)
    this.message(
      loop ? this.place.lap + 1 + '周目　多摩川ボートレース場' : stage.name,
      loop ? 'おかえりなさい。次の周回です。' : stage.line,
      loop ? 6 : 4,
      true,
    )
    this.burst('wave')
    this.cue(loop ? 'evolve' : 'purchase')
  }
  private speedEvents(dt: number) {
    if (!this.record && this.peak.gt(this.bestBefore) && this.elapsed > 1.8) {
      this.record = true
      this.earn(loot.record, '最高速更新', 0, true)
    }
    this.barrierDelay -= dt
    if (this.barrierDelay > 0) return
    while (this.nextMilestone < MILESTONES.length) {
      const [value, name, line] = MILESTONES[this.nextMilestone]
      if (this.peak.lt(value)) return
      this.nextMilestone++
      if (this.milestones.has(value)) continue
      this.milestones.add(value)
      this.message(name, line, 5, true)
      this.cue(value >= 1225 ? 'boom' : 'boost')
      this.burst(
        value > 1079252849
          ? 'warp'
          : value === 1079252849
            ? 'light'
            : value >= 10000
              ? 'plasma'
              : value >= 1225
                ? 'sonic'
                : value >= 300
                  ? 'turbo'
                  : 'foam',
        this.boat.x,
        0,
        42,
      )
      this.barrierDelay = 2.9
      return
    }
  }
  /** The same fixed step runs in the browser and in the headless balance simulation. */
  step(dt: number, input: number) {
    if (this.end) return
    this.elapsed += dt
    this.double = Math.max(0, this.double - dt)
    this.comboTime = Math.max(0, this.comboTime - dt)
    if (!this.comboTime) this.combo = 0
    this.feverCooldown = Math.max(0, this.feverCooldown - dt)
    if (this.fever) {
      this.feverTime += dt
      this.fever = Math.max(0, this.fever - dt)
      if (!this.fever) this.feverCooldown = RACE.feverCooldown
    }
    this.fuel = Math.max(0, this.fuel - dt * this.fuelRate)
    const b = this.boat
    const motion = b.update(dt, clamp(input, -1, 1), this.place, this.stats, this.elapsed, !!this.fever)
    if (motion.landed) {
      this.burst('foam', b.x, 0, 46)
      this.burst('wave')
      this.cue('splash')
      this.events.push({ type: 'bump', strength: 0.36 })
    }
    if (b.driftTime > 0.52) {
      b.driftTime = 0
      this.earn(loot.drift, 'ドリフト', 1.28)
    }
    const before = ordinal(this.place)
    const travel = b.speed * dt
    this.flow += travel
    this.place = locate(this.flow)
    if (ordinal(this.place) !== before) this.enter()
    this.speed = this.stats.max.mul(b.throttle)
    if (this.speed.gt(this.peak)) this.peak = this.speed
    this.distance = this.distance.add(this.speed.mul(dt / 3.6))
    this.speedEvents(dt)
    if (this.flow >= this.nextPayout) {
      this.earn(loot.distance)
      this.nextPayout += RACE.distanceInterval
    }
    this.course.fill(this.flow, this.pace, RACE.sight, !!this.fever)
    if (this.course.special) {
      this.message(this.course.special)
      this.course.special = ''
    }
    this.updateObjects(dt, travel)
    if (this.fuel < 10 && !this.low) {
      this.message('燃料残りわずか', '緑の燃料缶で補給できます。', 2)
      this.low = true
    }
    if (b.integrity <= 0) this.end = 'broken'
    else if (this.fuel <= 0) this.end = 'fuel'
  }

  advance(elapsed: number, input: number) {
    this.secondsFraction += Math.min(elapsed, 0.25)
    while (this.secondsFraction >= RACE.step && !this.end) {
      this.step(RACE.step, input)
      this.secondsFraction -= RACE.step
    }
  }
}
