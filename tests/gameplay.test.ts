import test from 'node:test'
import assert from 'node:assert/strict'
import { Boat } from '../src/game/boat'
import { RACE, initialLevels } from '../src/game/balance'
import { capabilities, D } from '../src/game/economy'
import { STAGES, LAP_LENGTH, locate, ordinal } from '../src/game/stages'
import { entity, SHIPS, isObstacle, TILE, type Kind } from '../src/game/course'
import { collision, chainContact, swept } from '../src/game/collision'
import { Race } from '../src/game/race'

const dt = RACE.step
function trial(level = 1) {
  const r = new Race({ motor: level, rudder: level, hull: level, charm: level }, 31)
  r.course.entities.length = 0
  r.events.length = 0
  return r
}
function beforeContact(r: Race, kind: Kind, x = 0, z = 1) {
  r.boat.throttle = 1
  return r.course.spawn(kind, x, z)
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

test('左右の慣性、指を離したときの直進復帰、岸の制限', () => {
  const b = new Boat(),
    stats = capabilities(initialLevels())
  for (let i = 0; i < 33; i++) b.update(dt, 1, locate(0), stats, dt * i, false)
  assert(b.x > 1.7 && b.vx > 5)
  const x = b.x
  for (let i = 0; i < 125; i++) b.update(dt, 0, locate(0), stats, dt * i, false)
  assert(b.x > x && b.x < 9 && b.vx < 0.01)
  for (let i = 0; i < 160; i++) b.update(dt, -1, locate(0), stats, dt * i, false)
  assert.equal(b.x, -STAGES[0].width)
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
  assert.equal(collision(b, ship, capabilities(initialLevels()), 0, false), 'bump')
})

test('同じ競艇艇が減速要因から転覆対象へ変わり、やがて接触せず航跡で飛ばせる', () => {
  const r = trial(),
    ship = beforeContact(r, 'racer')
  r.step(dt, 0)
  assert.equal(r.flips, 0)
  assert(r.boat.throttle < 0.55)
  assert(r.boat.integrity < 100)
  const remaining = r.boat.integrity
  for (let j = 0; j < 10; j++) r.step(dt, 0)
  assert(ship.passed)
  assert.equal(r.boat.integrity, remaining)
  const mid = trial(12),
    ob = beforeContact(mid, 'racer')
  mid.step(dt, 0)
  assert(ob.flight > 0)
  assert.equal(mid.flips, 1)
  assert(mid.boat.throttle > 0.9)
  const high = trial(170)
  beforeContact(high, 'tanker', 8, 0.6)
  high.step(dt, 0)
  assert.equal(high.flips, 1)
  assert(high.events.some((e) => e.type === 'sound' && e.cue === 'heavy'))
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
      assert(ship.z > SHIPS.tanker.length)
    }
  }
})

test('大型船に弾かれると船体が重ならず、連鎖は実際に飛ばした船から次へ及ぶ', () => {
  const weak = trial()
  beforeContact(weak, 'tanker')
  weak.step(dt, 0)
  assert(Math.abs(weak.boat.x) > SHIPS.tanker.width)
  const r = trial(13)
  const a = beforeContact(r, 'racer', 0.5, 0.3)
  const b = beforeContact(r, 'racer', 1.45, 5.03)
  assert(!chainContact(a, b))
  for (let i = 0; i < 13; i++) r.step(dt, 0)
  assert(a.flight > 0 && b.flight > 0)
  assert.equal(b.chain, 2)
  assert.equal(r.chain, 2)
  assert.equal(r.flips, 2)
  assert.equal(r.boat.integrity, 100)
})

test('ニアミスと追い越しを別々に加算し、同じ艇を二重に数えない', () => {
  const r = trial()
  beforeContact(r, 'racer', 1.74, 0.02)
  beforeContact(r, 'racer', 4, 0.1)
  for (let i = 0; i < 10; i++) r.step(dt, 0)
  const labels = r.events.filter((e) => e.type === 'earn').map((e) => e.label)
  assert.deepEqual(labels, ['ニアミス', '追い越し'])
  assert.equal(r.combo, 2)
  for (let i = 0; i < 163; i++) r.step(dt, 0)
  assert.equal(r.combo, 0)
  assert.equal(r.maxCombo, 2)
})

