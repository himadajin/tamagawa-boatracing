import { utilityHull, SKIFF } from '../src/render/moorings'
import { stackPoint } from '../src/render/pacific'
import { PODS, SurfaceRing, SHOAL, swimming, sounding } from '../src/render/sounding'
import { locate, STAGES } from '../src/game/stages'
import { strict as assert } from 'node:assert'
import test from 'node:test'
import { initialLevels } from '../src/game/balance'
import { Race } from '../src/game/race'
import { shortWaves } from '../src/render/capillary'
import { Impacts, SternTrack } from '../src/render/displacement'
import { WaveSpectrum } from '../src/render/spectrum'
import { WaterGrid } from '../src/render/waterGrid'
import { crossing, WakeField } from '../src/render/hydrodynamics'
import { powerhead } from '../src/render/powerhead'
import { fishing } from '../src/render/fishing'
import { Model } from '../src/render/geometry'
import { distantRacer, rivalGeometry, SPEC } from '../src/render/boat'
import { liquidTank, ISO20, deckLoad } from '../src/render/marine'
import { entity, SHIPS } from '../src/game/course'
import { Stowage, type Splash } from '../src/render/stowage'
import { Euler, Matrix4, Vector3 } from 'three'

const near = (a: number, b: number, eps = 1e-6) => assert(Math.abs(a - b) < eps, a + ' vs ' + b)

test('航跡は船尾の通過位置を保ち、切り返しや再出走で過去の水面を書き換えない', () => {
  const track = new SternTrack()
  const run = new Race(initialLevels())
  for (let i = 0; i <= 40; i++) {
    run.boat.x = i * 0.1
    track.update(run, i * 0.355)
  }
  near(track.offsets.y, -0.4)
  near(track.offsets.w, -1.2)
  for (let i = 1; i <= 4; i++) {
    run.boat.x = 4 - i * 0.1
    track.update(run, 14.2 + i * 0.355)
  }
  near(track.offsets.y, 0.4)
  near(track.offsets.z, 0)
  near(track.offsets.w, -0.4)
  track.update(new Race(initialLevels()), 0)
  assert.deepEqual(track.offsets.toArray(), [0, 0, 0, 0])
})

test('衝突で生じた波は川面に残り、しぶきは前進して落下し、停止中は増えない', () => {
  const run = new Race(initialLevels()),
    impacts = new Impacts()
  run.events.length = 0
  run.boat.speed = 42
  run.events.push({
    type: 'burst',
    effect: 'explosion',
    x: 1.1,
    z: 16.2,
    y: 0.6,
    count: 49,
    source: 'tanker',
  })
  impacts.update(run, false)
  const start = impacts.rings[0].clone()
  assert.equal(impacts.count, 1)
  assert(start.y < 0 && start.y > -8)
  impacts.update(run, false)
  assert.equal(impacts.count, 1)
  run.events.length = 0
  run.elapsed = 0.134
  run.flow = 5.9
  impacts.update(run, false)
  near(impacts.rings[0].y, start.y + run.flow)
  assert(impacts.jets[0].y < impacts.rings[0].y)
  assert(impacts.rings[0].z > start.z && impacts.rings[0].w < start.w)
  run.elapsed = 2.5
  impacts.update(run, false)
  assert.equal(impacts.count, 0)
})

test('自由表面の位相は航行距離の原点をずらしても連続し、傾斜は風向によって分散する', () => {
  const sea = new WaveSpectrum()
  const d = 920.52
  sea.advance(11, 0, 1.61)
  const height = sea.height(3, -7)
  sea.advance(11, 6, 1.61)
  near(sea.height(3, -1), height)
  sea.advance(14, d * 10000, 1.19)
  for (const wave of sea.trains) assert(Math.abs(wave.w) <= 2 * Math.PI)
  const sample = shortWaves(64)
  const mean = (a: Float32Array) => a.reduce((s, x) => s + x, 0) / a.length
  const rms = (a: Float32Array) => Math.sqrt(mean(a.map((x) => x * x)))
  near(mean(sample.height), 0)
  near(rms(sample.height), 1)
  near(mean(sample.dx), 0)
  near(mean(sample.dy), 0)
  near(rms(sample.dx) ** 2 + rms(sample.dy) ** 2, 2)
  assert(rms(sample.dy) > rms(sample.dx))
})

