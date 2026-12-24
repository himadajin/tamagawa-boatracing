// GPU resource regression test. Force the full-size responses to arrive
// after a second settings change, without requiring a slow external server.
import { strict as assert } from 'node:assert'
import { openGame, apple } from './test-server.mjs'
import { mkdir, writeFile } from 'node:fs/promises'

const { browser, url, close } = await openGame()
let unblock
const gate = new Promise((resolve) => {
  unblock = resolve
})
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  let held = 0
  await page.route(/\/(stratus|earth)\.webp$/, async (route) => {
    held++
    await gate
    await route.continue()
  })
  await page.goto(url.toString())
  await page.waitForFunction(() => window.tamagawa && !document.querySelector('#loading'))
  await page.evaluate(async () => {
    const { STAGES, locate } = await import('/src/game/stages.ts')
    const { Race } = await import('/src/game/race.ts')
    const { entity } = await import('/src/game/course.ts')
    const g = window.tamagawa
    g.screen = 'review'
    g.redraw = false
    const race = new Race(g.save.levels, 7384)
    race.flow = STAGES.slice(0, 16).reduce((v, s) => v + s.length, 0) + 167
    race.place = locate(race.flow)
    race.events.length = 0
    race.course.entities.length = 0
    const view = g.view,
      world = view.world,
      u = world.uniforms
    // Two boats sharing the same close-range geometry must still carry
    // their own lane markings. No pass should count either vessel twice.
    window.checkFleet = (preset) => {
      race.course.entities = [entity('racer', -1.81, 2, 1, 2), entity('racer', 1.81, 2, 2, 3)]
      g.save.settings.quality = preset
      g.applySettings(true)
      g.redraw = false
      view.draw(0.016, race, false, false)
      const boats = view.traffic.root.children.filter((b) => b.visible && b.count)
      const instances = (mask) => boats.reduce((n, b) => n + (b.layers.mask & mask ? b.count : 0), 0)
      const rig = view.traffic.close.mesh
      const labels = Array.from({ length: rig.count }, (_, i) => rig.geometry.attributes.crew.getW(i))
      race.course.entities = []
      return {
        labels,
        main: instances(view.view.camera.layers.mask),
        reflection: instances(world.cam.layers.mask),
        through: instances(1 << 4),
        gl: view.renderer.getContext().getError(),
      }
    }
    // Drive the scaler with wall-clock frames while deliberately simulating
    // a slow-motion impact. Skip identical draws between budget decisions.
    window.checkAdaptive = async () => {
      const read = () => ({
        ratio: view.diagnostics().scale,
        mirror: Math.max(world.mirror.width, world.mirror.height),
        low: view.low,
        vertices: world.sea.geometry.drawRange.count,
        shadow: world.sun.shadow.map?.width,
        gl: view.renderer.getContext().getError(),
      })
      const before = read()
      const drawWindow = (dt) => {
        const count = Math.ceil(2.41 / dt)
        for (let frame = 1; frame < count; frame++) view.budget.sample(dt)
        view.draw(0.065 * dt, race, false, true, dt)
      }
      for (let i = 0; i < 4; i++) drawWindow(1 / 25)
      await view.settleQuality()
      const loaded = read()
      for (let i = 0; i < 28; i++) drawWindow(1 / 60)
      await view.settleQuality()
      return { before, loaded, recovered: read() }
    }
    window.inspectQuality = async (preset, wait = true, home = false) => {
      g.save.settings.quality = preset
      g.applySettings(true)
      g.redraw = false
      const draw = () => view.draw(0.016, home ? null : race, false, false)
      draw()
      if (!wait) {
        window.inFlight = view.settleQuality()
        return
      }
      await view.settleQuality()
      draw()
      const width = (slot) => slot.value?.image?.width ?? 0
      return {
        preset,
        sky: width(u.clouds),
        maps: [width(u.earthMap), width(u.nightMap), width(u.cloudCover)],
        geodata: u.geodata.value,
        stars: width(u.stellarMap),
        bins: u.measured.value ? width(u.opacityMap) : 0,
        shadow: world.sun.shadow.map?.width,
        multisample: world.hdr.samples,
        memory: { ...view.renderer.info.memory },
        mirror: Math.max(world.mirror.width, world.mirror.height),
        texturesAvailable: view.renderer.capabilities.maxTextureSize,
        errors: view.renderer.getContext().getError(),
      }
    }
  })
  const inspect = (q, home = false) => page.evaluate(([q, h]) => window.inspectQuality(q, true, h), [q, home])
  const first = await inspect('medium')
  const highSky = first.texturesAvailable >= 6144 ? 6144 : 2688
  const compact = [1536, 1024, 1024]
  assert.deepEqual(first.maps, compact)
  const requests = []
  if (first.texturesAvailable >= 6144) requests.push(page.waitForRequest(/\/stratus\.webp$/))
  if (first.texturesAvailable >= 3072) requests.push(page.waitForRequest(/\/earth\.webp$/))
  await page.evaluate(() => window.inspectQuality('high', false))
  await Promise.all(requests)
  const switched = await inspect('low')
  unblock()
  await page.evaluate(() => window.inFlight)
  const late = await inspect('low')
  const high = await inspect('high')
  const auto = await inspect('auto')
  const adaptive = await page.evaluate(() => window.checkAdaptive())
  console.table(adaptive)
  assert.deepEqual(adaptive.before, adaptive.recovered)
  assert.equal(adaptive.loaded.ratio, 1.8 * 0.52)
  assert.equal(adaptive.loaded.mirror, 448)
  assert.equal(adaptive.loaded.low, true)
  assert.equal(adaptive.loaded.shadow, 384)
  assert.equal(adaptive.loaded.gl, 0)
  assert.equal(adaptive.loaded.vertices * 4, adaptive.before.vertices)
  const low = await inspect('low')
  const home = await inspect('low', true)
  const rows = [first, switched, late, high, auto, low, home]
  console.table(
    rows.map(({ preset, sky, maps, geodata, shadow, multisample, memory, mirror }) => ({
      preset,
      sky,
      maps: maps.join('/'),
      geodata,
      shadow,
      multisample,
      textures: memory.textures,
      mirror,
    })),
  )
  assert(held >= requests.length)
  for (const row of rows) {
    assert.equal(row.errors, 0)
    const high = row.preset === 'high',
      light = row.preset === 'low'
    assert.equal(row.shadow, high ? 1536 : light ? 384 : 1024)
    assert.equal(row.mirror, high ? 1280 : light ? 448 : 832)
    assert.equal(row.sky, high ? highSky : 2688)
    assert.equal(row.bins, 2048)
    assert.equal(row.stars, row === home ? 0 : light ? 512 : 1024)
    assert.equal(row.geodata, row === home ? 0 : 1)
    assert.deepEqual(
      row.maps,
      row === home ? [0, 0, 0] : high && first.texturesAvailable >= 3072 ? [3072, 2048, 2048] : compact,
    )
    if (!high) assert.equal(row.multisample, 0)
  }
  assert(low.memory.textures < high.memory.textures)
  for (const preset of ['high', 'medium', 'low', 'auto']) {
    const field = await page.evaluate((p) => window.checkFleet(p), preset)
    assert.deepEqual(field, {
      labels: preset === 'low' ? [] : [2, 3],
      main: 2,
      reflection: 2,
      through: 2,
      gl: 0,
    })
  }
  assert.deepEqual(errors, [])
  await mkdir('output/performance', { recursive: true })
  await writeFile(
    'output/performance/quality-' + (apple ? 'webkit' : 'chrome') + '.json',
    JSON.stringify(rows, null, 2),
  )
} finally {
  unblock()
  await close()
}
