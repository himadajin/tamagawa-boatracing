import test from 'node:test'
import assert from 'node:assert/strict'
import { Boat } from '../src/game/boat'
import {
  COLLISION,
  ECONOMY,
  FUEL,
  JUMP,
  MILESTONES,
  RACE,
  SLIP,
  SPACE,
  SURGE,
  evenLevels,
  initialLevels,
} from '../src/game/balance'
import { capabilities, spoolUp } from '../src/game/economy'
import { STAGES, LAP_LENGTH, locate, ordinal, toughness } from '../src/game/stages'
import { entity, SHIPS, isObstacle, TILE, type Kind } from '../src/game/course'
import { breakable, collision, hardness, swept } from '../src/game/collision'
import { Race } from '../src/game/race'

const dt = RACE.step
function trial(level = 1) {
  const r = new Race(evenLevels(level), 31)
  r.course.entities.length = 0
  r.events.length = 0
  return r
}
function beforeContact(r: Race, kind: Kind, x = 0, z = 1) {
  r.boat.throttle = 1
  return r.course.spawn(kind, x, z, isObstacle(kind) ? SHIPS[kind].speed : 0)
}

test('区間の境界が重ならず、20水域と2周目、3周目につながる', () => {
  let d = 0
  const ids = new Set()
  for (let i = 0; i < STAGES.length; i++) {
    const s = STAGES[i]
    ids.add(s.id)
    assert.equal(s.length % TILE, 0)
    assert.equal(ordinal(locate(d)), i)
    assert.equal(locate(d + 0.1).stage.id, s.id)
    assert.equal(locate(d + s.length - 0.1).stage.id, s.id)
    assert(Math.abs(locate(d + s.length - 0.1).width - locate(d + s.length).width) < 0.003)
    d += s.length
  }
  assert.equal(ids.size, 20)
  assert.equal(locate(LAP_LENGTH).lap, 1)
  assert.equal(locate(2 * LAP_LENGTH).stage.id, 'pool')
  assert.equal(ordinal(locate(d * 2)), 40)
})

test('左右の慣性、舵を戻したときの直進復帰、岸の制限', () => {
  const b = new Boat(),
    stats = capabilities(initialLevels())
  b.throttle = 1
  for (let i = 0; i < 40; i++) b.update(dt, 1, locate(0), stats, dt * i, true)
  assert(b.x > 0.9 && b.vx > 3)
  const x = b.x
  for (let i = 0; i < 125; i++) b.update(dt, 0, locate(0), stats, dt * i, true)
  assert(b.x > x && b.x < 9 && b.vx < 0.01)
  for (let i = 0; i < 400; i++) b.update(dt, -1, locate(0), stats, dt * i, true)
  assert.equal(b.x, -STAGES[0].width)
})

test('初期の艇はゆっくり加速し、モーターを強化すると表示どおりの秒数に縮む', () => {
  const run = (level: number, from: number, to: number) => {
    const b = new Boat(),
      stats = capabilities({ ...initialLevels(), motor: level })
    b.throttle = from
    let t = 0
    for (; b.throttle < to; t += dt) b.update(dt, 0, locate(0), stats, t, true)
    return t
  }
  assert.equal(spoolUp(1), 8)
  for (const level of [1, 5, 10, 25]) assert(Math.abs(run(level, 0, 0.95) - spoolUp(level)) < 0.2)
  // Heavy at first, strongest once the hull planes.
  assert(run(1, 0, 0.15) > run(1, 0.35, 0.5) * 1.5)
  assert(run(1, 0.6, 0.95) > 4)
  assert(run(10, 0.6, 0.95) < 2)
})

test('アクセルを離すと約2秒で半分の速度になり、開けたままより鋭く曲がる', () => {
  const stats = capabilities(initialLevels())
  const turn = (gas: boolean) => {
    const b = new Boat()
    b.throttle = 1
    for (let i = 0; i < 45; i++) b.update(dt, 1, locate(0), stats, dt * i, gas)
    return b
  }
  assert(turn(false).x > turn(true).x * 1.8)
  const b = new Boat()
  b.throttle = 1
  let t = 0
  for (; b.throttle > 0.5; t += dt) b.update(dt, 0, locate(0), stats, t, false)
  assert(t > 1.6 && t < 2.6, String(t))
})