test('前後左右の喫水点に対する傾きと水位を巡航姿勢に反映する', () => {
  const sea = new WakeField()
  sea.height = (x, z) => 2 + 0.16 * x - 0.21 * z
  const attitude = sea.support(0, 0, 2, 1.43, 5.985)
  near(attitude.level, 2)
  near(attitude.roll, Math.atan(0.16))
  near(attitude.pitch, Math.atan(0.21))
})

test('遠距離の艇も同じ全幅で表示し、タンクの枠をISO寸法に収める', () => {
  const far = distantRacer(3),
    nearby = rivalGeometry(3),
    tank = liquidTank()
  assert(far.index!.count * 15 < nearby.index!.count)
  for (const geometry of [far, nearby, tank]) geometry.computeBoundingBox()
  const v = new Vector3()
  near(far.boundingBox!.getSize(v).x, 1.336, 0.002)
  near(nearby.boundingBox!.getSize(v).x, 1.336, 0.002)
  tank.boundingBox!.getSize(v)
  near(v.x, ISO20.width)
  near(v.y, ISO20.height)
  near(v.z, ISO20.length)
})

test('水面から突き出た須美寿島の頂部は 136 m で閉じ、岩壁は航路に入らない', () => {
  const top = stackPoint(0, 1)
  near(top[1], 136)
  for (let i = 0; i <= 127; i++) {
    for (let j = 0; j < 3; j++) near(stackPoint(i / 127, 1)[j], top[j])
    for (let v = 0; v <= 53; v++) {
      const [x, y, z] = stackPoint(i / 127, v / 53)
      assert([x, y, z].every(Number.isFinite))
      assert(y <= 136 && x - 103 < -20)
    }
  }
})

test('生き物の潜水後も波紋が少し残り、水域を抜けると完全に消える', () => {
  const at = (id: string) =>
    STAGES.slice(
      0,
      STAGES.findIndex((s) => s.id === id),
    ).reduce((s, t) => s + t.length, 0)
  const focus = new SurfaceRing()
  const pacific = at('pacific'),
    ancient = at('ancient')
  near(sounding(10).depth, 1)
  for (const [i, whale] of PODS.entries()) {
    focus.update(locate(pacific + whale - 80), 17)
    const radius = focus.z
    assert(focus.w > 0.1 && focus.y < -50)
    assert.equal(Math.sign(focus.x), i % 2 ? -1 : 1)
    focus.update(locate(pacific + whale - 10), 18)
    assert(focus.w > 0.1 && focus.z > radius)
  }
  for (const station of SHOAL) {
    focus.update(locate(ancient + station - 10), 33)
    near(swimming(station, 33, 10).depth, 1)
    assert(focus.w > 0.01)
    focus.update(locate(ancient + station + 26), 34)
    near(focus.w, 0)
  }
  focus.update(locate(0), 0)
  near(focus.w, 0)
})

test('各進化段階の船外機は艇幅に収まり、上位の制御部品も有限の頂点で構成される', () => {
  near(SPEC.beam, 1.336)
  near(SPEC.length, 2.895)
  const counts = new Set<number>()
  for (const kit of [0, 1, 2, 3, 4, 5, 6, 7, 20]) {
    const parts = { metal: new Model(), steel: new Model(), jacket: new Model(), rubber: new Model() }
    powerhead(parts, kit, 0xdcdedb)
    let facets = 0
    for (const batch of Object.values(parts)) {
      const shape = batch.geometry()
      if (!shape.index!.count) continue
      for (const key of ['position', 'normal']) assert(shape.attributes[key].array.every(Number.isFinite))
      shape.computeBoundingBox()
      const bounds = shape.boundingBox!
      assert(Math.max(-bounds.min.x, bounds.max.x) < SPEC.beam / 2)
      assert(bounds.min.z > 1.02 && bounds.max.z < 1.74)
      facets += shape.index!.count / 3
      shape.dispose()
    }
    counts.add(facets)
    assert(facets < 18000)
  }
  assert.equal(counts.size, 8)
})

