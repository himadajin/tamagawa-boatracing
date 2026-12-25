import { initialLevels, PARTS, RACE, THROTTLE, type Levels } from '../src/game/balance'
import { D, format, price } from '../src/game/economy'
import type { Fitted } from '../src/game/gear'
import { STAGES } from '../src/game/stages'
import { Race } from '../src/game/race'
import { isObstacle, SHIPS, type Entity } from '../src/game/course'
import { clamp } from '../src/game/math'

/** Impact divided by hardness on arrival, if the throttle stays open until then. */
function onArrival(run: Race, o: Entity) {
  const b = run.boat
  const closing = Math.max(0.5, b.speed - o.velocity)
  const time = Math.max(0, o.z - 2) / closing
  const throttle = Math.max(b.throttle, Math.min(1, b.throttle + (0.7 * time) / run.stats.spoolUp))
  return (run.advantage(o) * Math.max(0, throttle * run.pace - o.velocity)) / closing
}

// Player proxies use the same loot, physics and geometry as the browser.
function plan(run: Race, mode: string): { steer: number; target?: Entity } {
  if (mode === 'idle') return { steer: 0 }
  const b = run.boat
  const skilled = mode === 'expert',
    casual = mode === 'casual'
  // Lifting off brings targets within reach that the open throttle would miss.
  const authority = mode === 'hold' ? THROTTLE.open : THROTTLE.lifted
  const sideways = run.stats.lateral * Math.min(1.54, 0.89 + b.speed / 92) * authority
  let target: Entity | undefined,
    best = -Infinity
  for (const o of run.course.entities) {
    if (o.z < 1.45 || o.z > run.pace * (skilled ? 2.4 : 2) + 8 || o.passed || o.flight) continue
    const offset = Math.abs(o.x - b.x)
    let weight = 8,
      half = 1.6
    if (isObstacle(o.kind)) {
      const ship = SHIPS[o.kind]
      half = ship.width + 0.5
      const hard = onArrival(run, o) < (skilled ? 1.05 : 1)
      if (hard && !run.ready && !b.surge) {
        // Steer clear of anything that would repel the boat.
        if (casual || offset > ship.width + 1 || o.z > b.speed * 0.9 + ship.length + 3) continue
        const side = o.x > b.x ? -1 : 1
        return { steer: clamp((o.x + side * (ship.width + 1.2) - b.x) * 2, -1, 1) }
      }
      weight = 7 + Math.min(14, ship.fuel * 1.4 + (skilled ? Math.sqrt(ship.bounty) * 2 : 0))
      // Ready for the finishing move, so go for something that needs it.
      if (hard && run.ready) weight += 12
    } else if (o.kind === 'ramp') continue
    const time = (o.z - 2) / Math.max(1, b.speed - o.velocity)
    if (Math.max(0, offset - half) > Math.max(0, time - 0.35) * sideways) continue
    const score = weight - o.z * 0.2 - offset * 0.5
    if (score > best) {
      target = o
      best = score
    }
  }
  const delta = target ? target.x - b.x - b.vx * (casual ? 0.16 : skilled ? 0.125 : 0.09) : 0
  // Casual players use taps and drags with a dead zone, reacting about twice per second.
  const steer = casual
    ? Math.abs(delta) < 0.84
      ? 0
      : clamp(Math.round(delta * 1.21) / 6, -0.72, 0.72)
    : clamp(delta * 0.65, -1, 1)
  return { steer, target }
}
export const aim = (run: Race, mode: string) => plan(run, mode).steer

/** Lift off when the target cannot be reached sideways with the throttle open. */
export function lift(run: Race, mode: string) {
  if (mode === 'idle' || mode === 'hold') return false
  const b = run.boat
  const { target } = plan(run, mode)
  if (!target || !isObstacle(target.kind)) return false
  const time = (target.z - 2) / Math.max(1, b.speed - target.velocity)
  // Keep enough speed to break it afterwards.
  if (run.advantage(target) < 1.12) return false
  const gap = Math.abs(target.x - b.x) - SHIPS[target.kind].width - 0.5
  const sideways = run.stats.lateral * Math.min(1.54, 0.89 + b.speed / 92)
  return gap > Math.max(0, time - 0.3) * sideways * THROTTLE.open
}

export function play(
  levels: Levels,
  seed: number,
  mode: string,
  maxSeconds = 600,
  gear: Fitted | null = null,
) {
  const run = new Race(levels, seed, 0, gear)
  let steering = 0,
    gas = true,
    lifted = 0,
    firstReach = 0,
    firstSmash = 0,
    maxObjects = 0,
    fuel = 0
  for (let i = 0; i < maxSeconds * 60 && !run.end; i++) {
    if (i % (mode === 'expert' ? 5 : mode === 'casual' ? 27 : 11) === 0) {
      steering = aim(run, mode)
      gas = !lift(run, mode)
    }
    if (!gas) lifted += RACE.step
    run.step(RACE.step, steering, gas)
    if (run.flips) firstSmash ||= run.elapsed
    if (run.place.index) firstReach ||= run.elapsed
    maxObjects = Math.max(maxObjects, run.course.entities.length)
    fuel += run.fuel * RACE.step
    run.events.length = 0
  }
  return {
    ...run.result(),
    bumps: run.bumps,
    tankers: run.tankers,
    restarts: run.restarts,
    surges: run.surges,
    lifted: lifted / run.elapsed,
    fuel: fuel / run.elapsed / run.stats.tank,
    firstReach,
    firstSmash,
    maxObjects,
  }
}
export function improve(levels: Levels, wallet: D) {
  const updated = { ...levels }
  const weights = { motor: 1.42, rudder: 0.7, hull: 1.35, tank: 0.8 }
  for (let i = 0; i < 10000; i++) {
    const part = PARTS.reduce((a, b) =>
      price(a, updated[a]).div(weights[a]).lt(price(b, updated[b]).div(weights[b])) ? a : b,
    )
    // Steps of 2% keep the ratio between the parts and stay quick at high levels.
    const count = Math.max(1, Math.floor(updated[part] / 50))
    const cost = price(part, updated[part], count)
    if (cost.gt(wallet)) break
    wallet = wallet.sub(cost)
    updated[part] += count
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
      total = 0
    const table = []
    for (let n = 1; n <= count; n++) {
      const r = play(levels, n + 97, mode, times)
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
        broken: r.flips,
        chain: r.chain,
        hit: r.bumps,
        first: r.firstSmash.toFixed(1),
        fuel: Math.round(r.fuel * 100) + '%',
        restart: r.restarts,
        lifted: Math.round(r.lifted * 100) + '%',
        surge: r.surges,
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
