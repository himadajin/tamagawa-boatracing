import test from 'node:test'
import assert from 'node:assert/strict'
import { play } from '../scripts/balance'
import { initialLevels, MILESTONES, RACE } from '../src/game/balance'
import { Course } from '../src/game/course'
import { Race } from '../src/game/race'
import { crestDistance, locate, STAGES, swellHeight } from '../src/game/stages'
import { D, performanceChange } from '../src/game/economy'

const dt = RACE.step
function startOf(id: string) {
  return STAGES.slice(
    0,
    STAGES.findIndex((s) => s.id === id),
  ).reduce((n, s) => n + s.length, 0)
}

test('太平洋の波頭と大波ジャンプの判定が一致し、水路の端でも跳べる', () => {
  const start = startOf('pacific')
  const c = new Course(212)
  c.fill(0, 35, start + 660, false)
  const waves = c.entities.filter((e) => e.kind === 'ramp' && e.lane === 3)
  assert.equal(waves.length, 2)
  for (const e of waves) {
    const p = locate(e.z)
    assert.equal(crestDistance(p), 0)
    assert(swellHeight(crestDistance(p)) > 1.8)
    assert.equal(swellHeight(crestDistance(p), 30), 0)
  }
  const r = new Race(initialLevels())
  r.course.entities.length = 0
  r.boat.x = 10
  r.boat.throttle = 1
  r.course.spawn('ramp', 0, 0.8, 0, 3)
  r.step(dt, 0)
  assert(r.boat.air > 1)
  assert(r.events.some((e) => e.type === 'earn' && e.label === '大波ジャンプ'))
})

test('進化後は繰り返す速度の壁を初回だけ順番に記録する', () => {
  const levels = { ...initialLevels(), motor: 400 }
  const r = new Race(levels, 626)
  const barriers: string[] = []
  for (let i = 0; i < 60 * 26; i++) {
    r.step(dt, 0)
    for (const e of r.events)
      if (e.type === 'message' && MILESTONES.some((m) => m[1] === e.title)) barriers.push(e.title)
    r.events.length = 0
  }
  assert.deepEqual(
    barriers,
    MILESTONES.map((m) => m[1]),
  )
  const next = new Race(levels, 626, r.peak, [...r.milestones])
  for (let i = 0; i < 60 * 8; i++) next.step(dt, 0)
  assert(!next.events.some((e) => e.type === 'message' && MILESTONES.some((m) => m[1] === e.title)))
})

test('同じコインでも装備、コンボ、フィーバー、倍率アイテムで賞金が伸びる', () => {
  function reward(charm: number, combo = 0, fever = 0, double = 0) {
    const r = new Race({ ...initialLevels(), charm }, 91, new D(1e8))
    r.course.entities.length = 0
    r.boat.throttle = fever ? 3 : 1
    r.comboTime = 2
    r.combo = combo
    r.fever = fever
    r.double = double
    r.course.spawn('coin', 0, 1)
    for (let i = 0; i < 18; i++) r.step(dt, 0)
    const event = r.events.find((e) => e.type === 'earn' && e.label === 'コイン')
    if (!event || event.type !== 'earn') throw Error('コイン未回収')
    return event.amount
  }
  assert(reward(10).gt(reward(1)))
  assert(reward(25, 150).gt(reward(25)))
  assert(reward(25, 150, 4).gte(reward(25, 150).mul(10)))
  assert(reward(25, 150, 4, 9).gt(reward(25, 150, 4).mul(1.98)))
  assert(reward(500).gt('1e15'))
})

test('画面外のコインが途中で弧を描き、1枚だけ精算される', () => {
  const r = new Race({ ...initialLevels(), charm: 300 })
  r.course.entities.length = 0
  r.boat.throttle = 1
  const coin = r.course.spawn('coin', 22, 18)
  for (let i = 0; i < 8; i++) r.step(dt, 0)
  assert(coin.pull > 0 && coin.pull < 1 && coin.x < 22 && coin.y > 1)
  assert.equal(r.coins, 0)
  for (let i = 0; i < 40; i++) r.step(dt, 0)
  assert.equal(r.coins, 1)
  assert(!r.course.entities.includes(coin))
})

test('Lv.220でも操舵による燃料回収が効き、アイテムと走行報酬だけで2周目に入れる', () => {
  const levels = { motor: 220, rudder: 220, hull: 220, charm: 220 }
  const straight = play(levels, 98, 'idle', 205)
  const steered = play(levels, 98, 'normal', 205)
  assert.equal(straight.reason, 'fuel')
  assert(straight.lap < steered.lap)
  assert.equal(steered.lap, 1)
  assert(steered.seconds > straight.seconds + 20)
  assert(steered.coins > straight.coins && steered.cash.gt(straight.cash))
  assert(steered.chain > 1 && steered.tankers > 0)
  assert(steered.fever > 0 && steered.fever < steered.seconds * 0.65)
  assert(steered.maxObjects < 650)
})

test('全パーツでLv.100万になっても次の1段階の強化差分を表示する', () => {
  for (const l of [1, 10, 75, 500, 1200, 5000, 100000, 1000000]) {
    for (const part of ['hull', 'motor', 'rudder', 'charm'] as const) {
      const { before, after } = performanceChange(part, l, l + 1)
      assert.notEqual(before, after, part + ' ' + l)
    }
  }
})
