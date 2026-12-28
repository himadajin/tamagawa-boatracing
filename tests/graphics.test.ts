import { Stardust } from '../src/render/stardust'
import { asteroid, AsteroidField, drift } from '../src/render/asteroids'
import { houseboat } from '../src/render/marine'
import { shibaX, shibaZ } from '../src/render/shiba'
import { celestial, starRecords, starGrid, magnitudeRange } from '../src/render/catalog'
import { ringProfile, encodeOpacity } from '../src/render/ringProfile'
import { Soundings, soundingAt } from '../src/render/shore'
import { Color, DataUtils, Mesh, BoxGeometry, MeshLambertMaterial } from 'three'
import { Approach, definition, distantLimit } from '../src/render/approach'
import { strict as assert } from 'node:assert'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { FUCHU, azimuth, groundAt, rangeAt } from '../src/render/foothills'
import { Model, surveySurface, surface, type Vec } from '../src/render/geometry'
import { coarseView } from '../src/render/visibility'
import { Group, MathUtils, Vector3, Matrix4, PerspectiveCamera } from 'three'
import { initialLevels } from '../src/game/balance'
import { Course, SHIPS } from '../src/game/course'
import { FEEDER, FALLS, RAIL, RAINBOW, SHIBA, RIALTO, SUEZ, START, clockSite } from '../src/game/landmarks'
import { Race } from '../src/game/race'
import { freshSave, parseSave } from '../src/game/save'
import { LAP_LENGTH, STAGES, afloat, lengthOf, locate, type StageId } from '../src/game/stages'
import { ChaseCam } from '../src/render/camera'
import { Drop } from '../src/render/drop'
import {
  CAPTURE,
  orbitAtlas,
  intervals,
  followPhoton,
  impactScale,
  shadowHalfAngle,
} from '../src/render/geodesic'
import { WakeField, transitWave } from '../src/render/hydrodynamics'
import {
  EARTH,
  SATURN,
  deneb,
  nightfall,
  angularRadius,
  orbitalLeg,
  station,
  stationOpacity,
  voyage,
} from '../src/render/orbits'
import { crossAt, farSide, incomingReach, mistDensity } from '../src/render/passage'
import { previousClip } from '../src/render/reprojection'
import { WEATHER } from '../src/render/weather'

const startOf = (id: StageId) =>
  STAGES.slice(
    0,
    STAGES.findIndex((stage) => stage.id === id),
  ).reduce((s, v) => s + v.length, 0)
