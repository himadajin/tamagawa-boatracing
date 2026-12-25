import { Group } from 'three'
import { mix } from '../game/math'
import { group, Model, PI, type Vec } from './geometry'
import type { Region } from './region'

const { cos, sin } = Math
const umber = 0x50433a,
  down = 0x766758,
  keratin = 0x916949,
  skin = 0x694e41
export const SPAN = 5.76
const joint = 0.111
// Shoulder, elbow, wrist, extended fourth finger, distal phalanges.
// Chord narrows outboard of the wrist and the trailing edge tucks into the leg.
const stations = [
  [0, 0, -0.14, 0.579],
  [0.342, 0.089, -0.016, 0.573],
  [0.784, 0.063, -0.474, 0.728],
  [1.026, 0.057, -0.492, 0.676],
  [1.592, 0.044, -0.349, 0.486],
  [2.137, 0.114, -0.135, 0.363],
  [2.537, 0.242, 0.058, 0.163],
  [SPAN / 2 - joint, 0.331, 0.242, 0.009],
]
function wing(root: Group, side: number) {
  const hinge = group(root, [side * joint, 0.028, 0])
  const membrane = new Model()
  function p(t: number, f: number, top = 1): Vec {
    const s = t * (stations.length - 1),
      i = Math.min(stations.length - 2, Math.floor(s))
    const value = (j: number) => mix(stations[i][j], stations[i + 1][j], s - i)
    const chord = value(3)
    const cord = sin(t * 149 + f * 1.48) * 0.004 * chord
    const camber = chord * (0.155 * sin(PI * f) + cord + 0.009 * top)
    return [side * value(0), value(1) + camber, value(2) + f * chord]
  }
  membrane.surface(0x8f7561, 35, 6, (u, v) => p(u, v))
  membrane.surface(0x453530, 32, 2, (u, v) => p(u, 0.886 + 0.107 * v, -1))
  for (let k = 0; k < stations.length - 1; k++) {
    const f = k / (stations.length - 1)
    const r = 0.049 * (1 - f) + 0.006
    membrane.branch(k < 2 ? down : umber, p(f, 0), p((k + 1) / (stations.length - 1), 0), r, r * 0.88, 7)
  }
  const wrist = p(2 / (stations.length - 1), 0.002)
  for (let i = 0; i < 3; i++) {
    const claw: Vec = [wrist[0] + side * (i - 1) * 0.044, wrist[1] + 0.013, wrist[2] - 0.118 + 0.021 * i]
    membrane.branch(umber, wrist, claw, 0.013, 0.004)
  }
  membrane.mesh(hinge)
  return hinge
}

function glider(
  region: Region,
  at: number,
  phase: number,
  radius: number,
  altitude: number,
  dir: number,
  scale: number,
) {
  const root = group(region.root)
  root.scale.setScalar(scale)
  const body = new Model()
  body.orb(umber, [0, 0, 0.046], [0.176, 0.166, 0.415], [0.09, 0, 0], 12)
  body.orb(down, [0, -0.089, -0.131], [0.161, 0.145, 0.234], undefined, 11)
  body.rod(down, [0, 0.018, -0.21], [0, 0.111, -0.588], 0.121, 0.08, 9)
  body.orb(umber, [0, 0.163, -0.639], [0.086, 0.114, 0.164], undefined, 12)
  body.rod(keratin, [0, 0.153, -0.686], [0, 0.168, -1.319], 0.094, 0.004, 8)
  body.rod(skin, [0, 0.074, -0.686], [0, 0.161, -1.316], 0.052, 0.003, 7)
  body.surface(0x814e36, 9, 7, (u, v) => {
    const a = v * PI * 2,
      r = 1 - u * 0.96
    return [0.058 * cos(a) * r, 0.192 + 0.278 * u + 0.113 * r * sin(a), -0.63 + 0.616 * u]
  })
  for (const s of [-1, 1]) {
    body.orb(0x282017, [0.072 * s, 0.179, -0.691], [0.018, 0.022, 0.023], undefined, 6)
    body.rod(umber, [s * 0.08, -0.04, 0.269], [s * 0.177, 0.001, 0.52], 0.046, 0.024)
    body.rod(skin, [s * 0.177, 0.001, 0.52], [s * 0.087, -0.056, 0.728], 0.024, 0.014)
  }
  body.mesh(root)
  const left = wing(root, -1),
    right = wing(root, 1)
  // Orbit the updraft over a fixed stretch of the valley. Heading follows
  // the path derivative. Banking points the lift vector into the turn.
  const rate = (dir * 11.3) / radius
  region.motion.push((t, advance) => {
    root.visible = advance < at + radius + 8 && advance > at - 386
    if (!root.visible) return
    const theta = phase + t * rate
    root.position.set(
      radius * sin(theta) - dir * 3.74,
      altitude + 2.73 * sin(theta * 2 + phase),
      -at + radius * 1.34 * cos(theta),
    )
    root.rotation.order = 'YXZ'
    root.rotation.y = Math.atan2(-dir * cos(theta), dir * 1.34 * sin(theta))
    root.rotation.z = dir * (0.418 + 0.158 * sin(theta + 0.31))
    root.rotation.x = 0.085 * dir * cos(theta * 2 + phase)
    const flap = Math.max(0, sin(t * 1.19 + phase)) ** 5
    const roll = 0.054 + 0.065 * sin(t * 2.03 + phase) + flap * 0.326 * sin(t * 9 + phase)
    right.rotation.z = roll + 0.035 * sin(theta * 4)
    left.rotation.z = -roll + 0.024 * sin(theta * 4)
  })
}
export function thermals(region: Region) {
  glider(region, 174, 1.361, 18.31, 13.33, 1, 0.936)
  glider(region, 213, -1.62, 22.04, 18.94, 1, 0.862)
  glider(region, 413, 2.849, 23.63, 15.87, -1, 1)
  glider(region, 464, -1.584, 17.96, 23.74, -1, 0.761)
  glider(region, 1012, 0.417, 21.7, 14.61, 1, 0.984)
  glider(region, 1064, 2.36, 18.9, 21.33, 1, 0.803)
  glider(region, 1571, -0.733, 22.8, 17.12, -1, 0.927)
}
