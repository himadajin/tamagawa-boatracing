import test from 'node:test'
import assert from 'node:assert/strict'
import { improve, play } from '../scripts/balance'
import { initialLevels } from '../src/game/balance'
import { D } from '../src/game/economy'

test('普通に操作して強化すれば、30分以内に1周し、その後は1走で桁違いに強くなる', () => {
  for (const seed of [300, 600]) {
    let levels = initialLevels(),
      wallet = new D(0),
      seconds = 0,
      runs = 0
    for (let lap = 0; !lap;) {
      const before = levels.hull
      const r = play(levels, seed + ++runs, 'normal', 900)
      assert.equal(r.reason, 'fuel')
      seconds += r.seconds
      ;({ updated: levels, wallet } = improve(levels, wallet.add(r.cash)))
      assert(levels.hull > before, 'nothing to buy after run ' + runs)
      lap = r.lap
      if (lap) assert(levels.hull > 4 * before)
      assert(seconds < 1800 && runs <= 10, runs + ' runs, ' + seconds + ' s')
    }
  }
})
