import * as T from 'three'
import { Approach, distantLimit, definition } from './approach'
import { TILE } from '../game/course'
import { locate, LAP_LENGTH, type StageId, type Place } from '../game/stages'
import { riverTile, railway } from './river'
import { airportTile, haneda } from './airport'
import { portTile, docklands } from './port'
import { Region } from './region'
import { shibaura, canalTile, rainbowBridge, harbourTile } from './tokyo'
import { disposeModel } from './geometry'
import { fuchuBlock, racecourse } from './venue'
import { crossesSea, farSide, incomingReach } from './passage'
import { grandCanal, rialtoQuarter } from './venice'
import { canalBanks, qantara } from './suez'
import { nileTile, giza } from './nile'
import { floodForest, oxbow } from './amazon'
import { niagara } from './niagara'
import { packIce, polarSound } from './ice'
import { bermuda } from './squall'
import { geostationary } from './orbitalDebris'
import { fissure, lavaBanks } from './volcano'
import { lostCoast } from './ancient'
import { openPacific } from './pacific'
import { foliageTime } from './site'
import { fitShore } from './visibility'
import { WesternRange } from './terrain'

type Steps = Generator<void, void> | void
type TileBuilder = (parent: T.Group, section: number) => Steps
type LandmarkBuilder = (region: Region) => Steps
const banks: Partial<Record<StageId, TileBuilder>> = {
  pool: fuchuBlock,
  river: riverTile,
  airport: airportTile,
  bay: portTile,
  canal: canalTile,
  rainbow: harbourTile,
  venice: grandCanal,
  suez: canalBanks,
  nile: nileTile,
  amazon: floodForest,
  ice: packIce,
  lava: lavaBanks,
}
const landmarks: Partial<Record<StageId, LandmarkBuilder>> = {
  river: railway,
  airport: haneda,
  bay: docklands,
  canal: shibaura,
  rainbow: rainbowBridge,
  pacific: openPacific,
  venice: rialtoQuarter,
  suez: qantara,
  nile: giza,
  amazon: oxbow,
  falls: niagara,
  ice: polarSound,
  bermuda,
  ancient: lostCoast,
  lava: fissure,
  galaxy: geostationary,
}

// A generator yields only at complete structural boundaries. Generator state
// (including each modeller's private random stream) survives across frames.
class Construction {
  private steps?: Generator<void, void>
  constructor(private begin: () => Steps) {}
  advance(until: number) {
    if (!this.steps) {
      const steps = this.begin()
      if (!steps) return true
      this.steps = steps
    }
    while (true) {
      if (this.steps.next().done) return true
      if (performance.now() >= until) return false
    }
  }
}

interface Block {
  root: T.Group
  job?: Construction
  detail: T.Object3D[]
  longView: boolean
  skyline: boolean
}
interface Landmark {
  area: Place
  region: Region
  job?: Construction
  uploads?: T.BufferGeometry[]
}

// The terrain and mist can share the same first visible frame after a sea
// crossing. Stage the vertex attributes while they are still behind the fog.
// Three prepares a mesh's geometry before testing material visibility, so this
// never submits a draw or needs another framebuffer. Reuse the real buffers.
const hidden = new T.MeshBasicMaterial({ visible: false })
function upcomingBuffers(root: T.Group) {
  const geometries = new Set<T.BufferGeometry>()
  root.traverse((o) => {
    if (o instanceof T.Mesh && o.geometry.attributes.position.count > 2048) geometries.add(o.geometry)
  })
  return [...geometries].sort((a, b) => a.attributes.position.count - b.attributes.position.count)
}

/** Stream metre-scaled shoreline sections independently of full-size landmarks.
 * Work starts two tiles before the furthest draw distance. A direct jump to a
 * stage (inspection or restore) builds the required set before showing it. */
export class Scenery {
  root = new T.Group()
  private venue = racecourse()
  private hills = new WesternRange()
  readonly ready = this.hills.ready
  private approach = new Approach()
  private roofs = new Approach()
  private anchors = new Map<number, Landmark>()
  private active = new Map<number, Block>()
  private staging = new T.Group()
  private cursor = -Infinity

