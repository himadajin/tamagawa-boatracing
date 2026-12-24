// Run a real-time, drag-only race, including the results tally and a reload.
// PW_BROWSER=chromium uses a locally installed Playwright browser instead of Chrome.
import { openGame, apple } from './test-server.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

const out = 'output/playwright'
const level = Number(process.argv[2] ?? 1)
const mode = process.argv[3] ?? 'casual'
const returnAfter = Number(process.argv[4] ?? 300)
if (!Number.isFinite(returnAfter) || returnAfter <= 0) throw Error('出走時間は正の秒数で指定してください')
await mkdir(out, { recursive: true })
if (apple) throw Error('テスト用のタッチ入力には Chrome または Chromium を使用してください')
const { browser, url, close } = await openGame()
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  const errors = []
  page.on('crash', () => console.error('Page crashed'))
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) console.log('Page loaded', new URL(frame.url()).pathname)
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  await page.locator('#loading').waitFor({ state: 'detached' })
  if (level !== 1) {
    // Only the optional stress scenario changes the initial save, in a disposable context.
    await page.evaluate((level) => {
      const game = window.tamagawa
      const save = game.save
      save.levels = { motor: level, hull: level, rudder: level, charm: level }
      game.store.put(save)
    }, level)
    await page.reload({ waitUntil: 'networkidle' })
  }
  await page.waitForTimeout(500)
  await page.evaluate(async () => {
    const { aim } = await import('/scripts/balance.ts')
    window.aim = aim
    window.frameTimes = []
    window.waterways = []
    function frame(now) {
      if (window.tamagawa.screen === 'race') {
        window.frameTimes.push(now)
        const p = window.tamagawa.run.place
        window.waterways.push(p.lap + '-' + p.stage.id)
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await page.getByRole('button', { name: '出走する' }).click()
  const client = await page.context().newCDPSession(page)
  await client.send('Performance.enable')
  const touch = (type, x) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: 590, id: 7 }],
    })
  await touch('touchStart', 195)
  let checkpoint = 0,
    prevArea = -1,
    fever = false,
    returned = false,
    captured = false
  const snapshots = []
  const start = Date.now()
  const shot = async (label) =>
    page.screenshot({ path: out + '/drive-' + level + '-' + label + '.png', scale: 'css' })
  for (;;) {
    const info = await page.evaluate((mode) => {
      const g = window.tamagawa,
        r = g.run
      const frames = window.frameTimes
      const deltas = frames
        .slice(-180)
        .map((n, i, arr) => (i ? n - arr[i - 1] : 0))
        .sort((a, b) => a - b)
      const fps = ((frames.length - 1) * 1000) / (frames.at(-1) - frames[0])
      return {
        end: g.screen === 'result',
        input: window.aim(r, mode),
        seconds: +r.elapsed.toFixed(1),
        area: r.place.index,
        stage: r.place.stage.id,
        lap: r.place.lap,
        fever: !!r.fever,
        flips: r.flips,
        coins: r.coins,
        fuel: Math.round(r.fuel),
        cash: r.cash.toString(),
        fps: +fps.toFixed(1),
        p95: Math.round(deltas[Math.floor(deltas.length * 0.95)]),
        ...g.view.diagnostics(),
      }
    }, mode)
    if (info.end) {
      if (!returned) await touch('touchEnd')
      await page.locator('.prize').tap()
      await page
        .locator('.result')
        .evaluate(async (el) => Promise.all(el.getAnimations().map((a) => a.finished)))
      await shot('finished')
      console.log('Finished', info)
      const timing = await page.evaluate(() => {
        const frames = window.frameTimes,
          areas = window.waterways
        const intervals = frames.slice(1).map((v, i) => v - frames[i])
        function summarize(times) {
          const sorted = times.slice().sort((a, b) => a - b)
          const ms = times.reduce((sum, n) => sum + n, 0)
          const percent = (v) => +(sorted[Math.floor(v * (sorted.length - 1))] ?? 0).toFixed(2)
          return {
            frames: times.length,
            duration: +(ms / 1000).toFixed(2),
            fps: ms ? +((times.length * 1000) / ms).toFixed(2) : 0,
            p95: percent(0.95),
            p99: percent(0.99),
            worst: percent(1),
            over50: times.filter((x) => x > 50).length,
          }
        }
        const stages = [...new Set(areas)].map((waterway) => ({
          waterway,
          ...summarize(intervals.filter((_, i) => areas[i] === waterway)),
        }))
        return { overall: summarize(intervals), stages }
      })
      const report = {
        version: browser.version(),
        viewport: page.viewportSize(),
        pixelRatio: 2,
        level,
        mode,
        returnAfter,
        reason: await page.evaluate(() => window.tamagawa.run.end ?? 'return'),
        quality: await page.evaluate(() => window.tamagawa.save.settings.quality),
        result: info,
        snapshots,
        ...timing,
      }
      await mkdir('output/performance', { recursive: true })
      await writeFile(
        'output/performance/drive-' + level + '-' + mode + '.json',
        JSON.stringify(report, null, 2) + '\n',
      )
      console.log(timing.overall)
      console.table(timing.stages)
      const before = await page.evaluate(() => window.tamagawa.save)
      assert.equal(before.cash, info.cash)
      assert.equal(before.runs, 1)
      assert.equal(before.laps, info.lap)
      await page.reload({ waitUntil: 'networkidle' })
      assert.deepEqual(await page.evaluate(() => window.tamagawa.save), before)
      assert.deepEqual(errors, [])
      break
    }
    if (!returned && info.seconds >= returnAfter) {
      await touch('touchEnd')
      await page.getByRole('button', { name: '一時停止' }).tap()
      await page.getByRole('button', { name: '賞金を受け取って帰還' }).tap()
      returned = true
      continue
    }
    await touch('touchMove', 195 + info.input * 390 * 0.202)
    if (info.seconds > checkpoint || info.area !== prevArea) {
      const { metrics } = await client.send('Performance.getMetrics')
      const get = (name) => metrics.find((m) => m.name === name)?.value ?? 0
      const sample = { ...info, heapMiB: Math.round(get('JSHeapUsedSize') / 1048576), nodes: get('Nodes') }
      snapshots.push(sample)
      console.log(JSON.stringify(sample))
      if (info.area !== prevArea && prevArea !== -1) await shot(info.lap + '-' + info.stage)
      prevArea = info.area
      checkpoint = info.seconds + 10
    }
    if (info.fever && !fever) {
      await shot('fever')
      fever = true
    }
    if (info.seconds > 7 && !captured) {
      await shot('race')
      captured = true
    }
    assert(Date.now() - start < (returnAfter * 1.7 + 60) * 1000, 'Timed out before the boat returned')
    await page.waitForTimeout(mode === 'casual' ? 417 : mode === 'expert' ? 64 : 155)
  }
} finally {
  await close()
}
