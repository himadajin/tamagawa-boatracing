// Profile a lap of the real renderer and DOM, with a reproducible racing line.
// More than one physics step per RAF stresses the streaming and disposal paths.
// For end-to-end real-time touch timings, use test:drive.
import { mkdir, writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { openGame, apple } from './test-server.mjs'
const [quality = 'auto', stride = '4', label = 'lap'] = process.argv.slice(2)
assert(['auto', 'low', 'medium', 'high'].includes(quality))
assert(Number.isInteger(+stride) && +stride >= 1 && +stride <= 12)
const { browser, url, close } = await openGame()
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
  await page.goto(url.href, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.tamagawa && !document.querySelector('#loading'))
  await page.evaluate(async (quality) => {
    const g = window.tamagawa
    for (const key of Object.keys(g.save.levels)) g.save.levels[key] = 220
    g.save.settings.quality = quality
    g.save.settings.muteMusic = g.save.settings.muteEffects = true
    g.view.rebuild(g.save.levels)
    g.applySettings(true)
    await g.view.settleQuality()
    await document.fonts.ready
  }, quality)
  await page.getByRole('button', { name: '出走する' }).tap()
  const data = await page.evaluate(async (stride) => {
    const { Race } = await import('/src/game/race.ts')
    const { aim } = await import('/scripts/balance.ts')
    const { Hud } = await import('/src/ui/hud.ts')
    const g = window.tamagawa
    const run = (g.run = new Race(g.save.levels, 7301))
    g.sound.visibility(true)
    g.screen = 'test'
    g.redraw = false
    g.hud = new Hud(document.querySelector('#ui'), false)
    const render = g.view
    const rows = []
    let prev = 0
    function step(now) {
      // Stabilise the synthetic workload independently of monitor frequency.
      const interval = prev ? now - prev : 0
      prev = now
      const start = performance.now()
      const steering = aim(run, 'expert')
      for (let i = 0; i < stride; i++) {
        run.fuel = 60
        run.boat.integrity = 100
        run.step(1 / 60, steering)
      }
      g.hud.update(run, stride / 60, true, false)
      // Do not feed the artificial simulation speed to the adaptive scaler.
      const before = performance.now()
      render.draw(interval / 1000, run, false)
      g.hud.targets(run, render.project)
      const end = performance.now()
      rows.push({
        stage: run.place.stage.id,
        lap: run.place.lap,
        offset: Math.round(run.place.offset),
        interval,
        simulation: before - start,
        render: end - before,
        ...render.diagnostics(),
      })
      run.events.length = 0
      if (run.end || rows.length > 25000) throw Error('unexpected end ' + run.flow)
    }
    return await new Promise((resolve, reject) => {
      function tick(now) {
        try {
          step(now)
        } catch (e) {
          reject(e)
          return
        }
        if (!run.place.lap || run.place.offset < 65) requestAnimationFrame(tick)
        else resolve(rows)
      }
      requestAnimationFrame(tick)
    })
  }, +stride)
  assert.deepEqual(errors, [])
  await mkdir('output/performance', { recursive: true })
  const percentile = (values, fraction) => {
    const a = values.slice().sort((a, b) => a - b)
    return +a[Math.floor((a.length - 1) * fraction)].toFixed(2)
  }
  const stages = [...new Set(data.map((d) => d.stage))]
  assert.equal(stages.length, 20)
  const report = [...stages, 'all'].map((stage) => {
    const rows = data.filter((d) => stage === 'all' || d.stage === stage)
    const ms = rows.map((d) => d.interval).filter((v) => v > 0)
    const draws = rows.map((d) => d.render)
    return {
      stage,
      frames: rows.length,
      avgFPS: +((ms.length * 1000) / ms.reduce((acc, v) => acc + v, 0)).toFixed(1),
      p99: percentile(ms, 0.99),
      slow: ms.filter((i) => i > 50).length,
      peak: percentile(ms, 1),
      cpu95: percentile(draws, 0.95),
      cpuMax: percentile(draws, 1),
      peakCalls: Math.max(...rows.map((r) => r.calls)),
      peakKtris: Math.round(Math.max(...rows.map((r) => r.triangles)) / 1000),
      textures: rows.at(-1).textures,
      geo: rows.at(-1).geo,
      scale: +rows.at(-1).scale.toFixed(2),
    }
  })
  const path =
    'output/performance/' + [label, apple ? 'webkit' : 'chrome', quality, stride].join('-') + '.json'
  await writeFile(
    path,
    JSON.stringify({ version: browser.version(), quality, stride, report, frames: data }, null, 2),
  )
  console.log(path)
  console.table(report)
  console.table(
    data
      .filter((v) => v.render > 26 || v.interval > 50)
      .slice(0, 21)
      .map(({ stage, offset, render, interval, calls, geo, programs }) => ({
        stage,
        offset,
        cpu: +render.toFixed(1),
        ms: +interval.toFixed(1),
        calls,
        geo,
        programs,
      })),
  )
} finally {
  await close()
}
