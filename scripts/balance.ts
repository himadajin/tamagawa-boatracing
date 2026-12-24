import { initialLevels, PARTS, RACE, type Levels } from '../src/game/balance'
import { D, format, price } from '../src/game/economy'
import { STAGES } from '../src/game/stages'
import { Race } from '../src/game/race'
import { isCoin, isObstacle, SHIPS } from '../src/game/course'
import { clamp } from '../src/game/math'

// Player proxies only steer. They use the same loot, physics, cooldowns and geometry as the browser.
export function aim(run: Race, mode: string) {
  if (mode === 'idle') return 0
  let target = run.boat.x,
    best = -Infinity
  const skilled = mode === 'expert'
  const casual = mode === 'casual'
  for (const o of run.course.entities) {
    if (o.z < 1.45 || o.z > run.pace * (skilled ? 1.66 : 1.09) + 7 || o.passed || o.pull || o.flight) continue
    const k = o.kind
    let weight = isCoin(k)
      ? k === 'crown'
        ? 12
        : 5
      : k === 'fuel'
        ? skilled
          ? 42
          : 18
        : k === 'boost'
          ? 11
          : 10
    if (casual) {
      if (isObstacle(k) || o.z < run.pace * 0.26) continue
      if (k === 'fuel') weight = 10
      if (Math.abs(o.x - run.boat.x) > 6.3) continue
    }
    if (isObstacle(k)) {
      if (SHIPS[k].armor > run.stats.strength * 1.08) {
        if (!skilled || Math.abs(o.x - run.boat.x) > SHIPS[k].width + 1) continue
        if (o.z < run.pace * 0.63 + SHIPS[k].length + 1) {
          const side = o.x > run.boat.x ? -1 : 1
          return clamp((o.x + side * (SHIPS[k].width + 1.16) - run.boat.x) * 2, -1, 1)
        }
        continue
      }
      weight = skilled ? 18 : 9
    }
    const score = weight - o.z * 0.25 - Math.abs(o.x - run.boat.x) * (skilled ? 0.65 : 1.21)
    if (score > best) {
      target = o.x
      best = score
    }
  }
  if (casual) {
    const delta = target - run.boat.x - run.boat.vx * 0.16
    // Occasional taps and drags with a dead zone, reacting about twice per second.
    return Math.abs(delta) < 0.84 ? 0 : clamp(Math.round(delta * 1.21) / 6, -0.72, 0.72)
  }
  return clamp((target - run.boat.x - run.boat.vx * (skilled ? 0.125 : 0.09)) * 0.65, -1, 1)
}

export function play(levels: Levels, seed: number, mode: string, maxSeconds = 600, previous = new D(0)) {
  const run = new Race(levels, seed, previous)
  let steering = 0,
    fever = 0,
    bumps = 0,
    firstFev = 0,
    firstReach = 0,
    maxObjects = 0,
    tankers = 0
  for (let i = 0; i < maxSeconds * 60 && !run.end; i++) {
    if (i % (mode === 'expert' ? 5 : mode === 'casual' ? 27 : 11) === 0) steering = aim(run, mode)
    run.step(RACE.step, steering)
    for (const e of run.events) {
      if (e.type === 'sound' && e.cue === 'bump') bumps++
      if (e.type === 'sound' && e.cue === 'heavy') tankers++
    }
    if (run.fever > 0) {
      fever += RACE.step
      firstFev ||= run.elapsed
    }
    if (run.place.index) firstReach ||= run.elapsed
    maxObjects = Math.max(maxObjects, run.course.entities.length)
    run.events.length = 0
  }
  return { ...run.result(), fever, bumps, firstFev, firstReach, maxObjects, tankers }
}
function improve(levels: Levels, wallet: D) {
  const updated = { ...levels }
  const weights = { motor: 1.42, rudder: 0.85, hull: 1.24, charm: 1.13 }
  for (let i = 0; i < 10000; i++) {
    const part = PARTS.reduce((a, b) =>
      price(a, updated[a]).div(weights[a]).lt(price(b, updated[b]).div(weights[b])) ? a : b,
    )
    const cost = price(part, updated[part])
    if (cost.gt(wallet)) break
    wallet = wallet.sub(cost)
    updated[part]++
  }
  return { updated, wallet }
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('balance.ts')) {
  const scenarios = process.argv[2] ? [process.argv[2]] : ['idle', 'casual', 'normal', 'expert']
  for (const name of scenarios)
    if (!['idle', 'casual', 'normal', 'expert'].includes(name))
      throw Error('idle / casual / normal / expert から指定してください')
  const count = Number(process.argv[3] ?? 8)
  const times = Number(process.argv[4] ?? 180)
  for (const mode of scenarios) {
    let levels = initialLevels(),
      wallet = new D(0),
      total = 0,
      peak = new D(0)
    const table = []
    for (let n = 1; n <= count; n++) {
      const r = play(levels, n + 97, mode, times, peak)
      peak = D.max(peak, r.speed)
      total += r.seconds + (n > 1 ? 12 : 0)
      table.push({
        run: n,
        levels: Object.values(levels).join('/'),
        time: Math.round(r.seconds),
        minute: (total / 60).toFixed(1),
        income: format(r.cash, true),
        kmh: format(r.speed, true),
        area: r.lap + '-' + STAGES[r.area % STAGES.length].name,
        river: Math.round(r.firstReach),
        coins: r.coins,
        flips: r.flips,
        chain: r.chain,
        hit: r.bumps,
        first: Math.round(r.firstFev),
        fever: Math.round((r.fever / r.seconds) * 100) + '%',
        heavy: r.tankers,
        objects: r.maxObjects,
        reason: r.reason,
      })
      const next = improve(levels, wallet.add(r.cash))
      levels = next.updated
      wallet = next.wallet
    }
    console.log(mode)
    console.table(table)
  }
}
