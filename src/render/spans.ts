import { Vector4 } from 'three'
import { ACCESS, CANAL, RAIL, RAINBOW, RIALTO, SUEZ } from '../game/landmarks'
import type { StageId, Place } from '../game/stages'

type Deck = { at: number; width: number; height: number }
const spans: Partial<Record<StageId, Deck[]>> = {
  pool: [ACCESS],
  river: [{ at: RAIL.at, width: 11.6, height: RAIL.deck }],
  canal: CANAL,
  rainbow: [{ at: RAINBOW.at, width: 30, height: RAINBOW.clearance }],
  suez: [{ at: SUEZ.at, width: 20.5, height: SUEZ.clearance }],
  venice: [{ at: RIALTO.at, width: RIALTO.width, height: RIALTO.rise + 1.2 }],
}

// The receiver is either a world-space water point, or a transformed vertex on
// a moving hull. Shade the direct and diffuse terms at different positions.
export const deck = { value: new Vector4(1e5, 0, 0, 0) }
export function projectSpan(p: Place, dy: number, dz: number) {
  const decks = spans[p.stage.id]
  let depth = 1e5,
    width = 0,
    height = 0
  if (decks)
    for (const bridge of decks) {
      const d = bridge.at - p.offset
      if (Math.abs(d) < Math.abs(depth)) {
        depth = d
        width = bridge.width * 0.5
        height = bridge.height
      }
    }
  deck.value.set(depth, width, height, dz / Math.max(0.14, dy))
}
export const penumbra = `
uniform vec4 deck;
vec2 overhead(vec3 p){
 float h=max(.0,deck.z-p.y);
 float offset=p.z+deck.x;
 float near=1.-smoothstep(deck.y-.3*h,deck.y+.54*h+.1,abs(offset));
 float shadow=1.-smoothstep(deck.y-.12*h,deck.y+.12*h+.1,abs(offset+h*deck.w));
 return vec2(1.-near*min(.62,deck.y/(.01+deck.y+.81*h)),1.-shadow*.92);
}`