test('小型漁船は船型ごとに艤装が異なり、3艇とも水面下は同じ衝突寸法に収まる', () => {
  const rigs = new Set<number>()
  for (const style of [0, 1, 2]) {
    const model = new Model()
    fishing(model, style)
    const geo = model.geometry()
    geo.computeBoundingBox()
    const { min, max } = geo.boundingBox!
    const { length, width } = SHIPS.fishing
    near(min.y, -0.63)
    near(min.z, -length)
    assert(max.z > length && max.z < length + 0.63)
    assert(max.x < width + 0.17 && min.x > -width - 0.17)
    assert(max.y > 3.6 && max.y < 4.25)
    rigs.add(max.y)
    assert(geo.index!.count / 3 < 15000)
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getY(i) + 0.63) > 1e-5) continue
      assert(Math.abs(p.getX(i)) <= width && Math.abs(p.getZ(i)) <= length + 1e-6)
    }
    for (const key of ['position', 'normal']) assert(geo.attributes[key].array.every(Number.isFinite))
    geo.dispose()
  }
  assert.equal(rigs.size, 3)
})

test('12 種の積み荷は甲板内で支持され、転覆直前の船の傾きと位置を保持して離れる', () => {
  const paths = new Set()
  for (let id = 1; id <= 12; id++) {
    const stack = deckLoad(id, false)
    paths.add(JSON.stringify(stack))
    const slots = new Set()
    for (const i of stack) {
      const key = [i.x, i.y, i.z].join('/')
      assert(!slots.has(key))
      slots.add(key)
      assert(Math.abs(i.x) + ISO20.width * 0.5 < SHIPS.tanker.width)
      assert(i.z - ISO20.length * 0.5 > -11.63 && i.z + ISO20.length * 0.5 < 7.705)
      if (i.y > 4)
        assert(stack.some((o) => o.x === i.x && o.z === i.z && Math.abs(i.y - o.y - ISO20.height) < 1e-5))
    }
    const ship = entity('tanker', 1.61, 17.89, id)
    const hold = new Stowage()
    const before = new Matrix4()
      .makeRotationFromEuler(new Euler(0.13, -0.08, 0.24))
      .setPosition(ship.x, 0.19, -ship.z)
    hold.stowed(ship, before)
    ship.flight = 0.001
    const contacts: Splash[] = []
    const level = { height: () => 0.15 }
    hold.step(ship, 0.001, 0, level, contacts)
    const inAir = hold.released(ship)!
    assert.equal(inAir.length, stack.length)
    for (const [i, parcel] of inAir.entries()) {
      const c = stack[i]
      const start = before.clone().multiply(new Matrix4().makeTranslation(c.x, c.y, c.z))
      parcel.transform.elements.forEach((n, j) => near(n, start.elements[j]))
      assert.equal(parcel.color, c.color)
      assert.equal(parcel.tank, c.tank)
    }
    assert.equal(contacts.length, 0)
    for (let f = 1; f <= 75; f++) {
      ship.flight = 0.001 + f / 60
      hold.step(ship, ship.flight, f, level, contacts)
    }
    assert(inAir.every((item) => item.touched))
    assert(contacts.length >= 2 && contacts.length < stack.length)
    const n = contacts.length
    hold.step(ship, 1.28, 76, level, contacts)
    assert.equal(contacts.length, n)
  }
  assert.equal(paths.size, 12)
})