function close(a: number, b: number, tolerance = 1e-6) {
  assert(Math.abs(a - b) < tolerance, String(a) + ' ≠ ' + String(b))
}
test('全画質が保存され、周回と水域の境目で風と空間が連続する', () => {
  for (const quality of ['low', 'medium', 'high', 'auto'] as const) {
    const save = freshSave()
    save.settings.quality = quality
    assert.equal(parseSave(JSON.stringify(save)).settings.quality, quality)
  }
  const field = new WakeField()
  for (const { id, length } of STAGES) {
    const at = startOf(id) + length
    const before = locate(at - 0.0001),
      after = locate(at)
    field.prepare(before, 0, at - 0.0001, null, false)
    close(field.wind, WEATHER[after.stage.id].wind)
    close(orbitalLeg(before), orbitalLeg(after))
    const p = locate(at - crossAt)
    if (mistDensity(p) > 0) {
      close(mistDensity(p), 1)
      assert(!farSide(p) && farSide(locate(at - crossAt + 0.001)))
    }
  }
})
test('天体の視直径は観測距離と半径から決まり、区間の乗り継ぎで二重に投影されない', () => {
  const a = angularRadius(EARTH.radius, EARTH.radius + EARTH.altitude)
  const b = angularRadius(SATURN.radius, SATURN.distance)
  close(2 * MathUtils.radToDeg(a), 40.58, 0.03)
  close(2 * MathUtils.radToDeg(b), 54.07, 0.03)
  close(station.earth.value.w, Math.sin(a))
  close(station.saturn.value.w, Math.sin(b))
  const places = STAGES.slice(16)
  for (const { id, length } of places) {
    for (let i = 0; i <= 105; i++) {
      const p = locate(startOf(id) + length - i)
      const active = places.map((item) => stationOpacity(p, item.id)).filter((x) => x > 0)
      assert(active.length <= 1)
      assert((active[0] ?? 0) <= orbitalLeg(p) + 1e-6)
    }
  }
})
test('追走中は左右の操舵でも視軸を保ち、縦・横画面とも地球の縁が航路の下に見える', () => {
  const r = new Race(initialLevels())
  const rig = new ChaseCam(),
    cam = rig.camera
  r.place = locate(startOf('galaxy') + 55)
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [844, 390],
    [1920, 1080],
  ]) {
    rig.resize(width, height)
    for (const speed of [19, 98]) {
      r.boat.x = speed === 19 ? 13 : -13
      r.boat.vx = 14
      r.boat.speed = speed
      rig.chase(r, 1 / 60, 0)
      cam.updateMatrixWorld()
      close(cam.position.x, r.boat.x)
      close(cam.rotation.z, 0)
      close(cam.rotation.y, 0)
      const { x, y, z, w } = station.earth.value
      const axis = new Vector3(x, y, z)
      const east = new Vector3(-z, 0, x).normalize()
      // The highest point of the limb, just below the horizon.
      const up = new Vector3().crossVectors(east, axis).normalize()
      const top = axis
        .clone()
        .multiplyScalar(Math.sqrt(1 - w * w))
        .addScaledVector(up, w)
      assert(top.y < 0 && top.y > -0.09)
      const px = top.multiplyScalar(1000).add(cam.position).project(cam)
      assert(Math.abs(px.x) < 1 && Math.abs(px.y) < 1)
    }
  }
})
test('シュヴァルツシルト時空の臨界衝突係数で捕獲と脱出が分かれる', () => {
  close(CAPTURE, Math.sqrt(27))
  close(Math.sin(shadowHalfAngle) * impactScale, CAPTURE)
  assert.equal(followPhoton(CAPTURE * 0.999), 0)
  assert(followPhoton(CAPTURE * 1.001) > 2 * Math.PI)
  assert(followPhoton(7) > followPhoton(17))
  assert(followPhoton(17) > followPhoton(59))
  assert(followPhoton(impactScale) > Math.PI * 0.5)
  const depths: number[] = []
  followPhoton(4.7, (_, u) => depths.push(u))
  assert(depths.every((v) => Number.isFinite(v) && v > 0))
  assert.equal(depths.at(-1), 0.5)
})
test('多摩川の大時計は水面の端から4mに置き、右端を起点に40m手前を向く', () => {
  const { x, y, z, yaw } = clockSite()
  const [inside, bank] = soundingAt('pool', START.at)
  assert(inside > -START.inside && START.radius >= 1.5)
  close(bank - x, 4)
  assert(y <= 2.5 && y - START.radius > 0)
  close(z - START.radius * Math.sin(yaw), -START.at)
  close(x + (40 - START.at - z) * Math.tan(yaw), (START.bank + START.inside) / 2)
})
test('橋脚の衝突位置と桁の実寸がコース設定と整合する', () => {
  const c = new Course(703)
  c.fill(0, startOf('venice') + 560)
  const bridge = c.entities.find((e) => e.kind === 'pier')
  assert(bridge)
  close(bridge.z, startOf('river') + RAIL.at)
  close(bridge.x, RAIL.pierX)
  assert(Math.abs(bridge.x) + SHIPS.pier.width < soundingAt('river', RAIL.at)[0])
  assert(RAINBOW.length > RAINBOW.span && RAINBOW.clearance < RAINBOW.height)
  assert(RIALTO.span > 2 * locate(startOf('venice')).width)
  assert(SUEZ.span > SUEZ.width)
  close(SUEZ.width * 0.5 - SUEZ.axis, soundingAt('suez', SUEZ.at)[0])
})
test('ナイアガラの瀑布と着水面は同じ落差を使い、報酬の弧が水面に合流する', () => {
  const r = new Race(initialLevels()),
    drop = new Drop()
  const brink = startOf('falls') + FALLS.brink
  drop.prepare(locate(brink - 3), r.boat)
  close(drop.water(0), 0)
  close(drop.water(-30), -FALLS.height)
  r.boat.launch(true)
  r.boat.air = r.boat.airTime * 0.5
  drop.prepare(locate(brink + 36), r.boat)
  close(drop.progress, 0.5)
  r.boat.air = 0
  drop.prepare(locate(brink + 72), r.boat)
  close(drop.water(0), 0)
})
test('浮遊中の艇を除いてV字航跡が自艇の水位にも干渉する', () => {
  const r = new Race(initialLevels())
  const sea = new WakeField()
  r.course.entities.length = 0
  const o = r.course.spawn('racer', 0, 5, 12)
  const x = SHIPS.racer.width * 0.88 + 5 * 0.214
  sea.prepare(r.place, 1.2, 22, r, false)
  assert.equal(sea.count, 2)
  assert(sea.height(x, 0, true) > sea.height(x, 0) + 0.056)
  o.flight = 0.8
  sea.prepare(r.place, 1.2, 22, r, false)
  assert.equal(sea.count, 1)
  close(sea.height(x, 0, true), sea.height(x, 0))
})

