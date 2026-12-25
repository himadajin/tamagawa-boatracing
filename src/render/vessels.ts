import { driftwood } from './driftwood'
import * as T from 'three'
import { growler } from './ice'
import { Model } from './geometry'
import { rivalGeometry } from './boat'
import type { Obstacle } from '../game/course'
import { meteoroid } from './orbitalDebris'

import { fishing } from './fishing'
import { adriftContainer, fuelBarge, markerBuoy, workSkiff } from './flotsam'
import { cargo, houseboat, gondola, treasure } from './marine'

export function vessel(kind: Obstacle, lane: number, style = 0): T.BufferGeometry {
  const m = new Model()
  switch (kind) {
    case 'racer':
      return rivalGeometry(lane)
    case 'gold':
      return rivalGeometry(6)
    case 'tanker':
    case 'bullion':
      cargo(m, kind === 'bullion', style)
      break
    case 'treasure':
      treasure(m)
      break
    case 'lantern':
      return houseboat(style)
    case 'fishing':
      fishing(m, style)
      break
    case 'gondola':
      gondola(m, false, style)
      break
    case 'pier':
      m.cylinder(0x84847c, [0, 3.72, 0], 1.29, 1.55, 8.26, undefined, 20)
      for (const y of [0.34, 0.77]) m.cylinder(0x464946, [0, y, 0], 1.58, 1.58, 0.22, undefined, 20)
      m.box(0xb3aea4, [0, 7.76, 0], [3.75, 0.756, 11.2])
      break
    case 'buoy':
      markerBuoy(m, style)
      break
    case 'skiff':
      return workSkiff(style)
    case 'container':
      adriftContainer(m, style)
      break
    case 'barge':
      fuelBarge(m, style)
      break
    case 'log':
      driftwood(m, style)
      break
    case 'iceberg':
      growler(m, 81 + lane * 84)
      break
    case 'meteor':
      meteoroid(m, lane)
      break
  }
  return m.geometry()
}
