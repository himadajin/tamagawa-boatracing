import test from 'node:test'
import assert from 'node:assert/strict'
import { play } from '../scripts/balance'
import { evenLevels } from '../src/game/balance'

test('どれだけ強化しても燃料はいつか尽き、1走が15分を超えない', () => {
  for (const level of [1000, 1000000]) {
    const r = play(evenLevels(level), 41, 'normal', 900)
    assert.equal(r.reason, 'fuel')
    assert(r.lap >= 1)
  }
})