test('直方体の高速生成でも汎用変換と頂点、法線、色、面の順序が一致する', () => {
  const model = new Model()
  const reference = new Model()
  const cube = new BoxGeometry()
  for (let i = 0; i < 100; i++) {
    const p: Vec = [i - 21.7, 0.32, -i * 3.2]
    const size: Vec = [0.016 + i, 3.46, 0.27]
    const color = i % 2 ? 0x7b4962 : 0x5f6778
    model.box(color, p, size)
    reference.add(cube, color, p, size)
  }
  for (const size of [
    [0, 1, 2],
    [-1, 2, 3],
  ] as Vec[]) {
    model.box(0xffffff, [0, 0, 0], size)
    reference.add(cube, 0xffffff, [0, 0, 0], size)
  }
  const a = model.geometry(),
    b = reference.geometry()
  for (const key of ['position', 'normal', 'color'])
    assert.deepEqual(a.attributes[key].array, b.attributes[key].array)
  assert.deepEqual(a.index!.array, b.index!.array)
  assert.equal(model.vertexCount, 102 * 24)
})

test('組み立て中の配列を拡張しても出力は独立し、65535番の頂点から32ビット索引を使う', () => {
  const model = new Model()
  const append = () => model.quad(0x112233, [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0])
  assert.equal(model.mesh(new Group()), undefined)
  for (let i = 0; i < 16383; i++) append()
  const first = model.geometry()
  assert(first.index!.array instanceof Uint16Array)
  first.attributes.position.setX(0, 42)
  first.index!.setX(0, 42)
  append()
  const next = model.geometry()
  assert.equal(first.attributes.position.count, 65532)
  assert.equal(next.attributes.position.count, 65536)
  assert.equal(next.attributes.position.getX(0), 0)
  assert.equal(next.index!.getX(0), 0)
  assert(next.index!.array instanceof Uint32Array)
  assert.deepEqual([...next.index!.array.slice(-6)], [65532, 65533, 65534, 65533, 65535, 65534])
})

test('窓のアーチが三角形に閉じても環境光の法線は有限で向きが正しい', () => {
  const g = new Model()
  g.quad(0xffffff, [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 0, 0])
  g.quad(0xffffff, [0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0])
  const attr = g.geometry().attributes.normal
  assert.equal(attr.count, 4)
  for (let i = 0; i < attr.count; i++) {
    assert.deepEqual(
      [attr.getX(i), attr.getY(i), attr.getZ(i)].map((x) => x + 0),
      [0, 0, 1],
    )
  }
})
test('多摩川の標高データと水面からの曲率補正が一致する', () => {
  const data = readFileSync(new URL('../public/terrain/fuchu.bin', import.meta.url))
  assert.equal(data.length, (FUCHU.columns + 1) * (FUCHU.rows + 1) * 2)
  close(azimuth(FUCHU.columns / 2), 0)
  close(rangeAt(0), 1820)
  close(rangeAt(FUCHU.rows), 86200)
  close(groundAt(FUCHU.level, 0), 0)
  close(groundAt(0, 80000), -542.27, 0.05)
  let high = 0
  for (let i = 0; i < data.length; i += 2) high = Math.max(high, data.readUInt16LE(i))
  assert(high > 1750 && high < 3800, String(high))
})

