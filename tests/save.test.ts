import assert from 'node:assert/strict'
import test from 'node:test'
import { D } from '../src/game/economy'
import { Race, type Result } from '../src/game/race'
import { freshSave, parseSave, settle, newRecords, Storage, titles, VERSION } from '../src/game/save'
import { evenLevels, RACE } from '../src/game/balance'

const results: Result = {
  cash: new D('3.41e2394'),
  distance: new D('3.323e485'),
  speed: new D(588),
  flips: 404,
  area: 22,
  lap: 1,
  seconds: 268,
  chain: 7,
  reason: 'fuel',
}
test('巨大な記録、称号、各種設定と装備をJSONで往復する', () => {
  const save = freshSave()
  save.levels = { motor: 1024, rudder: 124, hull: 948, tank: 77 }
  save.settings.quality = 'low'
  save.settings.muteMusic = true
  save.settings.sensitivity = 1.5
  const first = settle(save, results)
  assert.equal(first.title, '多摩川の神')
  assert.equal(first.laps, 1)
  assert.equal(first.runs, 1)
  assert.deepEqual(parseSave(JSON.stringify(first)), first)
  assert.deepEqual(newRecords(first, results), {
    speed: false,
    cash: false,
    distance: false,
    area: false,
    chain: false,
  })
})
test('極端なレベルでも出走直後に作ったセーブを次回読み込める', () => {
  const save = freshSave()
  const level = 1e14
  save.levels = evenLevels(level)
  const run = new Race(save.levels)
  for (let i = 0; i < 60; i++) run.step(RACE.step, 0)
  const next = settle(save, run.result())
  assert.deepEqual(parseSave(JSON.stringify(next)), next)
})

test('途中保存とリザルトは同じ出走前残高から精算し、二重計上しない', () => {
  const save = freshSave()
  save.cash = save.totalCash = '8100'
  const r = new Race(save.levels)
  for (let i = 0; i < 480; i++) r.step(RACE.step, 0)
  const intermediate = settle(save, r.result('recovered'))
  assert.equal(intermediate.cash, intermediate.totalCash)
  const recovered = parseSave(JSON.stringify(intermediate))
  assert.equal(recovered.cash, r.cash.add(8100).toString())
  for (let i = 0; i < 900; i++) r.step(RACE.step, 0)
  const after = settle(save, r.result('return'))
  assert.equal(after.cash, r.cash.add(8100).toString())
  assert.equal(after.runs, 1)
  assert.equal(save.cash, '8100')
  assert(new D(after.cash).gt(recovered.cash))
})
test('未対応バージョン、非数、不正なレベル、負数、構造の違うデータを弾く', () => {
  const valid = freshSave()
  for (const patch of [
    { version: VERSION - 1 },
    { version: VERSION + 1 },
    { cash: '-99' },
    { cash: '1.5' },
    { cash: 'NaN' },
    { totalCash: 'Infinity' },
    { bestDistance: '1e99999999999999999' },
    { levels: {} },
    { levels: { motor: 1, rudder: 1, hull: 1 } },
    { levels: { ...valid.levels, hull: 0 } },
    { levels: { ...valid.levels, motor: Number.MAX_SAFE_INTEGER + 1 } },
    { runs: 1.5 },
    { totalFlips: -999 },
    { bestArea: '<span>' },
  ]) {
    assert.throws(() => parseSave(JSON.stringify({ ...valid, ...patch })))
  }
  assert.throws(() => parseSave('{'))
  assert.throws(() => parseSave(' '.repeat(100001)))
})
test('読み込む設定を検証し、自由入力を画面に差し込まない', () => {
  const save = freshSave()
  const data = parseSave(
    JSON.stringify({
      ...save,
      title: '<div>',
      settings: { quality: 'ultra', sensitivity: 100, effects: -3, music: 'no', commentary: 1 },
    }),
  )
  assert.equal(data.title, '新人選手')
  assert.equal(data.settings.sensitivity, 1.8)
  assert.equal(data.settings.quality, 'auto')
  assert.equal(data.settings.effects, 0)
  assert.equal(data.settings.music, save.settings.music)
  assert.equal(data.settings.commentary, true)
})

test('称号は到達水域だけで決まり、表示中の称号は一覧で最後に獲得したものと一致する', () => {
  const cases: [number, string, number][] = [
    [0, '新人選手', 1],
    [1, '多摩川のエース', 2],
    [3, '東京湾の支配者', 3],
    [6, '太平洋の怪物', 4],
    [13, '七つの海の覇者', 5],
    [16, '銀河級競艇選手', 6],
    [20, '多摩川の神', 7],
  ]
  for (const [bestArea, name, count] of cases) {
    const save = parseSave(JSON.stringify({ ...freshSave(), bestArea, bestSpeed: '1e9' }))
    const earned = titles(save).filter((t) => t.unlocked)
    assert.equal(save.title, name)
    assert.equal(earned.length, count)
    assert.equal(earned.at(-1)?.name, name)
  }
})

test('違う形式のセーブは捨てて新しく始め、壊れた現行のセーブは上書きせずに残す', () => {
  const stored = new Map<string, string>()
  const globals = globalThis as Record<string, unknown>
  globals.localStorage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  }
  globals.window = { matchMedia: () => ({ matches: false }) }
  try {
    const played = { ...freshSave(), runs: 12, cash: '5000' }
    new Storage().put(played)
    const [key] = stored.keys()
    assert.deepEqual(new Storage().load(), played)

    stored.set(key, JSON.stringify({ ...played, version: VERSION - 1 }))
    const store = new Storage()
    assert.deepEqual(store.load(), freshSave())
    store.put(freshSave())
    assert.equal(JSON.parse(stored.get(key)!).version, VERSION)
    assert.equal(stored.size, 1)

    const broken = JSON.stringify({ ...played, cash: 'NaN' })
    stored.set(key, broken)
    const guarded = new Storage()
    assert.deepEqual(guarded.load(), freshSave())
    guarded.put(freshSave())
    assert.equal(stored.get(key), broken)
  } finally {
    delete globals.localStorage
    delete globals.window
  }
})