test('最初にアクセルを開けるまで、他艇も時計も待つ', () => {
  const r = new Race(initialLevels(), 5)
  const z = r.course.entities.map((e) => e.z)
  for (let i = 0; i < 200; i++) r.step(dt, 1, false)
  assert.equal(r.elapsed, 0)
  assert.equal(r.fuel, FUEL.tank)
  assert.deepEqual(
    r.course.entities.map((e) => e.z),
    z,
  )
  r.step(dt, 0, true)
  r.step(dt, 0, false)
  assert(r.elapsed > dt)
})

test('後ろから追いついた艇は自艇を避けて抜き、再び的になる', () => {
  const r = trial()
  r.course.fill = () => {}
  const e = r.course.spawn('racer', 0.1, -6, SHIPS.racer.speed)
  e.passed = true
  for (let i = 0; i < 260; i++) {
    r.step(dt, 0, i === 0)
    if (Math.abs(e.z) < 2.6) assert(Math.abs(e.x - r.boat.x) > 1.2, String(e.z))
  }
  assert(e.z > 4)
  assert(!e.passed)
})

test('固定ステップは30fps・60fps・120fpsで一致する', () => {
  const runs = [30, 60, 120].map((hz) => {
    const r = new Race(initialLevels(), 211)
    for (let i = 0; i < 9 * hz; i++) {
      r.advance(1 / hz, i < hz * 2 ? 0.15 : 0)
      r.events.length = 0
    }
    return r
  })
  for (const r of runs.slice(1)) {
    assert.equal(r.flow, runs[0].flow)
    assert(r.cash.eq(runs[0].cash))
    assert.equal(r.boat.x, runs[0].boat.x)
  }
})

test('高速時のすり抜けを検出し、異なる時刻のXとZの交差は誤検出しない', () => {
  assert(swept(0, 10, 0, -20, 0.68, 1))
  assert(swept(-23, 0, 23, 0, 1, 1))
  assert(!swept(-3, 8, 19, -2, 1, 1))
  assert(!swept(-3, 40, -3, -40, 1, 2))
  assert(swept(0.9, 1, 0.9, 1, 0.9, 1))
  const b = new Boat()
  b.speed = 56
  const ship = entity('tanker', 0, -18)
  ship.prevZ = 18
  assert.equal(collision(b, ship, capabilities(initialLevels()), 0)?.type, 'bump')
})

test('同じ船体でも、全速なら競艇艇を壊し、低速では弾かれる', () => {
  const fast = trial(),
    broken = beforeContact(fast, 'racer')
  fast.step(dt, 0)
  assert(broken.flight > 0)
  assert.equal(fast.flips, 1)
  assert.equal(fast.bumps, 0)
  const slow = trial(),
    intact = beforeContact(slow, 'racer')
  slow.boat.throttle = 0.45
  slow.step(dt, 0)
  assert.equal(intact.flight, 0)
  assert.equal(slow.flips, 0)
  assert.equal(slow.bumps, 1)
  // Even an extreme hull cannot flip a boat it is merely touching.
  const heavy = trial(40),
    beside = beforeContact(heavy, 'racer')
  beside.velocity = heavy.pace
  heavy.step(dt, 0)
  assert.equal(heavy.flips, 0)
})

test('壊すたびに勢いを使い、強化するほど続けて壊せる', () => {
  const row = (level: number) => breakable(capabilities(evenLevels(level)))
  assert.equal(row(1), 1)
  assert(row(5) > row(1) && row(10) > row(5) && row(25) > row(10) * 2)
  const after = (level: number) => {
    const r = trial(level)
    beforeContact(r, 'racer')
    r.step(dt, 0)
    assert.equal(r.flips, 1)
    return r.boat.throttle
  }
  // About 60 to 36 km/h at first. Every upgrade keeps more of the speed.
  assert(after(1) > 0.5 && after(1) < 0.72)
  assert(after(5) > after(1) + 0.1 && after(12) > after(5))
  const r = trial()
  beforeContact(r, 'racer')
  r.step(dt, 0)
  r.boat.shield = 0
  const next = r.course.spawn('racer', r.boat.x, 1, SHIPS.racer.speed)
  r.step(dt, 0)
  assert.equal(next.flight, 0)
  assert.equal(r.bumps, 1)
})