test('カメラの速度と左右の操舵が変わっても護岸の点を1フレーム前の座標に戻せる', () => {
  const camera = new PerspectiveCamera(53, 390 / 844, 0.085, 2800)
  camera.position.set(-1.018, 2.184, 5.8)
  camera.rotation.x = -0.157
  camera.updateMatrixWorld()
  const before = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  camera.position.set(-0.725, 2.321, 5.981)
  camera.rotation.x = -0.165
  camera.fov = 53.41
  camera.updateProjectionMatrix()
  camera.projectionMatrix.elements[9] += 0.014
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  camera.updateMatrixWorld()
  const offset = 1.11
  const history = previousClip(new Matrix4(), before, camera, offset)
  for (const point of [
    new Vector3(13, 8.11, -144),
    new Vector3(-0.22, 0, -29),
    new Vector3(0.51, 1.2, -934.1),
  ]) {
    const previous = point.clone().applyMatrix4(before)
    const recovered = point
      .clone()
      .add(new Vector3(0, 0, offset))
      .project(camera)
      .applyMatrix4(history)
    close(recovered.distanceTo(previous), 0, 1e-9)
  }
})

test('霧の奥に入る建物は1街区ずつ有効になり、東京の連続した護岸は遮られない', () => {
  const shore = startOf('venice')
  let last = 0
  for (let d = 188; d >= 1; d--) {
    const p = locate(shore - d)
    const blocks = Math.min(5, Math.ceil(incomingReach(p) / 60))
    assert(blocks >= last && blocks - last <= 1)
    if (blocks > last) {
      const depth = d + last * 60
      const veil = 1 - Math.exp(-0.06 * (Math.min(182, depth) - 14) * mistDensity(p) ** 2)
      assert(veil > 0.89)
    }
    last = blocks
  }
  assert.equal(last, 5)
  assert.equal(incomingReach(locate(startOf('airport') - 137)), Infinity)
})

test('地形の精度は描画ごとに切り替わり、間引いても四隅と隣接する形状が残る', () => {
  const rock = new Model()
  rock.box(0x404040, [-1, 0, 0], [1, 1, 1])
  rock.terrain(0x888888, 13, 8, 3, (u, v) => [u, u * v, v])
  rock.detail(() => rock.box(0x040404, [2, 2, 3], [1, 1, 1]))
  rock.box(0x121212, [5, 4, 3], [1, 1, 1])
  const parent = new Group(),
    full = new PerspectiveCamera(),
    mirror = new PerspectiveCamera()
  coarseView(mirror, true)
  const mesh = rock.mesh(parent)!
  const geo = mesh.geometry
  const attr = geo.attributes.position
  const draw = (camera: PerspectiveCamera) => {
    Reflect.apply(mesh.onBeforeRender, mesh, [null, null, camera])
    const { start, count } = geo.drawRange
    const indices = geo.index!.array.slice(start, start + count)
    assert(indices.every((n) => n < attr.count))
    return [...indices]
  }
  const normal = draw(full),
    small = draw(mirror)
  assert.equal(normal.length, 13 * 8 * 6 + 3 * 36)
  assert.equal(small.length, 5 * 3 * 6 + 2 * 36)
  assert.deepEqual(small.slice(0, 36), normal.slice(0, 36))
  assert.deepEqual(small.slice(-36), normal.slice(-36))
  for (const vertex of [0, 13, 8 * 14, 8 * 14 + 13]) assert(small.includes(24 + vertex))
  assert.deepEqual(draw(full), normal)
  coarseView(mirror, false)
  assert.deepEqual(draw(mirror), normal)
})

