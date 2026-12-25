import { openGame, apple } from './test-server.mjs'
import { checkTelemetry } from './telemetry.mjs'
import { mkdir, readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

const out = 'output/playwright'
await mkdir(out, { recursive: true })
const { browser, url, close } = await openGame()
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    acceptDownloads: true,
  })
  page.setDefaultTimeout(10000)
  const warnings = []
  page.on('pageerror', (e) => warnings.push(e.stack))
  page.on('console', (m) => {
    if (m.type() === 'error') warnings.push(m.text())
  })
  const shot = async (name) =>
    page.screenshot({
      path: out + '/' + (apple ? 'webkit-' : '') + name + '.png',
      scale: 'css',
      animations: 'disabled',
    })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('tamagawa.boatracing.prototype')))
  const size = async (width, height) => {
    await page.setViewportSize({ width, height })
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    const bounds = await page.evaluate(() =>
      Array.from(document.querySelectorAll('button,h1,.wallet,.part-info,.brand,.readout'))
        .filter((e) => {
          const b = e.getBoundingClientRect()
          return b.width > 0 && (b.left < -9 || b.right > innerWidth + 9 || e.scrollWidth > e.clientWidth + 9)
        })
        .map((e) => [
          e.className,
          e.textContent.trim(),
          e.getBoundingClientRect().toJSON(),
          e.scrollWidth,
          e.clientWidth,
        ]),
    )
    assert.deepEqual(
      bounds,
      [],
      'Horizontal overflow ' + width + '×' + height + ' ' + JSON.stringify(bounds).slice(0, 450),
    )
  }
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  await page.locator('#loading').waitFor({ state: 'detached' })
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.evaluate(() => !!window.tamagawa.sound.bgm), false, 'Audio played before input')
  // The up key opens the throttle. Pausing releases it, so press it again after every resume.
  const gas = () => page.keyboard.down('ArrowUp')
  const dims = [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [768, 1024],
    [820, 820],
    [1024, 768],
    [844, 390],
    [1366, 768],
    [1920, 900],
  ]
  const compact = process.env.QUICK
  for (const [w, h] of compact ? [[390, 844]] : dims) {
    await size(w, h)
    await shot('start-' + w)
  }
  await size(390, 844)
  await button('設定').tap()
  await button('BGMの再生').tap()
  await button('効果音の再生').tap()
  for (const q of ['medium', 'high', 'low']) {
    await page.locator('#quality').selectOption(q)
    assert.equal((await saved()).settings.quality, q)
    await page.evaluate(() => window.tamagawa.view.settleQuality())
    const dpr = await page.evaluate(() => window.tamagawa.view.diagnostics().scale)
    assert.equal(dpr, q === 'medium' ? 1.5 : q === 'high' ? 2 : 1)
  }
  await page.locator('#sensitivity').fill('120')
  await shot('settings')
  await page.locator('[data-action="back"].launch').tap()
  assert.equal((await saved()).settings.muteMusic, true)
  assert.equal((await saved()).settings.muteEffects, true)
  assert.equal((await saved()).settings.sensitivity, 1.2)
  await page.reload({ waitUntil: 'networkidle' })
  await button('設定').tap()
  assert.equal(await button('BGMの再生').getAttribute('aria-pressed'), 'false')
  await button('BGMの再生').tap()
  await button('効果音の再生').tap()
  await page.locator('#quality').selectOption('auto')
  await page.locator('[data-action="back"].launch').tap()
  await button('出走する').tap()
  await gas()
  await page.waitForFunction(() => window.tamagawa.run.elapsed > 0.65)
  await shot('mobile-launch')
  if (!apple) {
    const client = await page.context().newCDPSession(page)
    if (!compact) {
      // Portrait address bar + sensor housing, then a landscape device with a side cutout.
      const insets = (value) => client.send('Emulation.setSafeAreaInsetsOverride', { insets: value })
      await insets({ top: 50, bottom: 34 })
      await size(375, 665)
      const separation = await page.evaluate(() => {
        const rect = (s) => document.querySelector(s).getBoundingClientRect()
        return rect('#news').top - rect('.road').bottom
      })
      assert(separation > 2, 'Opening announcement overlaps the course name')
      await shot('opening-insets')
      await insets({ top: 0, bottom: 21, left: 47, right: 47 })
      await size(844, 390)
      const panel = await page.locator('.gauges').boundingBox()
      assert(panel.x >= 47 && panel.x + panel.width <= 844 - 47)
      await shot('landscape-insets')
      await insets({})
      await size(390, 844)
    }
    const touch = (type, x) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y: 414, id: 7 }],
      })
    await touch('touchStart', 144)
    await touch('touchMove', 238)
    await page.waitForFunction(() => window.tamagawa.run.boat.x > 1.3)
    await touch('touchEnd')
  } else {
    await page.mouse.move(118, 408)
    await page.mouse.down()
    await page.mouse.move(257, 408)
    await page.waitForFunction(() => window.tamagawa.run.boat.x > 1.2)
    await page.mouse.up()
  }
  await page.waitForFunction(() => Math.abs(window.tamagawa.run.boat.vx) < 0.5)
  await page.keyboard.down('KeyA')
  await page.waitForFunction(() => window.tamagawa.run.boat.vx < -3)
  await page.keyboard.up('KeyA')
  await page.waitForFunction(
    () =>
      Object.keys(window.tamagawa.sound.buffers).length === 4 &&
      window.tamagawa.sound.context.state === 'running',
  )
  const elapsed = await page.evaluate(() => window.tamagawa.run.elapsed)
  await button('一時停止').tap()
  await button('設定').tap()
  await button('レース実況').tap()
  await page.locator('[data-action="back"].launch').tap()
  await button('再開する').tap()
  await gas()
  await page.waitForFunction((x) => window.tamagawa.run.elapsed > x + 1.2, elapsed)
  await page.waitForFunction(() => window.tamagawa.run.elapsed > 6.5)
  await shot('mobile-race')
  await page.keyboard.press('Escape')
  await shot('pause')
  const before = await saved()
  await button('賞金を受け取って帰還').tap()
  await page.locator('.prize').tap()
  const settled = await saved()
  assert.equal(settled.cash, before.cash)
  assert.equal(settled.runs, 1)
  assert(Number(settled.cash) >= 300)
  await shot('result')
  assert.match(await page.locator('.run-time b').innerText(), /^\d{2}:\d{2}\.\d$/)
  const finishFraming = async () => {
    const subject = await page.evaluate(() => {
      const view = window.tamagawa.view
      const { x, y } = view.project(window.tamagawa.run.boat.x, 0.725, 0)
      const board = document.querySelector('.result')
      return { x: x * innerWidth, y: y * innerHeight, w: board.offsetLeft, h: board.offsetTop }
    })
    assert(
      subject.x > 0 && subject.y > 0 && (subject.x < subject.w || subject.y < subject.h),
      'Hidden boat ' + JSON.stringify(subject),
    )
  }
  await finishFraming()
  if (!compact) {
    await size(320, 568)
    await shot('result-small')
    await finishFraming()
    for (const [w, h] of [
      [375, 667],
      [768, 1024],
      [1366, 768],
    ]) {
      await size(w, h)
      await shot('result-' + w)
      await finishFraming()
    }
    await size(844, 390)
    await shot('result-wide')
    await size(390, 844)
  }
  await button('ガレージ').tap()
  await shot('garage-low')
  await button('タイトルに戻る').tap()
  await button('設定').tap()
  const download = page.waitForEvent('download')
  await button('書き出す').click()
  const data = await readFile(await (await download).path(), 'utf8')
  const exported = JSON.parse(data)
  assert.deepEqual(exported, settled)
  await button('データを初期化する').tap()
  await button('キャンセル').tap()
  assert.deepEqual(await saved(), settled)
  await button('データを初期化する').tap()
  await button('初期化する').tap()
  assert.equal((await saved()).cash, '0')
  await button('設定').tap()
  const importFile = async (str) =>
    page
      .locator('#upload')
      .setInputFiles({ name: 'run.json', mimeType: 'application/json', buffer: Buffer.from(str) })
  await importFile('{"version":77}')
  await page.locator('.toast').waitFor()
  assert.equal((await saved()).cash, '0')
  const mock = {
    ...exported,
    cash: '1e31',
    bestArea: 12,
    levels: { motor: 45, hull: 55, rudder: 62, tank: 50 },
  }
  await importFile(JSON.stringify(mock))
  await button('上書きする').tap()
  await button('ガレージ').tap()
  await button('×10').tap()
  const fitted = await saved()
  await button('艇を拡大').tap()
  for (const name of ['艇全体', '船外機', '選手']) {
    await button(name).tap()
    assert.equal(await button(name).getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('.inspect-modes [aria-pressed=true]').count(), 1)
    await page.waitForTimeout(180)
    await shot('inspection-' + (await button(name).getAttribute('data-focus')))
  }
  const rotation = () => page.evaluate(() => window.tamagawa.view.garageYaw)
  const start = await rotation()
  await page.mouse.move(87, 300)
  await page.mouse.down()
  await page.mouse.move(213, 315, { steps: 4 })
  await page.mouse.up()
  assert((await rotation()) > start + 1, 'Drag did not rotate the boat')
  const turn = await rotation()
  await page.keyboard.press('ArrowLeft')
  assert((await rotation()) < turn, 'Keyboard inspection rotation did not respond')
  if (!compact) {
    await size(320, 568)
    await shot('inspection-320')
    await size(844, 390)
    await shot('inspection-wide')
    await size(390, 844)
  }
  await page.keyboard.press('Escape')
  assert.equal(await button('×10').getAttribute('aria-pressed'), 'true')
  assert.deepEqual(await saved(), fitted, 'Inspection changed the player inventory')

  // Equipment: only one piece at a time, and it survives a reload with the save.
  await page.locator('[data-action="gear"]').tap()
  assert.equal(await page.locator('[data-gear]:not(:disabled)').count(), 3)
  assert.equal(await page.locator('[data-gear="turbo"]').isDisabled(), true)
  await page.locator('[data-gear="horn"]').tap()
  await page.locator('[data-gear="ram"]').tap()
  assert.equal((await saved()).gear, 'ram')
  assert.equal(await page.locator('[data-gear][aria-pressed="true"]').count(), 1)
  await shot('gear')
  await page.keyboard.press('Escape')
  await page.locator('[data-buy="motor"]').tap()
  assert.equal((await saved()).levels.motor, 55)
  await button('最大').tap()
  for (const [w, h] of compact ? [[390, 844]] : dims) {
    await size(w, h)
    await shot('garage-' + w)
  }
  await size(390, 844)
  await page.locator('[data-buy="hull"]').tap()
  assert((await saved()).levels.hull > 55)
  await button('出走する').tap()
  await gas()
  await page.waitForFunction(() => window.tamagawa.run.elapsed > 2)
  const metrics = await page.evaluate(async () => {
    const frames = []
    const start = performance.now()
    let last = start
    while (last - start < 2750) {
      const now = await new Promise((resolve) => requestAnimationFrame(resolve))
      frames.push(now - last)
      last = now
    }
    frames.sort((a, b) => a - b)
    return {
      fps: ((frames.length * 1000) / (last - start)).toFixed(1),
      p95: Math.round(frames[Math.floor(frames.length * 0.95)]),
      ...window.tamagawa.view.diagnostics(),
    }
  })
  console.log('High-level run', metrics)
  await shot('mobile-upgraded')
  await page.waitForFunction(() => window.tamagawa.run.chain > 2, null, { timeout: 42000 })
  await page.waitForTimeout(380)
  await shot('chain')
  await button('一時停止').tap()
  const checkpoint = await saved()
  await page.reload({ waitUntil: 'networkidle' })
  const restored = await saved()
  assert.equal(restored.runs, 2)
  assert.equal(restored.cash, checkpoint.cash)
  await button('戦績').tap()
  await shot('records')
  await page.locator('.rank summary').tap()
  assert.equal(await page.locator('.rank li').count(), 7)
  assert.equal(
    await page.locator('.rank .earned b').last().textContent(),
    await page.locator('.rank strong').textContent(),
  )
  await shot('titles')
  await page.locator('.rank summary').tap()
  assert.equal(await page.locator('.rank[open]').count(), 0)
  if (!apple) {
    await size(320, 568)
    const client = await page.context().newCDPSession(page)
    for (let k = 0; k < 12; k++) {
      await client.send('Input.dispatchTouchEvent', {
        type: k === 0 ? 'touchStart' : 'touchMove',
        touchPoints: [{ x: 120, y: 433 - k * 26, id: 3 }],
      })
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForFunction(() => document.querySelector('.records').scrollTop > 45)
    await size(390, 844)
  }
  await page.locator('.records .launch').tap()
  await button('戦績').tap()
  await button('閉じる').tap()
  await button('出走する').tap()
  await gas()
  await page.waitForFunction(() => window.tamagawa.run.elapsed > 0.15)
  // Simulate a page leaving the foreground. Keep the real renderer, storage and event handlers.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await button('再開する').waitFor()
  const time = await page.evaluate(() => window.tamagawa.run.elapsed)
  const pauseCredit = await saved()
  assert.equal(pauseCredit.runs, 3)
  await page.waitForTimeout(160)
  assert.equal(await page.evaluate(() => window.tamagawa.run.elapsed), time)
  await button('再開する').tap()
  await gas()
  await page.waitForFunction((t) => window.tamagawa.run.elapsed > t + 0.25, time)

  // Request an actual GPU context loss, then restore it if this browser supports the extension.
  const canLose = await page.evaluate(() => {
    const gl = document.querySelector('#sea').getContext('webgl2')
    const ext = gl.getExtension('WEBGL_lose_context')
    if (!ext) return false
    window.restoreDrawing = () => ext.restoreContext()
    ext.loseContext()
    return true
  })
  if (canLose) {
    await button('再開する').waitFor()
    assert.equal((await saved()).runs, pauseCredit.runs)
    await page.evaluate(() => window.restoreDrawing())
    await page.waitForFunction(() => !document.querySelector('#sea').getContext('webgl2').isContextLost())
    await button('再開する').tap()
    await gas()
    await page.waitForFunction((t) => window.tamagawa.run.elapsed > t + 0.9, time)
    assert(await page.evaluate(() => window.tamagawa.view.diagnostics().triangles > 5000))
    await shot('recovered')
  }
  await page.evaluate(() => {
    // The engine stops, then the boat coasts to a halt before the result.
    window.tamagawa.run.course.entities.length = 0
    window.tamagawa.run.fuel = 0.001
    window.tamagawa.run.boat.throttle = 0.2
  })
  await page.locator('.result').waitFor()
  assert.equal(await page.locator('.reason').innerText(), '燃料切れ')
  assert.equal((await saved()).runs, pauseCredit.runs)
  if (!compact) {
    // Stress the mixed-width Japanese units and the scientific notation fallback.
    for (const l of [500, 1234, 1900, 82315, 27011842]) {
      await page.evaluate((level) => {
        const game = window.tamagawa
        game.save.levels = { motor: level, hull: level, rudder: level, tank: level }
        game.save.cash = level === 500 ? '9.354e69' : level === 1234 ? '4.5678e56' : '9.999e6157926'
        game.show('garage')
        game.view.rebuild(game.save.levels)
      }, l)
      for (const [w, h] of [
        [320, 568],
        [390, 844],
        [844, 390],
      ]) {
        await size(w, h)
        if (w !== 844) await shot('large-' + l + '-' + w)
      }
    }
  }
  if (!compact) await checkTelemetry(page, size, shot)
  console.log('Graphics context recovery', canLose ? 'passed' : 'extension unavailable')
  assert.deepEqual(warnings, [])
  console.log(
    'Passed: mobile UI, steering, audio decode, settings, garage, rewards, persisted state, both endings, no browser errors',
  )
} finally {
  await close()
}