test('回収、補給、加速、倍率、ジャンプと着水を操作ボタンなしで処理する', () => {
  const r = trial()
  r.fuel = 25
  for (const kind of ['coin', 'crown', 'fuel', 'boost', 'double', 'fever', 'ramp'] as const)
    beforeContact(r, kind)
  r.step(dt, 0)
  assert.equal(r.combo, 7)
  assert.equal(r.coins, 2)
  assert(r.cash.gt(1000))
  assert(r.boat.air > 0 && r.boat.boost > 0 && r.double > 0 && r.fuel > 30)
  for (let i = 0; i < 38; i++) r.step(dt, 0)
  assert(r.boat.height > 2)
  for (let i = 0; i < 52; i++) r.step(dt, 0)
  assert(r.events.some((e) => e.type === 'sound' && e.cue === 'splash'))
  assert.equal(r.boat.height, 0)
})

test('自動フィーバーは無敵になり、延長できるが永続しない', () => {
  const r = trial(10)
  r.gauge = 99.99
  beforeContact(r, 'fever')
  r.step(dt, 0)
  assert.equal(r.fevers, 1)
  assert(r.fever > 6)
  const max = RACE.feverMaxDuration
  for (let i = 0; i < Math.round((max + 0.36) * 60); i++) {
    if (i % 7 === 0) beforeContact(r, 'fever', r.boat.x)
    if (i === 10) beforeContact(r, 'tanker', r.boat.x)
    r.step(dt, 0)
    if (i === 10) {
      assert(Math.abs(r.boat.x) > SHIPS.tanker.width)
      assert.equal(r.boat.integrity, 100)
      assert(r.boat.throttle >= 1)
    }
    if (i === 435) assert(r.fever > 0)
  }
  assert.equal(r.fever, 0)
  assert.equal(r.boat.integrity, 100)
  assert(r.feverCooldown > 0)
})

test('終了時は賞金を減らさず、終了後に再び処理しない', () => {
  for (const reason of ['fuel', 'broken', 'return'] as const) {
    const r = trial()
    if (reason === 'fuel') r.fuel = 0.001
    if (reason === 'broken') {
      r.boat.integrity = 1
      beforeContact(r, 'tanker')
    }
    beforeContact(r, 'crown')
    r.step(dt, 0)
    const summary = r.result()
    assert.equal(summary.reason, reason)
    assert(summary.cash.eq(r.cash) && summary.cash.gte(300))
    if (reason !== 'return') {
      r.step(dt, 1)
      assert.deepEqual(r.result(), summary)
    }
  }
})
test('序盤の走行時間と賞金が極端にならず、操作しなくても利益がある', () => {
  const r = new Race(initialLevels(), 98)
  while (!r.end && r.elapsed < 150) {
    r.step(dt, 0)
    r.events.length = 0
  }
  assert(r.end)
  assert(r.elapsed >= 59 && r.elapsed < 121)
  assert(r.cash.gt(10000) && r.cash.lt(140000))
  assert(r.place.index >= 1)
})
test('超光速で20水域を飛ばさず周回でき、オブジェクトを際限なく蓄積しない', () => {
  const r = trial(300)
  const visited = new Set<number>()
  for (let j = 0; j < 21000 && r.place.lap < 1; j++) {
    r.step(dt, 0.13 * Math.sin(r.elapsed))
    r.events.length = 0
    r.fuel = 60
    visited.add(ordinal(r.place))
    assert(r.course.entities.length < 650)
    assert(r.course.entities.every((e) => isObstacle(e.kind) || e.z < 450))
  }
  assert.equal(visited.size, 21)
  assert.equal(r.place.stage.id, 'pool')
  assert.equal(r.place.lap, 1)
  assert(r.peak.gt(1079252850))
  assert(r.cash.isFinite() && r.distance.isFinite())
  assert(r.distance.gt(new D('1e10')))
  assert(r.elapsed > 140)
})

test('通過済みのゲートと桟橋が船尾に残っても報酬や判定を重複させない', () => {
  const r = trial()
  const gate = beforeContact(r, 'boost'),
    ramp = beforeContact(r, 'ramp')
  for (let i = 0; i < 10; i++) r.step(dt, 0)
  assert(gate.passed && ramp.passed)
  assert(r.course.entities.includes(gate) && r.course.entities.includes(ramp))
  assert.equal(gate.gateFlex, undefined)
  assert.equal(
    r.events.filter((e) => e.type === 'earn' && (e.label === 'ブースト' || e.label === 'ジャンプ')).length,
    2,
  )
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