test('左右の岸線を実地形と共有し、区間境界や周回後も同じ水深データを参照する', () => {
  const survey = new Soundings()
  for (const stage of STAGES) {
    const start = startOf(stage.id)
    for (let d = 0; d < stage.length; d++) {
      const [left, right, slope, foam] = soundingAt(stage.id, d)
      assert(Math.min(left, right) >= stage.width, 'bank inside playable water at ' + stage.id + ' ' + d)
      assert(slope > 0 && foam >= 0 && foam < 1)
    }
    const pixels = survey.texture.image.data as Uint16Array
    for (const ahead of [-126, 0, 21, stage.length - 1, stage.length, stage.length + 123]) {
      const p = locate(start + ahead)
      const expected = soundingAt(p.stage.id, p.offset)
      // Seen from the boat, which is at most 900 m away.
      const from = Math.min(stage.length - 1, Math.max(20, ahead - 900))
      survey.update(locate(start + from))
      const pixel = Math.floor((survey.mapping.x + (ahead - from) * survey.mapping.y) * 2048)
      for (let k = 0; k < 4; k++) {
        const value = DataUtils.fromHalfFloat(pixels[pixel * 4 + k])
        assert(Math.abs(value - expected[k]) <= Math.max(0.001, 0.001 * expected[k]))
      }
    }
  }
  assert.deepEqual(soundingAt('pool', 0).slice(0, 2), [68, 32])
  assert.deepEqual(soundingAt('pool', 279).slice(0, 2), [16, 16])
  assert.equal(soundingAt('suez', 10)[0] + soundingAt('suez', 10)[1], 313)
  survey.texture.dispose()
})

test('地形をフレーム間で分割しても、境界の頂点・法線・UV は一括生成と一致する', () => {
  const sample = (u: number, v: number): Vec => [u * 58, Math.sin(7 * u + v) + Math.cos(12 * v), -v * 46]
  const part = surveySurface(114, 79, sample, 413)
  let result = part.next(),
    count = 0
  while (!result.done) {
    // Interleave unrelated models while the strip is suspended.
    new Model().box(0xff7385, [1, -1, 3], [6, 7, 3])
    count++
    result = part.next()
  }
  assert(count >= 18)
  const whole = surface(114, 79, sample)
  assert.deepEqual(result.value.index!.array, whole.index!.array)
  for (const k of ['position', 'normal', 'uv'])
    assert.deepEqual(result.value.attributes[k].array, whole.attributes[k].array)
  whole.dispose()
  result.value.dispose()
})

test('スエズの航行船は船尾から進路へ届く波を作り、次の水域には残さない', () => {
  close(FEEDER.depth - FEEDER.draft, 4.4)
  assert(FEEDER.beam < 0.1 * SUEZ.width)
  const field = new WakeField()
  const offset = (42 - 9.65) * Math.sqrt(8)
  field.transit.set(42, -74 - offset, 0, 1)
  const wave = transitWave(offset, 42)
  assert(wave > 0.067)
  close(field.height(0, 0), wave)
  assert(Math.abs(field.height(1.27, 0)) < 0.001)
  close(transitWave(-0.1, 0), 0)
  close(transitWave(350, 61), 0)
  field.prepare(locate(0), 0, 0, null, false)
  close(field.transit.w, 0)
})

test('星食データの環を正しい半径で読み、カッシーニの間隙で透過率が上がる', () => {
  const profile = readFileSync('public/surfaces/saturn.bin')
  const { inner, outer, bins } = ringProfile
  assert.equal(profile.length, bins)
  close(encodeOpacity(-0.18), 0)
  close(encodeOpacity(99), 1)
  const bin = (km: number) => Math.round(((km - inner) * bins) / (outer - inner))
  function mean(a: number, b: number) {
    const band = profile.subarray(bin(a), bin(b))
    return band.reduce((s, t) => s + t, 0) / (255 * band.length)
  }
  const c = mean(74658, 92000),
    b = mean(92000, 117507),
    a = mean(122170, 136775)
  assert(b > 0.67 && a > 0.33 && c > 0.052 && b > a && a > c)
  assert(mean(117507, 122170) < a * 0.354)
  assert(mean(136920, 139612) < 0.019)
})

