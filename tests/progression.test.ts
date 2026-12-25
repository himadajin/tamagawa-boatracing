import test from 'node:test'
import assert from 'node:assert/strict'
import { play } from '../scripts/balance'
import { initialLevels, RACE } from '../src/game/balance'
import { Course, isObstacle, SHIPS } from '../src/game/course'
import { Race } from '../src/game/race'
import { crestDistance, locate, STAGES, swellHeight } from '../src/game/stages'
import { performanceChange } from '../src/game/economy'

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
  c.fill(0, start + 660)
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
  assert(r.events.some((e) => e.type === 'message' && e.title === '大波ジャンプ'))
})

test('全水域で障害物が水路に収まり、配置した時点では重ならない', () => {
  const c = new Course(98)
  c.fill(0, startOf('falls'))
  const objects = c.entities.filter((e) => isObstacle(e.kind) && e.kind !== 'pier')
  assert(objects.length > 500)
  for (const e of objects) {
    const ship = SHIPS[e.kind as keyof typeof SHIPS]
    assert(Math.abs(e.x) + ship.width < 20)
  }
  for (const kind of ['buoy', 'skiff', 'barge', 'log', 'container', 'racer', 'fishing', 'tanker'])
    assert(
      objects.some((e) => e.kind === kind),
      kind,
    )
})

test('ボートレース場には競艇艇だけが浮かび、爆発する船は東京湾より前に出ない', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const c = new Course(seed)
    c.fill(0, startOf('bay') + 300)
    for (const e of c.entities) {
      if (e.z < startOf('river') - 28) assert(e.kind === 'racer' || e.kind === 'gold', e.kind)
      if (e.z < startOf('bay') - 28 && isObstacle(e.kind)) assert(!SHIPS[e.kind].blast, e.kind)
    }
  }
})

test('初回は1分から2分半で終わり、狙って壊すほど稼げる', () => {
  const total = { idle: 0, normal: 0 }
  for (let seed = 1; seed <= 6; seed++) {
    for (const mode of ['idle', 'normal'] as const) {
      const r = play(initialLevels(), seed, mode, 400)
      assert.equal(r.reason, 'fuel')
      assert(r.seconds > 40 && r.seconds < 200, mode + ' ' + r.seconds)
      assert(r.firstSmash < 9 && r.flips > 2 && r.chain < 4)
      total[mode] += r.cash.toNumber()
    }
  }
  assert(total.normal > total.idle * 1.4)
})

test('船体とモーターのどちらを強化しても、到達できる水域が伸びる', () => {
  const reach = (levels: { motor: number; rudder: number; hull: number }) => {
    let sum = 0
    for (let seed = 1; seed <= 5; seed++) sum += play(levels, seed, 'casual', 300).distance.toNumber()
    return sum
  }
  const base = reach(initialLevels())
  assert(reach({ motor: 1, rudder: 1, hull: 9 }) > base)
  assert(reach({ motor: 9, rudder: 1, hull: 1 }) > base)
  assert(reach({ motor: 9, rudder: 9, hull: 9 }) > base * 1.4)
})

test('全パーツでLv.100万になっても次の1段階の強化差分を表示する', () => {
  for (const l of [1, 10, 75, 500, 1200, 5000, 100000, 1000000]) {
    for (const part of ['hull', 'motor', 'rudder'] as const) {
      const { before, after } = performanceChange(part, l, l + 1)
      assert.notEqual(before, after, part + ' ' + l)
    }
  }
})