  constructor(private provision: (root: T.Group) => void) {
    fitShore(this.venue.root)
    this.root.add(this.venue.root, this.hills, this.staging)
  }
  home(low: boolean, time: number) {
    this.staging.clear()
    // Moor between the 45 m and 5 m range lines so the garage orbit
    // remains clear of the pennants above the starter's approach.
    const berth = 27.5
    this.venue.tick(time - 10)
    this.venue.root.visible = this.hills.visible = true
    this.venue.root.position.z = berth
    this.hills.track(berth, low)
    for (const [index, block] of this.active) {
      block.root.position.z = berth - index * TILE - 30
      block.root.visible = index < 4 && !block.job
    }
  }
  private reserve(at: number, id: StageId) {
    if (this.anchors.has(at)) return
    const build = landmarks[id]
    if (!build) return
    const region = new Region()
    region.root.visible = false
    this.root.add(region.root)
    this.anchors.set(at, { area: locate(at), region, job: new Construction(() => build(region)) })
  }
  private prepareLandmarks(
    flow: number,
    p: Place,
    t: number,
    delta: number,
    deadline: number,
    transit: T.Vector4,
  ) {
    const start = Math.round(flow - p.offset),
      end = start + p.stage.length
    this.reserve(start, p.stage.id)
    // A fast boat covers this in about three seconds, which the frames in between need to build it.
    if (end - flow < 1100) this.reserve(end, p.next.id)
    // A 480 m canal leaves only 32 m between its entrance and the first
    // visible portion of the next skyline. Start building in the previous
    // waterway so that the 448 m reveal never forces a synchronous city build.
    const beyond = end + p.next.length
    const prefetch = !crossesSea(p) && beyond - flow < 610 && !crossesSea(locate(end))
    if (prefetch) this.reserve(beyond, locate(beyond).stage.id)
    const last = prefetch ? beyond : end
    let incoming: T.Group | undefined
    this.staging.clear()
    for (const [at, site] of this.anchors) {
      const { region, area } = site
      if ((at < start && flow - at > area.stage.length + 223) || at > last) {
        disposeModel(region.root)
        this.anchors.delete(at)
        continue
      }
      const distance = at - flow
      if (site.job) {
        const due = distance <= (crossesSea(p) ? 126 : distantLimit)
        if (!due && performance.now() > deadline) continue
        if (!site.job.advance(due ? Infinity : deadline)) continue
        site.job = undefined
        fitShore(region.root)
        this.provision(region.root)
        if (at >= end && !crossesSea(p)) this.approach.prepare(region.root, this.provision)
        if (at === end && crossesSea(p)) site.uploads = upcomingBuffers(region.root)
      }
      if (area.stage.id === 'falls') region.root.position.y = delta
      region.frame(t, -distance)
      region.root.visible =
        distance < distantLimit &&
        (at < start ? !crossesSea(area) : !crossesSea(p) || at > start === farSide(p))
      if (site.uploads) {
        if (region.root.visible || !site.uploads.length) site.uploads = undefined
        else if (distance < distantLimit && performance.now() < deadline) {
          const buffer = new T.Mesh(site.uploads.pop()!, hidden)
          buffer.layers.set(1)
          buffer.frustumCulled = false
          this.staging.add(buffer)
        }
      }
      if (at === end && !crossesSea(p) && region.root.visible) incoming = region.root
      if (region.through && region.root.visible) {
        const { position, rotation } = region.through
        transit.set(position.x, position.z - distance, Math.sin(rotation.y), Math.cos(rotation.y))
      }
    }
    this.approach.update(incoming, definition(end - flow))
  }

  /** Idle title frames build the first visible shoreline. */
  prepareStart() {
    this.approach.reset()
    this.roofs.reset()
    for (const { region } of this.anchors.values()) disposeModel(region.root)
    this.anchors.clear()
    if (this.cursor >= 1) {
      for (const { root } of this.active.values()) disposeModel(root)
      this.active.clear()
    }
    this.cursor = -Infinity
    if (this.active.size < 7) this.add(this.active.size)
    const deadline = performance.now() + 5
    for (const block of this.active.values()) {
      if (!block.job) continue
      this.progress(block, deadline)
      break
    }
  }
  private add(index: number) {
    const root = new T.Group()
    const { stage, offset } = locate(index * TILE + 0.01)
    const build = banks[stage.id]
    const job = build ? new Construction(() => build(root, Math.floor(offset / TILE))) : undefined
    const skyline = ['canal', 'bay', 'rainbow', 'venice'].includes(stage.id)
    this.active.set(index, {
      root,
      job,
      detail: [],
      skyline,
      longView: stage.id === 'pool' && Math.floor(offset / TILE) === 4,
    })
    root.visible = false
    this.root.add(root)
  }
  private progress(block: Block, until: number) {
    if (!block.job?.advance(until)) return
    block.job = undefined
    fitShore(block.root)
    this.provision(block.root)
    if (block.skyline) this.roofs.prepare(block.root, this.provision)
    block.root.traverse((o) => {
      if (o.userData.range) block.detail.push(o)
    })
  }
  update(flow: number, p: Place, elapsed: number, low: boolean, delta: number, transit: T.Vector4) {
    // Limit speculative work only. A visible tile or a landmark at its
    // reveal distance still completes synchronously, even on a direct jump.
    const deadline = performance.now() + 1.8
    foliageTime.value = elapsed
    const horizon = flow - p.offset + p.stage.length + incomingReach(p)
    const lap = flow % LAP_LENGTH
    const home = lap > LAP_LENGTH - 390 ? lap - LAP_LENGTH : lap
    this.venue.tick(elapsed)
    this.venue.root.position.z = home
    this.venue.root.visible = home < 288 && (home >= 0 || farSide(p))
    this.hills.visible = home < 1184 && (home >= 0 || farSide(p))
    this.hills.track(home, low)
    const current = Math.floor(flow / TILE)
    if (this.cursor !== current) {
      this.cursor = current
      for (const [index, { root }] of this.active) {
        if (index < current - 1 || index > current + 7) {
          disposeModel(root)
          this.active.delete(index)
        }
      }
      for (let i = Math.max(0, current - 1); i <= current + 7; i++) {
        if (!this.active.has(i)) this.add(i)
      }
    }
    const near = low ? 190 : 348
    let emerging: T.Group | undefined
    for (const [index, block] of this.active) {
      const tile = block.root
      const z = flow - index * TILE - TILE * 0.5
      const visible = index * TILE < horizon - 0.01 && z < 49 && z > -(block.longView ? 348 : near)
      if (block.job && (visible || performance.now() < deadline))
        this.progress(block, visible ? Infinity : deadline)
      tile.position.z = z
      tile.visible = visible && !block.job
      if (tile.visible && block.skyline && z < TILE - near) emerging = tile
      if (tile.visible) for (const o of block.detail) o.visible = -z < o.userData.range * (low ? 0.51 : 1)
    }
    this.roofs.update(emerging, emerging ? definition(-emerging.position.z, near, TILE) : 0)
    this.prepareLandmarks(flow, p, elapsed, delta, deadline, transit)
  }
}
