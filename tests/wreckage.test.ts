import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { evenLevels } from '../src/game/balance'
import { SHIPS, type Obstacle } from '../src/game/course'
import { Race } from '../src/game/race'
import { probe } from '../src/render/probe'
import { Model } from '../src/render/geometry'
import type { WakeField } from '../src/render/hydrodynamics'
import { saddleTanks } from '../src/render/tanks'
import { splinter, torn, Wreckage } from '../src/render/wreckage'

const sea = (wet: number) => ({ afloat: () => wet, height: () => 0 }) as unknown as WakeField
const bounds = (g: T.BufferGeometry) => {
  g.computeBoundingBox()
  return g.boundingBox!
}

test('破片は有限の大きさで、相手ごとに違う形で飛び散り、時間がたつと消える', () => {
  for (const g of [torn(1), splinter(2)]) {
    const size = bounds(g).getSize(new T.Vector3())
    assert(size.toArray().every((n) => Number.isFinite(n) && n > 0.02 && n < 1.4))
    assert([...g.getAttribute('normal').array].every(Number.isFinite))
  }
  const race = new Race(evenLevels(20), 3)
  for (const kind of Object.keys(SHIPS) as Obstacle[]) {
    if (kind === 'pier') continue
    const wreckage = new Wreckage()
    wreckage.burst(kind, 0, 12, race.boat.speed, false)
    const pieces = wreckage.fragments.length
    assert(pieces >= 5, kind)
    wreckage.update(1 / 60, race, sea(1))
    assert.equal(Object.values(wreckage.meshes).filter((m) => m.visible).length > 0, true)
    for (let i = 0; i < 180; i++) wreckage.update(1 / 60, race, sea(1))
    assert.equal(wreckage.fragments.length, 0, kind)
    assert(Object.values(wreckage.meshes).every((m) => !m.visible))
  }
})

test('岩は岩の破片に、氷は氷の塊になる', () => {
  const only = (kind: Obstacle) => {
    const w = new Wreckage()
    w.burst(kind, 0, 12, 60, false)
    return [...new Set(w.fragments.map((p) => p.shape))]
  }
  assert.deepEqual(only('meteor'), ['rock'])
  assert.deepEqual(only('iceberg'), ['block'])
  assert.deepEqual(only('log'), ['splinter'])
})

test('水上の破片は着水し、宇宙の破片は落ちない', () => {
  const race = new Race(evenLevels(20), 3)
  const run = (wet: number) => {
    const w = new Wreckage()
    w.burst('racer', 0, 40, race.boat.speed + 30, false, 0, () => 0.5)
    const speed = w.fragments[0].vy
    for (let i = 0; i < 70; i++) w.update(1 / 60, race, sea(wet))
    return { speed, piece: w.fragments[0] }
  }
  assert(run(1).piece.wet && run(1).piece.y < 0.1)
  const adrift = run(0)
  assert(!adrift.piece.wet && adrift.piece.vy === adrift.speed)
})

test('長い連鎖でも破片の数に上限がある', () => {
  const w = new Wreckage()
  for (let i = 0; i < 60; i++) w.burst('tanker', 0, 30, 60, false)
  assert(w.fragments.length <= 300)
  w.update(1 / 60, new Race(evenLevels(2), 1), sea(1))
  for (const mesh of Object.values(w.meshes)) assert(mesh.count <= mesh.instanceMatrix.count)
  w.reset()
  assert.equal(w.fragments.length, 0)
})

test('探査機の見た目は当たり判定に合う', () => {
  const m = new Model()
  probe(m)
  const box = bounds(m.geometry())
  const { width, length, height } = SHIPS.probe
  assert(Math.abs(box.max.x - width) < 0.15 && Math.abs(box.min.x + width) < 0.15)
  assert(box.max.z - box.min.z < 2 * length + 0.2)
  assert(Math.abs(box.max.y - height) < 0.2)
})

test('燃料タンクは進化するたびに見た目が変わり、最初は内蔵のまま', () => {
  const widths = Array.from({ length: 10 }, (_, tier) => {
    const root = new T.Group()
    saddleTanks(root, tier)
    if (!root.children.length) return 0
    const { min, max } = new T.Box3().setFromObject(root)
    assert(Math.abs(min.x + max.x) < 0.01 && max.x < 0.9)
    return max.x
  })
  assert.equal(widths[0], 0)
  for (let i = 1; i < 8; i++) assert(widths[i] > widths[i - 1])
  assert.equal(widths[9], widths[7])
})