test('弾かれると減速して相手が傷つき、繰り返し当てれば壊せる', () => {
  const r = trial()
  const first = beforeContact(r, 'fishing')
  r.step(dt, 0)
  assert.equal(r.bumps, 1)
  assert(r.boat.throttle < 0.75 && r.boat.throttle >= COLLISION.minimum)
  assert.equal(first.wear, COLLISION.wear)
  assert(first.shoveZ > 0)
  // The short grace period prevents a second penalty from the same contact.
  for (let i = 0; i < 10; i++) r.step(dt, 0)
  assert.equal(r.bumps, 1)
  let hits = 1
  for (; hits < 6 && !first.flight; hits++) {
    r.boat.throttle = 1
    r.boat.shield = r.boat.hitKick = 0
    Object.assign(first, { x: r.boat.x, x0: r.boat.x, z: 1, shoveX: 0, shoveZ: 0, passed: false })
    r.step(dt, 0)
  }
  assert(first.flight > 0)
  assert(hits > 1 && hits < 5)
})

test('中央に当てると前へ、端に当てると横へ飛ぶ', () => {
  const launch = (x: number) => {
    const r = trial()
    const e = beforeContact(r, 'racer', x)
    r.step(dt, 0)
    return e
  }
  const square = launch(0),
    left = launch(-0.9),
    right = launch(0.9)
  assert(Math.abs(square.vx) < 1)
  assert(left.vx < -5 && right.vx > 5)
  assert(square.flySpeed > right.flySpeed && square.lift < right.lift)
})

function pack(level: number) {
  const r = trial(level)
  r.course.fill = () => {}
  beforeContact(r, 'racer')
  for (let row = 1; row < 5; row++)
    for (let i = -1; i <= 1; i++) r.course.spawn('racer', i * 3, 1 + row * 5, SHIPS.racer.speed)
  r.step(dt, 0)
  // Look at the wreck alone. The boat must not break the others by itself.
  Object.assign(r.stats, { strength: 0 })
  r.boat.shield = 99
  for (let i = 0; i < 74; i++) r.step(dt, 0)
  return r
}
test('序盤は競艇艇を1隻壊しても周りは揺れるだけで、強化すると連鎖する', () => {
  const early = pack(1)
  assert.equal(early.flips, 1)
  assert(early.course.entities.some((e) => e.jolt > 0 && !e.flight))
  assert(pack(18).flips > 2)
})

test('連鎖で渡る力の合計は、最初の衝突で余った分を超えない', () => {
  for (const level of [8, 14, 24]) {
    const r = trial(level)
    r.course.fill = () => {}
    const first = beforeContact(r, 'racer')
    for (let i = 0; i < 12; i++)
      r.course.spawn('racer', ((i % 3) - 1) * 2.4, 5 + Math.floor(i / 3) * 4, SHIPS.racer.speed)
    const all = [...r.course.entities]
    r.step(dt, 0)
    const budget =
      all.reduce((n, e) => n + e.energy, 0) + all.filter((e) => e.chain > 1).length * hardness(first, 0)
    Object.assign(r.stats, { strength: 0 })
    r.boat.shield = 99
    for (let i = 0; i < 74; i++) {
      r.step(dt, 0)
      const spent = all.filter((e) => e.chain > 1).length * hardness(first, 0)
      assert(all.reduce((n, e) => n + e.energy, 0) + spent <= budget + 1e-9)
    }
  }
})

