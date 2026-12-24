// Reproducible review frames from the playable client, including the actual DOM overlays.
import { openGame } from './test-server.mjs'
import { mkdir } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
const [
  set = 'slice',
  quality = 'high',
  selection = 'title,0:9,0:52,0:174,0:395',
  format = 'phone',
  level = '1',
] = process.argv.slice(2)
assert(['auto', 'low', 'medium', 'high'].includes(quality))
assert(['phone', 'tiny', 'wide'].includes(format))
assert(Number.isInteger(+level) && +level > 0)
const out = 'output/' + set
await mkdir(out, { recursive: true })
const { browser, url, close } = await openGame()
try {
  const wide = format === 'wide',
    tiny = format === 'tiny'
  const page = await browser.newPage({
    viewport: wide
      ? { width: 1280, height: 720 }
      : tiny
        ? { width: 320, height: 568 }
        : { width: 402, height: 852 },
    deviceScaleFactor: wide || tiny ? 1 : 2,
    isMobile: !wide,
    hasTouch: !wide,
  })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.stack)
    console.error(e.stack)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.error(m.text())
    }
  })
  await page.goto(url.href)
  await page.waitForFunction(() => window.tamagawa && !document.querySelector('#loading'))
  await page.evaluate(
    async ([quality, level]) => {
      const g = window.tamagawa
      g.save.settings.quality = quality
      g.save.settings.muteEffects = g.save.settings.muteMusic = true
      for (const k of Object.keys(g.save.levels)) g.save.levels[k] = Number(level)
      g.view.rebuild(g.save.levels)
      g.applySettings(true)
      await g.view.settleQuality()
      await document.fonts.ready
    },
    [quality, level],
  )
  const shot = async (name) => {
    await page.screenshot({ path: out + '/' + name + '.png', animations: 'disabled' })
    console.log(name, JSON.stringify(await page.evaluate(() => window.tamagawa.view.diagnostics())))
  }
  const frames = selection.split(',')
  for (const name of ['title', 'garage', 'records', 'settings']) {
    if (!frames.includes(name)) continue
    await page.evaluate((s) => window.tamagawa.show(s === 'title' ? 'home' : s), name)
    await page.waitForTimeout(640)
    await shot(name)
  }
  for (const part of ['hull', 'motor', 'driver']) {
    if (!frames.includes(part)) continue
    await page.evaluate(() => window.tamagawa.show('garage'))
    await page.getByRole('button', { name: '艇を拡大' }).click()
    await page.locator('[data-focus="' + part + '"]').click()
    await page.waitForTimeout(500)
    await shot(part)
  }
  if (frames.some((f) => f.includes(':'))) {
    await page.evaluate(() => window.tamagawa.show('home'))
    await page.locator('[data-action="race"]').click()
    await page.evaluate(async () => {
      const g = window.tamagawa
      const { STAGES } = await import('/src/game/stages.ts')
      const { Race } = await import('/src/game/race.ts')
      const { TRAFFIC_LEAD } = await import('/src/game/landmarks.ts')
      const { Hud } = await import('/src/ui/hud.ts')
      g.screen = 'review'
      g.redraw = false
      g.sound.visibility(true)
      let r
      window.drawAt = async (idx, offset) => {
        if (!STAGES[idx] || !Number.isFinite(offset) || offset < 0 || offset >= STAGES[idx].length)
          throw Error('Invalid waterway or position')
        const start = STAGES.slice(0, idx).reduce((a, b) => a + b.length, 0)
        const at = start + offset
        if (!r || r.flow > at) {
          if (r) g.view.draw(0, null, false, false)
          r = g.run = new Race(g.save.levels, 7301)
        }
        // Trigger traffic on the same approach as a continuous run. Skipping
        // straight to the last 1/3 s would restart the train and plane there.
        const cue = TRAFFIC_LEAD[STAGES[idx].id]
        const next = TRAFFIC_LEAD[STAGES[idx + 1]?.id]
        const trigger = cue === undefined ? Infinity : start - cue
        const approach = next === undefined ? Infinity : start + STAGES[idx].length - next
        for (let i = 0; r.flow < at && i < 65000; i++) {
          r.fuel = 60
          r.boat.integrity = 100
          r.fever = 0
          r.feverCooldown = 30
          const last = r.flow
          r.step(1 / 60, 0)
          // Step the actual wave clock, pose, wake and temporal history at
          // normal speed over the last stretch before the requested frame.
          if (
            (last < trigger && r.flow >= trigger) ||
            (last < approach && r.flow >= approach) ||
            r.flow > at - Math.max(7, r.pace * 0.33)
          ) {
            g.view.phase = r.elapsed - 1 / 60
            g.view.draw(1 / 60, r, false)
          }
          r.events.length = 0
        }
        if (r.place.index !== idx || r.end) throw Error('Unexpected race position ' + r.flow)
        // Each still is a new view of the current state. The preceding
        // frame may be several waterways and minutes earlier.
        g.hud = new Hud(document.querySelector('#ui'), false)
        g.hud.shown = r.cash
        g.hud.update(r, 0.1, true, false)
        if (at && document.querySelector('.racing.intro')) throw Error('Unexpected queued announcement')
        if (document.querySelector('#area').textContent !== r.place.stage.name)
          throw Error('Unexpected HUD area')
        g.view.phase = r.elapsed
        g.view.draw(0, r, false, false)
        await g.view.settleQuality()
        g.view.draw(0, r, false)
        g.hud.targets(r, g.view.project)
      }
    })
    for (const value of frames.filter((f) => f.includes(':'))) {
      const [i, offset] = value.split(':').map(Number)
      await page.evaluate(([i, offset]) => window.drawAt(i, offset), [i, offset])
      await page.waitForTimeout(80)
      await shot('stage-' + i + '-' + offset)
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await close()
}
