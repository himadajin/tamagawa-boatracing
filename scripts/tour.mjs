// Visual tour of every stage through the normal client renderer in an isolated browser context.
// Run against a local Vite dev server. Test-only inspection is stripped from production builds.
import { openGame } from './test-server.mjs'
import { mkdir } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
const out = 'output/playwright'
await mkdir(out, { recursive: true })
const { browser, url, close } = await openGame()
try {
  const page = await browser.newPage({
    viewport: { width: 420, height: 870 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  })
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text())
  })
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '出走する' }).click()
  const route = await page.evaluate(async () => {
    const { STAGES } = await import('/src/game/stages.ts')
    const { Race } = await import('/src/game/race.ts')
    const { Hud } = await import('/src/ui/hud.ts')
    const game = window.tamagawa
    game.screen = 'tour'
    game.redraw = false
    game.sound.visibility(true)
    const levels = { motor: 210, hull: 180, rudder: 115, charm: 136 }
    const run = (game.run = new Race(levels, 7301))
    game.hud = new Hud(document.querySelector('#ui'), false)
    game.view.rebuild(levels)
    // Freeze the ordinary RAF loop and step the real generator, simulation and effects together.
    window.nextTile = (index, offset, mode) => {
      const target = STAGES.slice(0, index).reduce((sum, s) => sum + s.length, 0) + offset
      for (let i = 0; run.flow < target && i < 36000; i++) {
        run.fuel = 60
        run.boat.integrity = 100
        if (mode === 'normal') {
          run.fever = 0
          run.feverCooldown = 30
        }
        run.step(1 / 60, 0.061 * Math.sin(run.elapsed * 1.38))
        if (run.flow > target - 85 && i % 2 === 0) {
          game.view.draw(1 / 30, run, false)
        }
        run.events.length = 0
      }
      assertAlive()
      game.hud.update(run, 1, true, false)
      game.view.draw(1 / 60, run, false)
      game.hud.targets(run, game.view.project)
      function assertAlive() {
        if (run.end || run.place.index !== index % 20) throw Error('Unexpected stop at ' + run.flow)
      }
      return {
        ...game.view.diagnostics(),
        area: run.place.stage.id,
        fpsEvents: run.events.length,
        entities: run.course.entities.length,
      }
    }
    return [...STAGES.map((s) => s.id), 'lap']
  })
  for (let i = 0; i < route.length; i++) {
    const offset = [56, 30, 63, 42, 57, 123, 111, 17, 99, 56, 87, 41, 99, 75, 128, 111, 92, 42, 31, 48, 27][i]
    const data = await page.evaluate(([i, offset]) => window.nextTile(i, offset, 'normal'), [i, offset])
    await page.screenshot({ path: out + '/tour-' + String(i).padStart(2, '0') + '-' + route[i] + '.png' })
    console.log(i, route[i], data.calls, data.triangles, data.geo, data.entities)
  }
  assert.deepEqual(issues, [])
} finally {
  await close()
}