test('作業艇の舷側は19 ft級和船の寸法に収まり、両舷で喫水が揃う', () => {
  const g = utilityHull().geometry()
  g.computeBoundingBox()
  const box = g.boundingBox!,
    size = box.getSize(new Vector3())
  near(size.z, SKIFF.length)
  near(size.x, SKIFF.beam, 0.003)
  near(box.min.x, -box.max.x)
  assert(box.min.y < 0 && box.max.y > 0.8)
  const pos = g.attributes.position
  for (const side of [-1, 1]) {
    let depth = Infinity
    for (let j = 0; j < pos.count; j++) if (pos.getX(j) * side > 0.191) depth = Math.min(depth, pos.getY(j))
    near(depth, -0.263)
  }
  g.dispose()
})

test('旋回した前走艇の引き波は、船尾を通過したときの位置に残る', () => {
  const r = new Race(initialLevels())
  const sea = new WakeField()
  r.course.entities = []
  const ship = r.course.spawn('racer', 0, 40, 12)
  // Over 35 m of racing the other boat advances 15 m. The relative z
  // actually goes backwards. Store absolute stations to separate them.
  for (let i = 0; i <= 30; i++) {
    ship.z = 40 - (20 * i) / 30
    ship.x = Math.min(i, 20) * 0.1 - Math.max(0, i - 20) * 0.1
    sea.prepare(r.place, i / 12, (35 * i) / 30, r, false)
  }
  const a = sea.keels[1],
    curve = sea.path[1]
  near(ship.x + crossing(a, curve, a.x + 3), 1.6)
  near(ship.x + crossing(a, curve, a.x + 7), 1.6)
  near(ship.x + crossing(a, curve, a.x + 13), 0.4)
  near(ship.x + crossing(a, curve, a.x + 23), 0)
  const along = a.x + 7
  const x = 1.6 + SHIPS.racer.width * 0.88 + along * 0.214
  const y = along - ship.z
  assert(sea.height(x, y, true) > sea.height(x, y) + 0.06)
  near(sea.height(x, y, true, ship), sea.height(x, y))
  const old = curve.clone()
  sea.prepare(r.place, 30 / 12, 35, r, true)
  assert.deepEqual(old, sea.path[1])
  r.course.entities = [entity('racer', 6, 20)]
  sea.prepare(r.place, 30 / 12, 35, r, false)
  assert.deepEqual(sea.path[1].toArray(), [0, 0, 0, 0])
})

test('水面の格子は全画質で同じ範囲を覆い、高画質では艇の周りを10 cm未満に分割する', () => {
  const geo = new WaterGrid()
  const n = geo.attributes.position
  assert(geo.index!.array instanceof Uint16Array)
  assert(n.count < 65536)
  let count = 0
  for (const grade of ['high', 'medium', 'low'] as const) {
    geo.select(grade)
    const { start, count: total } = geo.drawRange
    if (count) assert.equal(count, total * 4)
    count = total
    assert(start + total <= geo.index!.count)
    let closest = Infinity,
      area = 0,
      nearest = 0
    for (let i = start; i < start + total; i += 3) {
      const a = geo.index!.getX(i),
        b = geo.index!.getX(i + 1),
        c = geo.index!.getX(i + 2)
      const x = n.getX(a),
        z = n.getZ(a)
      const dy = (n.getZ(b) - z) * (n.getX(c) - x) - (n.getX(b) - x) * (n.getZ(c) - z)
      if (!(dy > 0)) assert.fail('Invalid triangle at ' + i)
      area += dy * 0.5
      if (x === 0 && z === 0) {
        closest = Math.min(closest, dy)
        nearest++
      }
    }
    assert(nearest > 0)
    near(area, (n.getX(n.count - 1) - n.getX(0)) * (n.getZ(n.count - 1) - n.getZ(0)), 0.01)
    if (grade === 'high') assert(closest < 0.1 ** 2)
  }
})
