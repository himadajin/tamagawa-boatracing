import test from 'node:test'
import assert from 'node:assert/strict'
import { evenLevels, RACE, SURGE } from '../src/game/balance'
import { SHIPS, type Obstacle } from '../src/game/course'
import { factor, fit, GEAR, GEAR_IDS, reward, unlocked, type Fitted } from '../src/game/gear'
import { Race, type Result } from '../src/game/race'
import { discoveries, freshSave, parseSave, settle } from '../src/game/save'
import { D } from '../src/game/economy'
import { STAGES } from '../src/game/stages'

const reached = (area: number): Result => ({
  cash: new D(1000),
  distance: new D(900),
  speed: new D(80),
  flips: 4,
  area,
  lap: Math.floor(area / STAGES.length),
  seconds: 60,
  chain: 1,
  reason: 'fuel',
})
/** Prize for one hit, without the starting money. */
function hit(kind: Obstacle, gear: Fitted | null, surge = false) {
  const r = new Race(evenLevels(60), 31, 0, gear)
  r.course.entities.length = 0
  r.boat.throttle = 1
  if (surge) r.boat.surge = SURGE.seconds
  const before = r.cash
  r.course.spawn(kind, 0, 1, 0)
  r.step(RACE.step, 0)
  return r.cash.sub(before).toNumber()
}

test('装備は1周目の途中で1つずつ手に入り、1周ごとに倍率が2倍になる', () => {
  const areas = GEAR_IDS.map((id) => GEAR[id].area)
  assert.deepEqual(
    areas,
    [...areas].sort((a, b) => a - b),
  )
  assert(areas.every((area) => area > 0 && area < STAGES.length))
  for (const id of GEAR_IDS) {
    assert(!unlocked(id, GEAR[id].area - 1) && unlocked(id, GEAR[id].area))
    assert.equal(fit(id, GEAR[id].area - 1), null)
    assert.equal(factor(id, STAGES.length - 1), GEAR[id].prize)
    assert.equal(factor(id, 2 * STAGES.length), 4 * GEAR[id].prize)
  }
})

test('装備は狙った相手の賞金だけを増やし、スポンサー旗は全部を増やす', () => {
  const at = (id: (typeof GEAR_IDS)[number]) => ({ id, factor: 5 })
  assert.equal(hit('racer', at('sponsor')), 5 * hit('racer', null))
  assert.equal(hit('racer', at('ram')), hit('racer', null))
  assert.equal(hit('fishing', at('ram')), 5 * hit('fishing', null))
  assert.equal(hit('racer', at('turbo')), hit('racer', null))
  assert.equal(hit('racer', at('turbo'), true), 5 * hit('racer', null, true))
  assert.equal(reward(at('horn'), 'racer', 1, false), 1)
  assert.equal(reward(at('horn'), 'racer', 2, false), 5)
  for (const kind of ['tanker', 'iceberg', 'meteor', 'container'] as const) {
    assert(SHIPS[kind].armor > SHIPS.racer.armor)
    assert.equal(reward(at('ram'), kind, 1, false), 5)
  }
})

test('装備は速さ、威力、燃料を変えない', () => {
  for (const id of GEAR_IDS) {
    const plain = new Race(evenLevels(9), 4),
      fitted = new Race(evenLevels(9), 4, 0, { id, factor: 8 })
    assert.deepEqual(fitted.stats, plain.stats)
    assert.equal(fitted.fuel, plain.fuel)
  }
})

test('最初の装備は自動で付き、2つ目からは選んだものを保つ', () => {
  const first = settle(freshSave(), reached(GEAR.sponsor.area))
  assert.equal(first.gear, 'sponsor')
  assert.deepEqual(discoveries(first, GEAR.ram.area), ['horn', 'ram'])
  const second = settle(first, reached(GEAR.ram.area))
  assert.equal(second.gear, 'sponsor')
  assert.equal(parseSave(JSON.stringify({ ...second, gear: 'ram' })).gear, 'ram')
  // Taken off on purpose, so a later find is not fitted behind the player's back.
  assert.equal(settle({ ...second, gear: null }, reached(GEAR.ram.area)).gear, null)
})

test('手に入れていない装備や知らない装備を、セーブから付けない', () => {
  const save = JSON.parse(JSON.stringify({ ...freshSave(), bestArea: 3 }))
  for (const gear of ['turbo', 'toString', '<b>', 4, null])
    assert.equal(parseSave(JSON.stringify({ ...save, gear })).gear, null)
  assert.equal(parseSave(JSON.stringify({ ...save, gear: 'sponsor' })).gear, 'sponsor')
  // Saves from before the equipment existed.
  assert.equal(parseSave(JSON.stringify({ ...save, gear: undefined })).gear, 'sponsor')
  assert.equal(parseSave(JSON.stringify({ ...save, bestArea: 0, gear: undefined })).gear, null)
})