test('燃料はしけの爆発は周りの小型船を巻き込むが、橋脚は壊せない', () => {
  const r = trial(12)
  beforeContact(r, 'barge', 0, 8)
  const near = r.course.spawn('fishing', 5.5, 12)
  const far = r.course.spawn('racer', 6, 60)
  const pier = r.course.spawn('pier', -6, 10)
  r.step(dt, 0)
  assert(near.flight > 0)
  assert.equal(near.chain, 2)
  assert.equal(far.flight, 0)
  assert.equal(pier.flight, 0)
})

test('超高速で飛ばした艇はカメラ側に下がらず、自艇の前方に着水する', () => {
  const r = trial(220)
  const rival = beforeContact(r, 'racer', 0.5, 1)
  r.step(dt, 0)
  assert(rival.flight > 0)
  for (let i = 0; i < 74; i++) {
    r.step(dt, 0)
    assert(rival.z > 0)
  }
  assert(rival.z > 4)
  assert(rival.y < 0.4)
  assert.equal(r.flips, 1)
})

test('旋回中に横並びの大型船が連鎖しても、船底で進路を塞がない', () => {
  for (const turn of [-0.36, 0, 0.36]) {
    const r = trial(220)
    r.boat.vx = turn * 29.6
    r.boat.steer = turn
    const ships = [
      beforeContact(r, 'tanker', 0.16, 16.7),
      beforeContact(r, 'bullion', 10.5, 16.7),
      beforeContact(r, 'tanker', -9.91, 16.7),
    ]
    for (let i = 0; i < 14; i++) r.step(dt, turn)
    assert.equal(r.tankers, 3)
    assert.equal(r.chain, 2)
    for (const ship of ships) {
      assert(ship.flight > 0.2)
      assert(Math.abs(ship.x - r.boat.x) > SHIPS.tanker.width + 1.1)
      // Hulls set off beside the route start wherever the step of the impact has taken them.
      const beside = ship.chain > 1 ? r.boat.speed * dt : 0
      assert(ship.z > SHIPS.tanker.length - beside)
    }
  }
})

test('警告灯は進路の近くにいる壊せない船だけに点き、加速して威力が足りると消える', () => {
  const r = trial()
  r.course.fill = () => {}
  r.boat.throttle = 0.6
  const speed = SHIPS.racer.speed
  const ahead = r.course.spawn('racer', 0, 11, speed)
  const aside = r.course.spawn('racer', 6, 11, speed)
  const distant = r.course.spawn('tanker', 0, 90, SHIPS.tanker.speed)
  r.step(dt, 0)
  assert.deepEqual([ahead.warned, aside.warned, distant.warned], [true, false, false])
  r.boat.throttle = 1
  r.step(dt, 0)
  assert(!ahead.warned)
})

test('警笛は大型船だけが鳴らし、続けては鳴らない', () => {
  const r = trial()
  r.course.fill = () => {}
  const horns = () => r.events.filter((e) => e.type === 'sound' && e.cue === 'horn').length
  r.boat.throttle = 0.6
  r.course.spawn('racer', 0, 11, SHIPS.racer.speed)
  r.step(dt, 0)
  assert.equal(horns(), 0)
  r.course.entities.length = 0
  for (const x of [-1, 1]) r.course.spawn('tanker', x, 32, SHIPS.tanker.speed)
  r.boat.throttle = 1
  for (let i = 0; i < 20; i++) r.step(dt, 0)
  assert.equal(horns(), 1)
})

test('大まくりは硬い相手ほど溜まり、弾かれるか間が空くと減る', () => {
  const gain = (level: number) => {
    const r = trial(level)
    r.course.fill = () => {}
    beforeContact(r, 'racer')
    r.step(dt, 0)
    assert.equal(r.flips, 1)
    return r.charge
  }
  assert(gain(1) > gain(12) * 4)
  const r = trial()
  r.course.fill = () => {}
  r.charge = 0.5
  r.started = true
  for (let t = 0; t < SURGE.patience - 0.1; t += dt) r.step(dt, 0)
  assert.equal(r.charge, 0.5)
  for (let i = 0; i < 60; i++) r.step(dt, 0)
  assert(r.charge < 0.5)
  const before = r.charge
  beforeContact(r, 'tanker')
  r.step(dt, 0)
  assert.equal(r.bumps, 1)
  assert(r.charge <= before - SURGE.bump)
})