test('輝星表の天球位置と光度が一致し、終端では M31 の方向へ星空を引き継ぐ', () => {
  const bytes = readFileSync('public/surfaces/bsc5p.bin')
  const stars = starRecords(bytes)
  assert.equal(stars.length, 9096)
  const sirius = stars.reduce((a, b) => (a.brightness > b.brightness ? a : b))
  close(sirius.ra * 360, 101.2871, 0.003)
  close(sirius.dec * 180 - 90, -16.7161, 0.002)
  const [low, high] = magnitudeRange
  close(high - ((high - low) * (sirius.brightness - 1)) / 254, -1.46, 0.02)
  const axis = deneb.clone().applyMatrix3(station.equator.value)
  close(axis.distanceTo(celestial(310.3579, 45.2803)), 0)
  const m31 = station.galactic.value.clone().applyMatrix3(station.localGroup.value)
  close(m31.distanceTo(celestial(10.684583, 41.269444)), 0)
  for (const compact of [false, true]) {
    const sky = starGrid(bytes, compact)
    const { width, height, data } = sky.image
    assert(data)
    const i = 4 * (Math.floor(sirius.dec * height) * width + Math.floor(sirius.ra * width))
    close(data[i + 2], sirius.brightness)
    sky.dispose()
  }
})
test('重力レンズの高次像は降着円盤の内外縁に対応し、臨界半径に近づく', () => {
  const solve = orbitAtlas()
  let n = 0,
    result = solve.next()
  while (!result.done) {
    n++
    result = solve.next()
  }
  assert.equal(n, 15)
  const table = result.value
  const reference = orbitAtlas(Infinity).next()
  assert(reference.done)
  assert.deepEqual(reference.value.image.data, table.image.data)
  reference.value.dispose()
  const { width, height, data } = table.image
  assert(data)
  let max = Infinity
  for (let i = 0; i <= 2 * intervals; i++) {
    const idx = (height - 2) * width + i
    const inner = DataUtils.fromHalfFloat(data[idx])
    const outer = DataUtils.fromHalfFloat(data[idx + 2 * intervals + 1])
    assert(inner > 0 && inner < outer && outer < max)
    max = outer
    if (i % 32 === 0) {
      for (const [edge, radius] of [
        [inner, 5.86],
        [outer, 25.8],
      ]) {
        let found = 0
        followPhoton(CAPTURE + edge, (j, u) => {
          if (j === i + intervals) found = u
        })
        close(found, 1 / radius, 0.0024)
      }
    }
  }
  assert(max < 0.006)
  table.dispose()
})

test('遠景は水面鏡と追走カメラで同じ濃度になり、切り替え中に帰還しても元の描画に戻る', () => {
  const area = new Group(),
    next = new Group(),
    geo = new BoxGeometry(),
    mat = new MeshLambertMaterial()
  const a = new Mesh(geo, mat),
    b = new Mesh(geo, mat)
  area.add(a)
  next.add(b)
  a.layers.enable(3)
  a.renderOrder = 12
  const arrival = new Approach()
  const ready = new Set()
  arrival.prepare(area, (packet) =>
    packet.traverse((child) => {
      if (child instanceof Mesh) ready.add(child.material)
    }),
  )
  assert.equal(ready.size, 2)
  arrival.update(area, definition(distantLimit))
  assert.equal(a.material, mat)
  const coverage = definition(distantLimit - 80.5)
  close(coverage, 0.5)
  arrival.update(area, coverage)
  assert.equal(a.children.length, 1)
  const mask = a.children[0]
  assert(mask instanceof Mesh && ready.has(mask.material))
  assert.equal(mask.geometry, geo)
  assert.equal(mask.material.colorWrite, false)
  assert(mask.layers.isEnabled(0) && !mask.layers.isEnabled(3))
  assert(ready.has(a.material))
  close(a.material.blendAlpha, 0.5)
  assert.equal(b.material, mat)
  assert.equal(mat.transparent, false)
  arrival.update(next, 0.3)
  assert.equal(a.material, mat)
  assert.equal(a.children.length, 0)
  assert.equal(a.renderOrder, 12)
  arrival.reset()
  assert.equal(b.material, mat)
  assert.equal(b.children.length, 0)
  close(definition(210), 1)
  geo.dispose()
  mat.dispose()
})

