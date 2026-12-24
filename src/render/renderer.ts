import * as T from 'three'
import type { Levels } from '../game/balance'
import type { Settings } from '../game/save'
import type { Race } from '../game/race'
import { clamp, approach } from '../game/math'
import { crestDistance, locate, swellHeight } from '../game/stages'
import { buildPlayer } from './boat'
import { ChaseCam } from './camera'
import { Exhaust } from './exhaust'
import { disposeModel } from './geometry'
import { Traffic } from './objects'
import { Spray } from './particles'
import { Scenery } from './scenery'
import { titleVenue } from './venue'
import { WaterWorld } from './water'

export class GameRenderer {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private world: WaterWorld
  private view = new ChaseCam()
  private marker = new T.Vector3()
  project = (x: number, y: number, z: number) => {
    const p = this.marker.set(x, y, z).project(this.view.camera)
    return { x: 0.5 + 0.5 * p.x, y: 0.5 - 0.5 * p.y }
  }
  private hero: ReturnType<typeof buildPlayer>
  private venue: T.Group
  private course = new Scenery()
  private traffic = new Traffic()
  private effects = new Spray()
  private exhaust = new Exhaust()
  private qualityFactor = 1
  private windowTime = 0
  private frames = 0
  private fastWindows = 0
  private low = false
  private phase = 0
  private compiled = false
  private feverLight = 0
  private garageYaw = 0
  private home = locate(0)
  private lastRun: Race | null = null
  readonly ready: Promise<unknown>