test('準備完了のまま硬い船に当たると大まくりになり、燃料も速度も失わず突き破る', () => {
  const r = trial()
  r.course.fill = () => {}
  r.charge = 1
  // A target that breaks anyway does not spend it.
  beforeContact(r, 'racer')
  r.step(dt, 0)
  assert.deepEqual([r.flips, r.surges], [1, 0])
  assert(r.ready)
  r.course.entities.length = 0
  r.boat.shield = 0
  beforeContact(r, 'tanker')
  r.step(dt, 0)
  assert.deepEqual([r.flips, r.surges, r.bumps, r.charge], [2, 1, 0, 0])
  assert(r.boat.throttle >= 1)
  r.course.entities.length = 0
  const fuel = r.fuel
  for (let i = 0; i < 120; i++) r.step(dt, 0)
  assert.equal(r.fuel, fuel)
  assert(Math.abs(r.boat.throttle - SURGE.speed) < 0.02)
  // The bridge pier stays the one exception.
  r.course.spawn('pier', r.boat.x, 1)
  r.step(dt, 0)
  assert.equal(r.bumps, 1)
  for (let t = 0; t < SURGE.seconds; t += dt) r.step(dt, 0)
  assert.equal(r.boat.surge, 0)
  assert(r.boat.throttle < SURGE.speed)
})

test('すり抜けと、離して曲がった後の加速は小さく、重ねても上限で止まる', () => {
  const r = trial()
  r.course.fill = () => {}
  const notes = () => r.events.flatMap((e) => (e.type === 'note' ? [e.label] : []))
  r.boat.throttle = 1
  r.course.spawn('racer', SHIPS.racer.width + 1.1, 1, SHIPS.racer.speed)
  const cash = r.cash
  let peak = 0
  for (let i = 0; i < 90; i++) {
    r.step(dt, 0)
    peak = Math.max(peak, r.boat.throttle)
  }
  assert.deepEqual(notes(), ['すり抜け加速'])
  assert(peak > 1.01 && peak < 1 + SLIP.near, String(peak))
  for (let i = 0; i < 40; i++) r.step(dt, 1, false)
  const slow = r.boat.throttle
  r.step(dt, 0)
  assert(notes().includes('旋回加速'))
  assert(r.boat.throttle > slow + 0.05)
  assert(r.cash.eq(cash))
  for (let i = 0; i < 20; i++) r.boat.push(SLIP.near)
  assert(r.boat.throttle <= 1 + SLIP.limit + 1e-9)
  for (let i = 0; i < 60 * 5; i++) r.step(dt, 0)
  assert(Math.abs(r.boat.throttle - 1) < 1e-6)
  // Lifting off without turning earns nothing.
  r.events.length = 0
  for (let i = 0; i < 40; i++) r.step(dt, 0, false)
  r.step(dt, 0)
  assert.deepEqual(notes(), [])
})

test('大型船に弾かれると船体が重ならない', () => {
  const weak = trial()
  beforeContact(weak, 'tanker')
  weak.step(dt, 0)
  assert(Math.abs(weak.boat.x) > SHIPS.tanker.width)
})

test('燃料はエンジンを吹かす時間と弾かれたときに減り、破壊で増える', () => {
  const r = trial()
  r.boat.throttle = 1
  r.step(dt, 0)
  assert(Math.abs(FUEL.tank - r.fuel - r.pace * dt * FUEL.perMetre) < 1e-9)
  // A slow boat burns just as much, so lost speed costs range.
  r.boat.throttle = 0.4
  const before = r.fuel
  r.step(dt, 0)
  const open = before - r.fuel
  assert(Math.abs(open - r.pace * dt * FUEL.perMetre) < 1e-9)
  r.step(dt, 0, false)
  assert(before - open - r.fuel < open * 0.2)
  beforeContact(r, 'tanker', r.boat.x)
  const intact = r.fuel
  r.step(dt, 0)
  assert(intact - r.fuel > FUEL.bump)
  const gain = trial()
  gain.fuel = 20
  beforeContact(gain, 'racer')
  gain.step(dt, 0)
  assert(gain.fuel > 20)
  const max = trial()
  beforeContact(max, 'barge', 0, 8).wear = 0.01
  max.step(dt, 0)
  assert.equal(max.fuel, FUEL.tank)
})

