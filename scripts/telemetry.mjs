import { strict as assert } from 'node:assert'

// Keep stage transitions, high payouts and the second lap legible together.
export async function checkTelemetry(page, size, shot) {
  const issues = []
  await page.evaluate(async () => {
    const { Race } = await import('/src/game/race.ts')
    const { D } = await import('/src/game/economy.ts')
    const { Hud } = await import('/src/ui/hud.ts')
    const { STAGES, LAP_LENGTH, locate } = await import('/src/game/stages.ts')
    const g = window.tamagawa
    g.screen = 'review'
    g.redraw = false
    g.sound.visibility(true)
    window.telemetryCase = async (code) => {
      const [index, lap, cash, throttle, enter, warp = 0] = [
        [0, 1, '1.343e25', 1, false],
        [13, 3, '9990000000000000', 1.4, false],
        [16, 0, '1.98e16', 1, true],
        [18, 1, '2.47e6157926', 1.4, true],
        [13, 11, '9.569e29', 0.3, false],
        // At the speed of light, with an odometer to match.
        [18, 1, '9.569e29', 1, false, 9],
      ][code]
      const r = (g.run = new Race(g.save.levels, 10))
      r.flow = LAP_LENGTH * lap + STAGES.slice(0, index).reduce((s, k) => s + k.length, 0) + 37
      r.place = locate(r.flow)
      r.boat.throttle = throttle
      r.boat.speed = r.pace * throttle
      r.warp = warp
      r.travelled = r.flow * 10 ** warp
      r.cash = new D(cash)
      r.events.length = 0
      if (enter)
        r.events.push({
          type: 'message',
          title: r.place.stage.name,
          line: r.place.stage.line,
          priority: 5,
          keep: true,
        })
      g.hud = new Hud(document.querySelector('#ui'), false)
      g.hud.update(r, 1, true, true)
      g.view.draw(1 / 60, r, false)
      await g.view.settleQuality()
      g.view.draw(0, r, false, false)
      g.hud.targets(r, g.view.project)
      await document.fonts.ready
      const rect = (s) => document.querySelector(s).getBoundingClientRect()
      const problems = []
      for (const [left, right] of [
        ['#area', '.speed'],
        ['#earnings', '.speed'],
        ['.speed', '.readouts .tool'],
        ['#earnings', '#light'],
        ['#light', '.readouts .tool'],
        ['.fuel span', '.fuel b'],
      ]) {
        const a = rect(left),
          b = rect(right)
        if (a.width > 0 && b.width > 0 && a.right > b.left - 1)
          problems.push([left, right, Math.round(a.right - b.left)])
      }
      const el = document.querySelector('#speed')
      if (el.offsetHeight > 1.25 * parseFloat(getComputedStyle(el).fontSize)) problems.push('wrapped speed')
      if (rect('.readouts .tool').right > innerWidth + 1) problems.push('pause inaccessible')
      return problems
    }
  })
  for (const [w, h] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [844, 390],
  ]) {
    await size(w, h)
    for (let i = 0; i < 6; i++) {
      const errors = await page.evaluate((i) => window.telemetryCase(i), i)
      if (errors.length) issues.push([w, i, errors])
      if (w === 320 || w === 390 || errors.length) await shot('telemetry-' + w + '-' + i)
    }
  }
  assert.deepEqual(issues, [], 'Telemetry overlap ' + JSON.stringify(issues).slice(0, 480))
}