test('橋と東京タワーの距離を保ち、出現から通過まで遠景をクリップしない', () => {
  const middle = new Vector3(RAINBOW.axis - 0.5 * RAINBOW.span, 0, 0).applyAxisAngle(
    new Vector3(0, 1, 0),
    RAINBOW.yaw,
  )
  middle.z -= RAINBOW.at
  const foot = new Vector3(shibaX, 0, shibaZ)
  close(foot.distanceTo(middle), SHIBA.range)
  const r = new Race(initialLevels()),
    rig = new ChaseCam()
  rig.resize(390, 844)
  for (const offset of [-447, -160, 0, 60, 255, 412]) {
    r.place = locate(startOf('rainbow') + offset)
    rig.chase(r, 1 / 60, 0)
    rig.camera.updateMatrixWorld()
    for (const h of [0, SHIBA.main, SHIBA.top, SHIBA.height]) {
      const p = new Vector3(shibaX, h + 15, shibaZ + offset).project(rig.camera)
      assert(p.z < 1 && p.z > 0 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1)
    }
  }
  rig.reset()
  assert.equal(rig.camera.far, 2800)
})
test('屋形船の3つの型で提灯と障子の光源が船体から独立し、板や屋根は発光しない', () => {
  for (let i = 0; i < 3; i++) {
    const g = houseboat(i)
    const { position, cabinLight } = g.attributes
    assert.equal(position.count, cabinLight.count)
    const kinds = new Set()
    for (let j = 0; j < position.count; j++) {
      const kind = cabinLight.getX(j),
        y = position.getY(j)
      kinds.add(kind)
      if (kind === 1) assert(y > 1.4 && y < 2.6)
      if (kind === 2) assert(y > 2.2 && y < 2.7)
      if (y > 2.7 || y < 1.4) assert.equal(kind, 0)
    }
    assert.deepEqual([...kinds].sort(), [0, 1, 2])
    g.dispose()
  }
})

test('水面は溶岩の川の終わりで途切れ、多摩川に戻る霧の中で再び始まる', () => {
  const start = (id: string) => {
    const i = STAGES.findIndex((s) => s.id === id)
    return STAGES.slice(0, i).reduce((sum, s) => sum + s.length, 0)
  }
  const space = start('galaxy')
  for (const lap of [0, LAP_LENGTH, 3 * LAP_LENGTH]) {
    assert.equal(afloat(lap), 1)
    assert.equal(afloat(lap + space - 6), 1)
    for (let at = space + 1; at < LAP_LENGTH - 95; at += 7) assert.equal(afloat(lap + at), 0)
    assert.equal(afloat(lap + LAP_LENGTH - 80), 1)
    // Looking ahead from either side gives the same rims.
    assert.equal(afloat(lap + space - 60, 80), 0)
    assert.equal(afloat(lap + LAP_LENGTH - 160, 100), 1)
  }
  // The rim comes into view inside the fog bank that hides the venue.
  assert.equal(locate(LAP_LENGTH - 92).stage.id, 'edge')
})

test('宇宙では波も揺れもなく、水面のある水域では残る', () => {
  const field = new WakeField()
  const heights = (flow: number, z = 0) => {
    field.prepare(locate(flow), 3.7, flow, null, false)
    return [-4, -1.3, 0, 2.2, 5].map((x) => field.height(x, z))
  }
  const space = STAGES.slice(0, 16).reduce((sum, s) => sum + s.length, 0)
  assert(heights(space + 300).every((h) => h === 0))
  assert(heights(space - 50, -90).every((h) => h === 0))
  assert(heights(space - 50).some((h) => h !== 0))
})

test('地球は消える前に足元へ過ぎ去り、土星には遠くから近づく', () => {
  const at = (id: StageId, offset: number) => {
    voyage(locate(startOf(id) + offset))
    return [station.earth.value.clone(), station.saturn.value.clone()]
  }
  const { length } = STAGES.find((s) => s.id === 'galaxy')!
  const [earth] = at('galaxy', 200)
  close(earth.w, EARTH.radius / (EARTH.radius + EARTH.altitude))
  // Below the lower edge of the lens by the time its image starts to fade.
  const [passed] = at('galaxy', length - 55)
  assert(passed.y + passed.w < -0.55 && passed.z > 0)
  const [, far] = at('galaxy', length - 40)
  const saturn = lengthOf('saturn')
  const [, entry] = at('saturn', saturn * 0.42)
  assert(far.w < entry.w * 0.4)
  // Over the A ring first, over the B ring at the end.
  assert(entry.w > SATURN.radius / SATURN.outer)
  const [, near] = at('saturn', saturn * 0.9)
  assert(near.w > entry.w && near.w < SATURN.radius / SATURN.inner)
  // The route never leads through a planet.
  for (const id of ['galaxy', 'saturn'] as const)
    for (let s = 0; s < lengthOf(id); s += 10) for (const planet of at(id, s)) assert(planet.w < 0.7)
  at('galaxy', 200)
})