test('燃料が切れても急には止まらず、惰性で進んで止まったら終わる', () => {
  const r = trial()
  r.boat.throttle = 1
  r.fuel = 0.001
  let previous = r.pace + 1,
    seconds = 0
  while (!r.end && seconds < 30) {
    r.course.entities.length = 0
    r.step(dt, 0)
    if (seconds) assert(r.boat.speed <= previous)
    assert(previous - r.boat.speed < 1.5)
    previous = r.boat.speed
    seconds += dt
  }
  assert.equal(r.end, 'fuel')
  assert(seconds > 3.5 && seconds < 9, String(seconds))
  assert(r.boat.speed < FUEL.halt)
})

test('惰性の間に壊すとエンジンが再始動し、巡航速度まで戻る', () => {
  const r = trial()
  r.boat.throttle = 1
  r.fuel = 0.001
  for (let i = 0; i < 70; i++) {
    r.course.entities.length = 0
    r.step(dt, 0)
  }
  assert(r.drifting && !r.end)
  const coasting = r.boat.throttle
  assert(coasting < 0.85)
  beforeContact(r, 'buoy', r.boat.x)
  r.boat.throttle = coasting
  r.step(dt, 0)
  assert.equal(r.restarts, 1)
  assert(!r.drifting)
  for (let i = 0; i < 100; i++) {
    r.course.entities.length = 0
    r.step(dt, 0)
  }
  assert(r.boat.throttle > coasting)
})

test('加速ゲートとジャンプ台が働き、着水の衝撃で周りを壊す', () => {
  const r = trial(8)
  beforeContact(r, 'boost')
  beforeContact(r, 'ramp')
  r.step(dt, 0)
  assert(r.boat.air > 0 && r.boat.boost > 0)
  for (let i = 0; i < 38; i++) r.step(dt, 0)
  assert(r.boat.height > 2)
  assert(r.speed > r.pace * 3.6 * 1.2)
  r.course.entities.length = 0
  while (r.boat.air > 0.03) r.step(dt, 0)
  const target = r.course.spawn('buoy', r.boat.x + 3, 2)
  for (let i = 0; i < 4; i++) r.step(dt, 0)
  assert(r.events.some((e) => e.type === 'sound' && e.cue === 'splash'))
  assert.equal(r.boat.height, 0)
  assert(target.flight > 0)
})

test('速い艇のジャンプは水域を飛び越えない', () => {
  for (const level of [1, 100, 100000]) {
    const { boat, stats } = trial(level)
    for (const [big, { height, reach }] of [
      [false, JUMP.small],
      [true, JUMP.big],
    ] as const) {
      boat.speed = stats.cruise * RACE.boostSpeed
      boat.launch(big)
      assert(boat.airTime * boat.speed <= reach + 1e-9)
      assert.equal(boat.launchHeight, height)
    }
  }
})

test('速度の節目は1走に1度だけ知らせ、すぐ通り過ぎる節目は省く', () => {
  const heard = (level: number) => {
    const r = trial(level)
    const titles: string[] = []
    for (let i = 0; i < 1500; i++) {
      r.course.entities.length = 0
      r.fuel = 60
      r.events.length = 0
      r.step(dt, 0)
      for (const e of r.events)
        if (e.type === 'message' && MILESTONES.some((m) => m.title === e.title)) titles.push(e.title)
    }
    return titles
  }
  assert.deepEqual(heard(1), [])
  assert.deepEqual(heard(400), ['音速突破'])
  assert.deepEqual(heard(5000), ['音速の3倍'])
})

