import test from 'node:test'
import { strict as assert } from 'node:assert'
import { FrameBudget, resolution } from '../src/render/resolution'

function run(budget: FrameBudget, frames: number, ...cadence: number[]) {
  let changes = 0
  for (let i = 0; i < frames; i++) {
    if (budget.sample(1 / cadence[i % cadence.length])) changes++
  }
  return changes
}
test('自動画質は継続負荷で解像度と描画量を落とし、安定走行で段階的に復帰する', () => {
  const clock = new FrameBudget()
  const measure = () => resolution('auto', 390, 844, 3, clock.scale)
  assert.deepEqual(measure(), { ratio: 1.8, low: false })
  assert.equal(run(clock, 244, 25), 4)
  assert.equal(clock.scale, 0.52)
  assert(measure().low)
  assert.equal(measure().ratio, 1.8 * 0.52)
  assert.equal(run(clock, 540, 60), 0)
  assert.equal(run(clock, 3800, 60), 7)
  assert.deepEqual(measure(), { ratio: 1.8, low: false })
})
test('30Hz固定の端末と同じ平均速度の不規則な描画を区別する', () => {
  const clock = new FrameBudget()
  assert.equal(run(clock, 451, 30), 1)
  assert.equal(clock.scale, 0.87)
  clock.reset()
  assert.equal(run(clock, 451, 60, 20), 4)
  assert.equal(clock.scale, 0.52)
})
test('一度の遅延や復帰、再スタートでは解像度を下げない', () => {
  const clock = new FrameBudget()
  assert.equal(run(clock, 81, 60), 0)
  for (const dt of [0, -1, Number.NaN, Infinity, 1.5, 0.117]) assert.equal(clock.sample(dt), false)
  assert.equal(run(clock, 120, 60), 0)
  run(clock, 150, 23)
  assert(clock.scale < 1)
  clock.reset()
  assert.equal(clock.scale, 1)
  assert(!clock.sample(1 / 23))
})
test('固定画質と超高解像度の画素予算は自動調整の影響を受けない', () => {
  for (const [quality, ratio] of [
    ['high', 2.5],
    ['medium', 1.5],
    ['low', 1],
  ] as const) {
    assert.deepEqual(resolution(quality, 390, 844, 3, 0.52), { ratio, low: quality === 'low' })
  }
  assert.equal(resolution('auto', 1280, 720, 1, 0.52).ratio, 0.87)
  assert.equal(resolution('auto', 390, 844, 0.73, 0.65).ratio, 0.73)
  const large = resolution('auto', 3840, 2160, 2, 0.52)
  assert(large.ratio ** 2 * 3840 * 2160 <= 2_160_001)
  assert(large.low)
})