  constructor(
    canvas: HTMLCanvasElement,
    levels: Levels,
    public settings: Settings,
  ) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.info.autoReset = false
    this.world = new WaterWorld(this.scene)
    this.ready = this.world.ready
    this.venue = titleVenue(this.scene)
    this.hero = buildPlayer(levels)
    this.prepareHero()
    this.scene.add(this.course.root, this.traffic.root, this.effects.root, this.exhaust.mesh)
    this.view.camera.layers.enable(1)
    this.resize()
  }

  // Three.js recreates its internal resource caches after a WebGL reset. Detach the
  // old disposal handlers while the old context is still lost, before they can
  // delete stale buffers during a later tile swap or garage evolution in WebKit.
  releaseContext() {
    this.compiled = false
    this.scene.traverse((object) => {
      if (object instanceof T.InstancedMesh) object.dispose()
      if (object instanceof T.Mesh || object instanceof T.Points || object instanceof T.Line) {
        object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        for (const m of materials) {
          if (m instanceof T.MeshBasicMaterial) m.map?.dispose()
        }
      }
    })
    this.world.releaseContext()
  }

  private prepareHero() {
    this.hero.root.traverse((o) => {
      if (o instanceof T.Mesh && o.material.vertexColors) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    this.scene.add(this.hero.root)
  }
  rebuild(levels: Levels) {
    disposeModel(this.hero.root)
    this.hero = buildPlayer(levels)
    this.prepareHero()
  }
  rotate(dx: number) {
    this.garageYaw += (dx * 4.561) / Math.min(innerWidth, innerHeight)
  }

  resize() {
    const w = innerWidth,
      h = innerHeight
    const quality = this.settings.quality
    this.low = quality === 'low' || (quality === 'auto' && this.qualityFactor < 0.765)
    const cap = quality === 'high' ? 2 : quality === 'low' ? 1 : 1.71
    const mp = quality === 'high' ? 3.4 : quality === 'low' ? 0.84 : 2.16
    const native = Math.min(cap, devicePixelRatio, Math.sqrt((mp * 1e6) / (w * h)))
    const ratio = quality === 'auto' ? Math.max(Math.min(0.87, native), native * this.qualityFactor) : native
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    this.view.resize(w, h)
    this.world.resize(w / h, !this.low)
    this.effects.resize(h * ratio)
  }
  private measure(dt: number) {
    if (this.settings.quality !== 'auto' || dt <= 0 || dt > 0.12) return
    this.frames++
    this.windowTime += dt
    if (this.windowTime < 2.41) return
    const fps = this.frames / this.windowTime
    this.windowTime = 0
    this.frames = 0
    const old = this.qualityFactor
    this.fastWindows = fps > 56 ? this.fastWindows + 1 : 0
    // Power-saving browsers can cap requestAnimationFrame at a steady 30 Hz.
    // Once a small reduction has been tested there, retain detail if the cadence is stable.
    if (fps < 43 && (!(fps > 29.2 && fps < 30.8) || this.qualityFactor > 0.9))
      this.qualityFactor = Math.max(0.563, this.qualityFactor - 0.13)
    if (this.fastWindows > 3) {
      this.qualityFactor = Math.min(1, this.qualityFactor + 0.07)
      this.fastWindows = 0
    }
    if (old !== this.qualityFactor) this.resize()
  }

  draw(dt: number, run: Race | null, garage: boolean, animate = true) {
    if (run && animate) this.measure(dt)
    this.renderer.info.reset()
    const { root, rider, head, charm } = this.hero
    const reduced = this.settings.reduced
    if (animate) this.phase += dt
    const t = this.phase
    if (this.lastRun !== run) {
      this.view.reset()
      this.effects.reset()
      this.lastRun = run
      this.windowTime = this.frames = 0
      if (!run && this.qualityFactor < 1) {
        this.qualityFactor = 1
        this.resize()
      }
      this.feverLight = 0
      this.garageYaw = 0
    }
    this.venue.visible = !run
    this.course.root.visible = this.traffic.root.visible = this.effects.root.visible = !!run
    this.renderer.shadowMap.enabled = !this.low && (!run || this.settings.quality === 'high')
    if (!run) {
      // During the opening animation there is budget between 30 Hz title frames.
      this.course.prepareStart()
      const sway = reduced ? 0.1 : 1
      root.position.set(0, 0.017 + 0.022 * Math.sin(t * 2) * sway, 0)
      root.rotation.set(0.016 * Math.sin(t * 1.119) * sway, 0, 0.023 * Math.sin(t * 1.87) * sway)
      rider.rotation.set(-0.081 + 0.032 * Math.sin(t * 2.2) * sway, 0.022, 0.015 * Math.cos(t * 1.27) * sway)
      head.rotation.set(
        -0.02 + 0.047 * Math.cos(t * 1.737) * sway,
        0.254 + 0.22 * Math.cos(t * 0.817) * sway,
        0,
      )
      if (!garage) this.garageYaw = 0
      this.view.frameBoat(reduced ? 0 : t, garage, this.garageYaw)
      this.world.update(this.home, t, t * 0.154, 0, 0, 0, 0, 0, 0)
    } else {
      const b = run.boat
      const clock = run.elapsed
      const tilt = clamp(b.vx / 13, -1, 1)
      const speed = clamp(b.throttle)
      const bob = clamp(run.place.stage.wave * 0.59 + 0.14) * speed
      const crest = crestDistance(run.place)
      const ocean = swellHeight(crest, 0, b.x)
      root.position.set(b.x, 0.025 + 0.07 * bob * Math.sin(clock * 7.41) + b.height + ocean, 0)
      root.rotation.set(
        0.036 * speed + b.pitch + (crest > 0 ? ocean * 0.064 : 0) + Math.sin(clock * 5.6) * 0.026 * bob,
        -tilt * 0.317,
        -tilt * 0.196 + 0.032 * bob * Math.sin(clock * 7.41),
      )
      rider.rotation.set(-0.132 - 0.055 * speed + 0.02 * Math.sin(clock * 8), -tilt * 0.24, -tilt * 0.39)
      head.rotation.set(0.064, -tilt * 0.26, tilt * 0.187)
      this.course.update(run.flow, clock, this.low)
      this.traffic.update(run, this.low)
      for (const e of run.events) {
        if (e.type === 'burst')
          this.effects.burst(e.effect, e.x, e.z, e.y, this.low ? Math.ceil(e.count * 0.65) : e.count)
        else if (e.type === 'bump') this.view.shake(e.strength)
      }
      this.effects.update(dt, run, this.low)
      this.view.chase(run, dt, reduced, ocean)
      this.feverLight = approach(this.feverLight, run.fever > 0 ? 1 : 0, 6.7, dt)
      this.world.update(run.place, t, run.flow, b.x, tilt, b.height, speed, run.power, this.feverLight)
    }
    charm.rotation.set(
      0,
      (run ? -0.27 : -1.87) + Math.sin(t * 2.26) * 0.065,
      reduced ? 0 : 0.053 * Math.sin(t * 3.5),
    )
    this.exhaust.update(run, dt, root)
    this.world.render(
      this.renderer,
      this.scene,
      this.view.camera,
      this.low ? 3 : run && this.settings.quality === 'auto' ? 2 : 1,
    )
    if (!run && !this.compiled && this.phase > 0.088) {
      this.compiled = true
      this.traffic.prepareStart()
      const useShadows = this.renderer.shadowMap.enabled
      this.renderer.shadowMap.enabled = this.settings.quality === 'high'
      // Compile the racing materials while the title is visible, without blocking input.
      void this.renderer.compileAsync(this.scene, this.view.camera)
      this.renderer.shadowMap.enabled = useShadows
    }
  }
  diagnostics() {
    const r = this.renderer.info
    return {
      calls: r.render.calls,
      triangles: r.render.triangles,
      textures: r.memory.textures,
      geo: r.memory.geometries,
      programs: r.programs?.length,
      scale: this.renderer.getPixelRatio(),
    }
  }
}