/** A clear run through space, from the lava to the racecourse. */
function voyage(level: number, each: (r: Race, i: number) => void) {
  const start = STAGES.slice(0, 16).reduce((sum, s) => sum + s.length, 0)
  const r = new Race(evenLevels(level), 31, start)
  for (let i = 0; i < 60 * 300 && !r.place.lap; i++) {
    r.course.entities.length = 0
    r.fuel = 60
    r.events.length = 0
    r.step(dt, 0)
    each(r, i)
  }
  assert.equal(r.place.lap, 1)
  return r
}
test('宇宙では加速し続け、弱い艇は光速の数%で止まり、強い艇は光速に届いて地上の速度で戻る', () => {
  for (const [level, least, most] of [
    [70, 0.01, 0.06],
    [600, 1, 1],
    [100000, 1, 1],
  ]) {
    let light = 0,
      flow = 0,
      arrivals = 0,
      reentries = 0
    const r = voyage(level, (r) => {
      light = Math.max(light, r.light)
      flow = Math.max(flow, r.boat.speed)
      for (const e of r.events) {
        if (e.type !== 'message') continue
        arrivals += Number(e.title === '光速到達')
        reentries += Number(e.title === '大気圏に再突入')
      }
    })
    assert(light >= least * 0.999999 && light <= most, level + ': ' + light)
    assert.equal(arrivals, Number(least === 1))
    assert.equal(reentries, 1)
    // The course itself never gets faster.
    assert(flow <= r.pace * 1.0001)
    assert.equal(r.warp, 0)
    assert(Math.abs(r.speed - r.stats.top) < 1e-6 * r.stats.top)
    assert(Number.isFinite(r.travelled))
  }
})
test('宇宙で弾かれると速度が1桁落ち、アクセルを離しても桁は減らない', () => {
  const start = STAGES.slice(0, 16).reduce((sum, s) => sum + s.length, 0)
  const r = new Race({ ...evenLevels(1), motor: 600 }, 31, start + 300)
  r.course.entities.length = 0
  r.step(dt, 0)
  r.boat.throttle = 1
  r.warp = 3.5
  r.step(dt, 0, false)
  assert.equal(r.warp, 3.5)
  beforeContact(r, 'tanker')
  const strength = r.advantage(r.course.entities[0])
  r.warp = 0
  assert.equal(r.advantage(r.course.entities[0]), strength, 'the speedometer adds no force')
  r.warp = 3.5
  r.step(dt, 0, false)
  assert.equal(r.bumps, 1)
  assert(Math.abs(r.warp - (3.5 - SPACE.bump)) < 1e-9)
})

test('通り過ぎただけでは賞金も燃料も増えない', () => {
  const r = trial()
  const cash = r.cash
  beforeContact(r, 'racer', 1.74, 0.02)
  beforeContact(r, 'racer', 4, 0.1)
  for (let i = 0; i < 10; i++) r.step(dt, 0)
  assert(r.cash.eq(cash))
  assert(r.fuel < FUEL.tank)
})

test('宇宙に水面がなくても、操作と加速は水上と変わらない', () => {
  const start = (index: number) => STAGES.slice(0, index).reduce((sum, s) => sum + s.length, 0) + 60
  const levels = evenLevels(20)
  // Compare waterways that have no current of their own.
  const drive = (index: number) => {
    const r = new Race(levels, 5, start(index))
    assert.equal(r.place.index, index)
    r.course.fill = () => {}
    r.course.entities.length = 0
    for (let i = 0; i < 150; i++) r.step(dt, i < 90 ? 0 : 0.6, i < 120)
    return [r.boat.x, r.boat.vx, r.boat.throttle]
  }
  assert.deepEqual(drive(19), drive(17))
  assert.deepEqual(drive(17), drive(9))
})

