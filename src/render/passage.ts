import { smooth } from '../game/math'
import type { Place } from '../game/stages'

// Connected Tokyo shores are visible across the streaming boundary. Between
// different geographies the driver crosses a shallow fog bank. The change of
// distant shore takes place at peak optical depth, never in the foreground.
export const crossAt = 98
export function crossesSea(p: Place) {
  return (p.index >= 5 && p.index < 16) || p.index === 19
}
export function farSide(p: Place) {
  return crossesSea(p) && p.stage.length - p.offset < crossAt
}
/** While the background is optically veiled, admit successive sections
 * from the incoming shore. The visible area grows by one 60 m section
 * for 12 m of travel. Avoid a simultaneous first upload of a whole city. */
export function incomingReach(p: Place) {
  if (!crossesSea(p)) return Infinity
  const remaining = p.stage.length - p.offset
  return Math.max(0, 5 * (crossAt + 15 - remaining))
}
export function mistDensity(p: Place) {
  if (!crossesSea(p)) return 0
  const d = p.stage.length - p.offset - crossAt
  return smooth(1 - Math.abs(d) / (d > 0 ? 58 : 72))
}