test('岩は航路の外だけにあり、欠けた岩の形は毎回同じになる', () => {
  const a = asteroid(3, 6),
    b = asteroid(3, 6)
  assert.deepEqual(a.getAttribute('position').array, b.getAttribute('position').array)
  assert([...a.getAttribute('normal').array].every(Number.isFinite))
  const rocks = new AsteroidField()
  const camera = new PerspectiveCamera()
  camera.position.set(0, 2.5, 6)
  const sea = new WakeField()
  const levels = initialLevels()
  let seen = 0
  for (let ahead = 60; ahead < 1700; ahead += 90) {
    const run = new Race(levels, 3, startOf('galaxy') + ahead)
    sea.prepare(run.place, 0, run.flow, run, false)
    rocks.update(run, camera, 844, false, sea)
    for (const mesh of rocks.meshes)
      for (let i = 0; i < mesh.count; i++) {
        const [size, , , , , , , , , , , , x, y] = Array.from(
          { length: 14 },
          (_, k) => mesh.instanceMatrix.array[i * 16 + k],
        )
        const radius = Math.hypot(
          size,
          mesh.instanceMatrix.array[i * 16 + 1],
          mesh.instanceMatrix.array[i * 16 + 2],
        )
        assert(Math.abs(x) > 26 || y + radius < -1)
        seen++
      }
  }
  assert(seen > 100)
  // Nothing of it exists on earth.
  const run = new Race(levels, 3, 100)
  sea.prepare(run.place, 0, run.flow, run, false)
  rocks.update(run, camera, 844, false, sea)
  assert.equal(rocks.root.visible, false)
})

test('塵は宇宙だけに流れる', () => {
  const dust = new Stardust()
  const camera = new PerspectiveCamera()
  const sea = new WakeField()
  const visible = (flow: number) => {
    const run = new Race(initialLevels(), 3, flow)
    sea.prepare(run.place, 0, run.flow, run, false)
    dust.update(run, camera, 390, 844, false, false, sea, new Color(1, 1, 1), new Vector3(0, 1, 0))
    return dust.root.visible
  }
  assert.equal(visible(100), false)
  assert.equal(visible(startOf('saturn') + 100), true)
})

test('長い宇宙の区間は、進むにつれて天体と岩の密度が変わり続ける', () => {
  const across = <T>(id: StageId, read: () => T) =>
    [0.02, 0.5, 0.98].map((t) => {
      voyage(locate(startOf(id) + t * lengthOf(id)))
      return read()
    })
  const holes = across('hole', () => station.closeness.value)
  assert(holes[0] < holes[1] && holes[1] < holes[2])
  const home = across('edge', () => station.homeward.value.length())
  assert(home[0] < home[1] && home[1] < home[2])
  // The earth turns from day to night, and the light stays a unit vector.
  const galaxy = startOf('galaxy'),
    length = lengthOf('galaxy')
  close(nightfall(locate(galaxy + 0.1 * length)), 0)
  assert(nightfall(locate(galaxy + 0.7 * length)) > 0.9)
  assert.equal(nightfall(locate(100)), 0)
  for (const light of across('galaxy', () => station.daybreak.value.clone())) close(light.length(), 1)
  for (const id of ['galaxy', 'saturn', 'hole', 'edge'] as const) {
    const densities = Array.from({ length: 200 }, (_, i) => drift(startOf(id) + (i / 200) * lengthOf(id)))
    for (const { density, size } of densities) assert(density >= 0 && density <= 1 && size > 0)
    const share = densities.map((d) => d.density)
    assert(Math.max(...share) > 2 * Math.min(...share))
  }
})