test('終了時は賞金を減らさず、終了後に再び処理しない', () => {
  for (const reason of ['fuel', 'return'] as const) {
    const r = trial()
    beforeContact(r, 'racer')
    r.step(dt, 0)
    if (reason === 'fuel') {
      r.fuel = 0
      r.boat.throttle = 0.01
      r.boat.thrust = 0
      r.step(dt, 0)
    }
    const summary = r.result()
    assert.equal(summary.reason, reason)
    assert(summary.cash.eq(r.cash) && summary.cash.gt(300))
    if (reason !== 'return') {
      r.step(dt, 1)
      assert.deepEqual(r.result(), summary)
    }
  }
})
test('最高速に近い艇でも20水域を飛ばさず周回でき、オブジェクトを際限なく蓄積しない', () => {
  const r = trial(300)
  const visited = new Set<number>()
  for (let j = 0; j < 21000 && r.place.lap < 1; j++) {
    r.step(dt, 0.13 * Math.sin(r.elapsed))
    r.events.length = 0
    r.fuel = 60
    visited.add(ordinal(r.place))
    assert(r.course.entities.length < 250)
  }
  assert.equal(visited.size, 21)
  assert.equal(r.place.stage.id, 'pool')
  assert.equal(r.place.lap, 1)
  assert(r.cash.isFinite())
  // The odometer follows the speedometer, not the course.
  assert(r.travelled > r.flow * r.stats.scale)
  assert(r.result().distance.eq(r.travelled))
  assert(r.boat.speed * 3.6 < RACE.flow * RACE.boostSpeed)
})

test('通過済みのゲートと桟橋が船尾に残っても報酬や判定を重複させない', () => {
  const r = trial()
  const gate = beforeContact(r, 'boost'),
    ramp = beforeContact(r, 'ramp')
  for (let i = 0; i < 10; i++) r.step(dt, 0)
  assert(gate.passed && ramp.passed)
  assert(r.course.entities.includes(gate) && r.course.entities.includes(ramp))
  assert.equal(gate.gateFlex, undefined)
  assert(r.boat.boost > 0 && r.boat.boost < RACE.boostDuration)
  for (let i = 0; i < 120; i++) r.step(dt, 0)
  assert(!r.course.entities.includes(gate) && !r.course.entities.includes(ramp))
})

test('支柱をかすめると接触した側だけ倒れ、ゲートの外では加速しない', () => {
  for (const side of [-1, 1]) {
    const r = trial()
    const gate = beforeContact(r, 'boost', -side * 2.27, 2.72)
    for (let i = 0; i < 16; i++) r.step(dt, 0)
    assert.equal(gate.gateFlex, side)
    assert(!gate.passed)
    assert.equal(r.boat.boost, 0)
  }
})

test('燃料タンクを強化すると満タンで出走し、警告の目安と補給の上限も広がる', () => {
  const small = new Race(evenLevels(1), 5),
    large = new Race({ ...evenLevels(1), tank: 30 }, 5)
  assert.equal(small.fuel, FUEL.tank)
  assert(large.fuel > 1.5 * small.fuel)
  assert.equal(large.fuel, large.stats.tank)
  assert(Math.abs(large.reserve / small.reserve - large.fuel / small.fuel) < 1e-9)
  large.course.entities.length = 0
  beforeContact(large, 'racer')
  large.step(dt, 0)
  assert.equal(large.fuel, large.stats.tank)
})

test('水域が進むほど相手が硬くなり、2周目は1周目の最後より柔らかい相手から始まる', () => {
  for (let area = 1; area < 4 * STAGES.length; area++)
    if (area % STAGES.length) assert(toughness(area) > toughness(area - 1))
  const at = (flow: number) => {
    const r = new Race(evenLevels(20), 5, flow)
    r.course.entities.length = 0
    return hardness(r.course.spawn('racer', 0, 5, 0), ordinal(r.place))
  }
  // Whoever crossed the edge of the universe tears through the stadium.
  assert(at(LAP_LENGTH + 10) > at(10) && at(LAP_LENGTH + 10) < at(LAP_LENGTH - 10))
  assert(at(2 * LAP_LENGTH + 10) > at(2 * LAP_LENGTH - 10))
  // Returning to the stadium never pays less than the edge of the universe.
  assert(ECONOMY.lapFactor * STAGES[0].odds >= STAGES[STAGES.length - 1].odds)
})
