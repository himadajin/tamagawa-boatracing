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
      const [index, lap, distance, cash, speed, enter] = [
        [0, 1, '292900000000', '1.343e25', '49.2e8', false],
        [13, 3, '29850000000000', '9990000000000000', '82.7e8', false],
        [16, 0, '289900000000', '1.98e16', '89.5e8', true],
        [18, 1, '3.452e16099', '2.47e6157926', '8.875e6157926', true],
        [13, 11, '1.249e6157926', '9.569e29', '1.98e13', false],
      ][code]
      const r = (g.run = new Race(g.save.levels, 10))
      r.flow = LAP_LENGTH * lap + STAGES.slice(0, index).reduce((s, k) => s + k.length, 0) + 37
      r.place = locate(r.flow)
      r.boat.integrity = 41
      r.boat.speed = 80
      r.speed = new D(speed)
      r.distance = new D(distance)
      r.cash = new D(cash)
      r.combo = 4269
      r.double = 6
      r.fever = 4.1
      r.feverTime = 1.3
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
        ['.fuel', '.fever'],
        ['.aux>div', '.combo'],
        ['.fuel span', '.fuel b'],
        ['.fever span', '.fever b'],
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
    for (let i = 0; i < 5; i++) {
      const errors = await page.evaluate((i) => window.telemetryCase(i), i)
      if (errors.length) issues.push([w, i, errors])
      if (w === 320 || w === 390 || errors.length) await shot('telemetry-' + w + '-' + i)
    }
  }
  assert.deepEqual(issues, [], 'Telemetry overlap ' + JSON.stringify(issues).slice(0, 480))
}
